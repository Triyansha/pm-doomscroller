// Generate (TD §4.6) and the run's `selecting` step (TD §9 forecast → guard → select → submit).
//
// selectingStep:
//  1. runs.batch_id already set → 'submitted' (a crash after the submit but before the status write
//     re-runs this step; it must never submit a second batch).
//  2. runs.budget already set → reuse it (a re-run after selection would otherwise re-estimate
//     against a candidate pool that no longer holds the items this run claimed). Otherwise compute
//     the decision (decideForRun), store it in runs.budget and log it.
//  3. selectItems (idempotent per run). No generation, or nothing selected → log
//     "no generation: <reason>" and go to 'done'. Never an empty batch.
//  4. submitGeneration → 'submitted'.
//
// Estimate (TD §9 "token counts of the prompts plus max_tokens as the worst case"): for every
// triaged item, prompt tokens = (system prompt chars + user message chars) / 3.5, with no cache
// credit; output = max_tokens for its length; priced at batch rates. Each level's estimate is the
// sum of the N MOST EXPENSIVE candidates (l0: 5 at Sonnet; l1: 3 at Sonnet; l2: 3 with 10-slide
// cases at Haiku), so it bounds whatever selectItems actually picks without re-running its ranking.
// The user message is built for real without related candidates, plus RELATED_ALLOWANCE chars.
//
// generator_version: `${model}@${promptVersion}/guide@${guideVersion}/schema@${SCHEMA_VERSION}`,
// stored per item at submit time in runs.counts.generation.items[itemId] = { model, maxTokens,
// generatorVersion } (merged into runs.counts with the fetch counters). Task 18 reads it from there
// when it writes each story row, so the version is the one that actually built the request.
import { and, arrayOverlaps, desc, eq, inArray, ne, or, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { costLedger, items, runs, sources, stories } from '../db/schema.js';
import { decideBudget, type BudgetDecision } from '../budget.js';
import { monthToDate } from '../ledger.js';
import type { LlmRequest } from '../llm.js';
import type { RunCtx, RunStatus } from '../run.js';
import { MODEL_HAIKU, MODEL_SONNET, priceUsage, type ModelId } from '../../shared/pricing.js';
import { laParts, nextRunAt } from '../../shared/schedule.js';
import { SCHEMA_VERSION, storyJsonSchema, type Story } from '../../shared/schema.js';
import { buildSystemPrompt, buildUserMessage, lengthPlan, MAX_RELATED, readGuideVersion, STORY_TOOL, type PromptItem, type RelatedCandidate } from './prompt.js';
import { selectItems } from './select.js';
import { StoredTriageSchema, type StoredTriage } from './triage.js';

export { STORY_TOOL };

export const CHARS_PER_TOKEN = 3.5;
/** Room for up to 10 related candidates in the estimate (about 150 chars each). */
export const RELATED_ALLOWANCE = 1_500;
export const MEDIAN_RUNS = 10;

const PAYWALL: Record<string, 'free' | 'partial' | 'paid'> = { none: 'free', partial: 'partial', full: 'paid' };

// ---------- budget inputs ----------

export type EstimateCand = { length: 10 | 25 | 50; userChars: number };

/** Worst-case cost of one item at batch rates: all prompt tokens uncached, max_tokens of output. */
function itemCost(model: ModelId, c: EstimateCand, systemChars: number): number {
  const input = Math.ceil((systemChars + c.userChars) / CHARS_PER_TOKEN);
  return priceUsage(model, { input_tokens: input, output_tokens: lengthPlan(c.length).maxTokens }, { batch: true });
}

/** Per-level estimate: the sum of the N most expensive candidates at that level's models. */
export function estimateLevels(cands: EstimateCand[], systemChars: number): { l0: number; l1: number; l2: number } {
  const top = (costs: number[], n: number) => costs.sort((a, b) => b - a).slice(0, n).reduce((a, b) => a + b, 0);
  const sonnet = cands.map((c) => itemCost(MODEL_SONNET, c, systemChars));
  const l2 = cands.map((c) => itemCost(c.length === 10 ? MODEL_HAIKU : MODEL_SONNET, c, systemChars));
  return { l0: top([...sonnet], 5), l1: top([...sonnet], 3), l2: top(l2, 3) };
}

/** 08:00 and 18:00 LA slots still to come in the LA month of `now`, strictly after `now`. */
export function remainingRuns(now: Date): number {
  const { year, month } = laParts(now);
  let n = 0;
  for (let t = new Date(nextRunAt(now)); ; t = new Date(nextRunAt(t))) {
    const p = laParts(t);
    if (p.year !== year || p.month !== month) return n;
    n++;
  }
}

/** Median total USD per run over the last MEDIAN_RUNS runs with ledger rows (excluding `runId`); 0 without history. */
export async function medianRunCost(db: Db, runId: string): Promise<number> {
  const rows = await db
    .select({ usd: sql<number>`sum(${costLedger.usd})::float8` })
    .from(costLedger)
    .innerJoin(runs, eq(runs.id, costLedger.runId))
    .where(ne(costLedger.runId, runId))
    .groupBy(costLedger.runId, runs.startedAt)
    .orderBy(desc(runs.startedAt))
    .limit(MEDIAN_RUNS);
  const v = rows.map((r) => Number(r.usd)).sort((a, b) => a - b);
  if (!v.length) return 0;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid]! : (v[mid - 1]! + v[mid]!) / 2;
}

const parseTriage = (raw: unknown): StoredTriage | null => {
  const r = StoredTriageSchema.safeParse(raw);
  return r.success ? r.data : null;
};

type ItemRow = typeof items.$inferSelect;
type SourceRow = { name: string; embedPolicy: string; paywall: string };

function promptItem(item: ItemRow, src: SourceRow | undefined): PromptItem {
  return {
    title: item.title,
    publisher: src?.name ?? 'unknown',
    date: item.publishedAt ? item.publishedAt.toISOString().slice(0, 10) : undefined,
    text: item.text?.trim() || [item.title, item.excerpt].filter(Boolean).join('\n\n'),
    url: item.url,
    author: item.author ?? undefined,
    embedPolicy: src?.embedPolicy,
    paywall: src ? PAYWALL[src.paywall] : undefined,
  };
}

async function sourceInfo(db: Db): Promise<{ byId: Map<string, SourceRow>; slugs: string[] }> {
  const rows = await db
    .select({ id: sources.id, name: sources.name, embedPolicy: sources.embedPolicy, paywall: sources.paywall, companySlug: sources.companySlug })
    .from(sources);
  return {
    byId: new Map(rows.map((r) => [r.id, r])),
    slugs: [...new Set(rows.map((r) => r.companySlug).filter((s): s is string => !!s))].sort(),
  };
}

/** Computes this run's BudgetDecision from the ledger, the schedule and the triaged candidates. */
export async function decideForRun(ctx: RunCtx): Promise<{ decision: BudgetDecision; note: string }> {
  const { byId, slugs } = await sourceInfo(ctx.db);
  const systemChars = buildSystemPrompt('.', slugs).text.length;
  const rows = await ctx.db.select().from(items).where(eq(items.status, 'triaged'));
  const cands: EstimateCand[] = [];
  for (const r of rows) {
    const t = parseTriage(r.triage);
    if (!t) continue;
    cands.push({ length: t.length, userChars: buildUserMessage(promptItem(r, byId.get(r.sourceId)), t, []).length + RELATED_ALLOWANCE });
  }
  const estimates = estimateLevels(cands, systemChars);
  const mtd = await monthToDate(ctx.db, ctx.now);
  const left = remainingRuns(ctx.now);
  const median = await medianRunCost(ctx.db, ctx.runId);
  const decision = decideBudget({ mtd, estimates, remainingRuns: left, medianRunCost: median });
  const usd = (n: number) => `$${n.toFixed(2)}`;
  const note =
    `budget: level ${decision.level}, ${decision.stories} stories, forecast ${usd(decision.forecast)} ` +
    `(mtd ${usd(mtd)}, estimates l0 ${usd(estimates.l0)} / l1 ${usd(estimates.l1)} / l2 ${usd(estimates.l2)} over ${cands.length} candidates, ` +
    `${left} runs left x median ${usd(median)}): ${decision.reason}`;
  return { decision, note };
}

// ---------- generation ----------

/** Up to 10 published stories sharing a subject or a competency: same subject first, then newest. */
export async function relatedCandidates(db: Db, t: { subjects: string[]; competencies: string[] }): Promise<RelatedCandidate[]> {
  const conds = [
    t.subjects.length ? arrayOverlaps(stories.subjects, t.subjects) : undefined,
    t.competencies.length ? arrayOverlaps(stories.competencies, t.competencies) : undefined,
  ].filter((c) => c !== undefined);
  if (!conds.length) return [];
  const rows = await db
    .select({ json: stories.json, subjects: stories.subjects, publishedAt: stories.publishedAt })
    .from(stories)
    .where(and(eq(stories.status, 'published'), or(...conds)))
    .orderBy(sql`${stories.publishedAt} desc nulls last`);
  const subj = new Set(t.subjects);
  const same = (r: { subjects: string[] }) => (r.subjects.some((s) => subj.has(s)) ? 0 : 1);
  return rows
    .filter((r) => typeof (r.json as Partial<Story>)?.id === 'string')
    .sort((a, b) => same(a) - same(b)) // stable: keeps newest-first inside each group
    .slice(0, MAX_RELATED)
    .map((r) => {
      const first = (r.json as Partial<Story>).slides?.[0] as { h?: string } | undefined;
      return { id: (r.json as Story).id, h: first?.h ?? '', subjects: r.subjects };
    });
}

export type GenerationItem = { model: ModelId; maxTokens: number; generatorVersion: string };

export const generatorVersion = (model: string, promptVersion: string, guideVersion: string) =>
  `${model}@${promptVersion}/guide@${guideVersion}/schema@${SCHEMA_VERSION}`;

/**
 * Submits one batch request per item (custom_id = item id, forced emit_story, no web search) and
 * stores the batch id on runs.batch_id with each item's generator_version in runs.counts.generation.
 * A run that already has a batch returns it without submitting again.
 */
export async function submitGeneration(ctx: RunCtx, itemIds: string[], decision: BudgetDecision): Promise<string> {
  const [run] = await ctx.db.select({ batchId: runs.batchId }).from(runs).where(eq(runs.id, ctx.runId));
  if (!run) throw new Error(`run ${ctx.runId} not found`);
  if (run.batchId) return run.batchId;
  if (!itemIds.length) throw new Error('submitGeneration: no items to submit');

  const { byId, slugs } = await sourceInfo(ctx.db);
  const system = buildSystemPrompt('.', slugs);
  const guideV = readGuideVersion();
  const inputSchema = storyJsonSchema();
  const rows = new Map((await ctx.db.select().from(items).where(inArray(items.id, itemIds))).map((r) => [r.id, r]));

  const reqs: { customId: string; params: LlmRequest }[] = [];
  const gen: Record<string, GenerationItem> = {};
  for (const id of itemIds) {
    const row = rows.get(id);
    if (!row) throw new Error(`submitGeneration: item ${id} not found`);
    const t = parseTriage(row.triage);
    if (!t) throw new Error(`submitGeneration: item ${id} has no valid triage`);
    const model: ModelId = t.length === 10 ? decision.tenSlideModel : MODEL_SONNET;
    const { maxTokens } = lengthPlan(t.length);
    const user = buildUserMessage(promptItem(row, byId.get(row.sourceId)), t, await relatedCandidates(ctx.db, t));
    // No webSearch: a batch cannot continue a pause_turn.
    reqs.push({ customId: id, params: { model, system: [{ text: system.text, cache: true }], user, maxTokens, tool: { name: STORY_TOOL, inputSchema } } });
    gen[id] = { model, maxTokens, generatorVersion: generatorVersion(model, system.version, guideV) };
  }

  const batchId = await ctx.llm.submitBatch(reqs);
  const generation = { batchId, promptVersion: system.version, guideVersion: guideV, schemaVersion: SCHEMA_VERSION, items: gen };
  await ctx.db
    .update(runs)
    .set({ batchId, counts: sql`coalesce(${runs.counts}, '{}'::jsonb) || ${JSON.stringify({ generation })}::jsonb` })
    .where(eq(runs.id, ctx.runId));
  await ctx.log(`generate: batch ${batchId} with ${reqs.length} stories (prompt ${system.version}, guide ${guideV}, schema ${SCHEMA_VERSION})`);
  return batchId;
}

/** The run's `selecting` step: budget → select → submit. See the header comment. */
export async function selectingStep(ctx: RunCtx): Promise<RunStatus> {
  const [run] = await ctx.db.select({ batchId: runs.batchId, budget: runs.budget }).from(runs).where(eq(runs.id, ctx.runId));
  if (!run) throw new Error(`run ${ctx.runId} not found`);
  if (run.batchId) return 'submitted';

  let decision = run.budget as BudgetDecision | null;
  if (!decision) {
    const d = await decideForRun(ctx);
    decision = d.decision;
    await ctx.db.update(runs).set({ budget: decision }).where(eq(runs.id, ctx.runId));
    await ctx.log(d.note);
  }
  if (!decision.generate) {
    await ctx.log(decision.reason.startsWith('no generation') ? decision.reason : `no generation: ${decision.reason}`);
    return 'done';
  }
  const ids = await selectItems(ctx, decision);
  if (!ids.length) {
    await ctx.log('no generation: nothing selected');
    return 'done';
  }
  await submitGeneration(ctx, ids, decision);
  return 'submitted';
}
