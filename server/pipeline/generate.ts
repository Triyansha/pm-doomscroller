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
//  4. submitGeneration → 'submitted'. If it throws, the run fails and the run-failure hook
//     (server/run.ts onRunFailed, the single release path) puts the run's selected items back to
//     'triaged', so a failed run never strands items (user submissions among them).
//
// Double submit across a crash: submitGeneration writes counts.generation.submittingAt before the
// API call. A re-entry that finds submittingAt but no batch_id cannot tell whether a batch exists,
// so it does NOT resubmit: it logs "possible orphan batch since <ts>" and throws (items released,
// run failed). Check the Anthropic console for the orphan.
//
// Per-run cap at submit: the requests' actual worst-case cost (same itemCost as the estimate) is
// summed; while it is over PER_RUN_CAP the lowest-ranked item is dropped and released.
//
// Estimate (TD §9 "token counts of the prompts plus max_tokens as the worst case"): for every
// triaged item, prompt tokens = (system prompt chars + user message chars) / 3.5, with no cache
// credit; output = max_tokens for its length; priced at batch rates. The cached prefix (system
// prompt + the emit_story JSON Schema) is priced at the cache-write multiplier, the user message
// at the plain input rate. Each level's estimate is the sum of the N MOST EXPENSIVE candidates
// (l0: 5 at Sonnet; l1: 3 at Sonnet; l2: 3 with 10-slide cases at Haiku), so it bounds any N
// feed items selectItems picks. It does not bound submissions over budget (selectItems keeps them
// all), which is why submitGeneration re-checks the actual requests against PER_RUN_CAP.
// The user message is built for real without related candidates, plus RELATED_ALLOWANCE chars.
//
// generator_version: `${model}@${promptVersion}/guide@${guideVersion}/schema@${SCHEMA_VERSION}`,
// stored per item at submit time in runs.counts.generation.items[itemId] = { model, maxTokens,
// generatorVersion } (merged into runs.counts with the fetch counters). Task 18 reads it from there
// when it writes each story row, so the version is the one that actually built the request.
import { and, arrayOverlaps, eq, inArray, or, sql, type SQL } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { items, runs, sources, stories } from '../db/schema.js';
import { decideBudget, PER_RUN_CAP, type BudgetDecision } from '../budget.js';
import { monthToDate, runCost } from '../ledger.js';
import type { LlmRequest } from '../llm.js';
import type { RunCtx, RunStatus } from '../run.js';
import { MODEL_HAIKU, MODEL_SONNET, priceUsage, supportsEffort, type ModelId } from '../../shared/pricing.js';
import { medianRunCost, remainingRuns } from '../forecast.js';
import { SCHEMA_VERSION, storyJsonSchema } from '../../shared/schema.js';
import { RESEARCH_CATEGORY } from '../../shared/research.js';
import { buildSystemPrompt, buildUserMessage, lengthPlan, MAX_RELATED, readGuideVersion, STORY_TOOL, STORYTIME_TAG, STORYTIME_TRIAL, type PromptItem, type RelatedCandidate } from './prompt.js';
import { selectItems } from './select.js';
import { inWindow, type ItemWindow } from './window.js';
import { StoredTriageSchema, type StoredTriage } from './triage.js';
import { withKnownCompanies } from '../library/known-companies.js';

export { STORY_TOOL };

export const CHARS_PER_TOKEN = 3.5;
/** Room for up to 10 related candidates in the estimate (about 150 chars each). */
export const RELATED_ALLOWANCE = 1_500;

export const PAYWALL: Record<string, 'free' | 'partial' | 'paid'> = { none: 'free', partial: 'partial', full: 'paid' };

// ---------- budget inputs ----------

export type EstimateCand = { length: 10 | 25 | 50; userChars: number };

/**
 * Worst-case cost of one item at batch rates: the cached prefix (`prefixChars` = system prompt +
 * tool schema) written to cache, the user message as plain input, max_tokens of output.
 */
export function itemCost(model: ModelId, c: EstimateCand, prefixChars: number): number {
  return worstCaseCost(model, { prefixChars, userChars: c.userChars, maxTokens: lengthPlan(c.length).maxTokens }, { batch: true });
}

/** Worst-case cost of one call, priced as itemCost: the prefix written to cache, the user message as input, max_tokens out. */
export function worstCaseCost(model: ModelId, c: { prefixChars: number; userChars: number; maxTokens: number }, o: { batch: boolean }): number {
  return priceUsage(model, {
    input_tokens: Math.ceil(c.userChars / CHARS_PER_TOKEN),
    cache_creation_input_tokens: Math.ceil(c.prefixChars / CHARS_PER_TOKEN),
    output_tokens: c.maxTokens,
  }, o);
}

/** Worst-case cost of one LlmRequest (system prompt + tool schema as the cached prefix). */
export function requestWorstCase(req: LlmRequest, o: { batch: boolean }): number {
  const prefix = req.system.reduce((n, x) => n + x.text.length, 0) + (req.tool ? JSON.stringify(req.tool.inputSchema).length : 0);
  return worstCaseCost(req.model, { prefixChars: prefix, userChars: req.user.length, maxTokens: req.maxTokens }, o);
}

/** Chars of the cached prefix: the system prompt plus the emit_story input schema. */
export const prefixChars = (systemText: string) => systemText.length + JSON.stringify(storyJsonSchema()).length;

/** Per-level estimate: the sum of the N most expensive candidates at that level's models. */
export function estimateLevels(cands: EstimateCand[], systemChars: number): { l0: number; l1: number; l2: number } {
  const top = (costs: number[], n: number) => costs.sort((a, b) => b - a).slice(0, n).reduce((a, b) => a + b, 0);
  const sonnet = cands.map((c) => itemCost(MODEL_SONNET, c, systemChars));
  const l2 = cands.map((c) => itemCost(c.length === 10 ? MODEL_HAIKU : MODEL_SONNET, c, systemChars));
  return { l0: top([...sonnet], 5), l1: top([...sonnet], 3), l2: top(l2, 3) };
}

export const parseTriage = (raw: unknown): StoredTriage | null => {
  const r = StoredTriageSchema.safeParse(raw);
  return r.success ? r.data : null;
};

type ItemRow = typeof items.$inferSelect;
type SourceRow = { name: string; embedPolicy: string; paywall: string; category?: string | null };

/** The item's source text for the prompt and for lint grounding: extracted text, else title + excerpt. */
export const sourceTextOf = (item: Pick<ItemRow, 'text' | 'title' | 'excerpt'>): string =>
  item.text?.trim() || [item.title, item.excerpt].filter(Boolean).join('\n\n');

function promptItem(item: ItemRow, src: SourceRow | undefined): PromptItem {
  return {
    title: item.title,
    publisher: src?.name ?? 'unknown',
    date: item.publishedAt ? item.publishedAt.toISOString().slice(0, 10) : undefined,
    text: sourceTextOf(item),
    url: item.url,
    author: item.author ?? undefined,
    embedPolicy: src?.embedPolicy,
    paywall: src ? PAYWALL[src.paywall] : undefined,
    ...(src?.category === RESEARCH_CATEGORY ? { research: true } : {}),
  };
}

async function sourceInfo(db: Db): Promise<{ byId: Map<string, SourceRow>; slugs: string[] }> {
  const rows = await db
    .select({ id: sources.id, name: sources.name, embedPolicy: sources.embedPolicy, paywall: sources.paywall, companySlug: sources.companySlug, category: sources.category })
    .from(sources);
  return {
    byId: new Map(rows.map((r) => [r.id, r])),
    slugs: withKnownCompanies(rows.map((r) => r.companySlug).filter((s): s is string => !!s)),
  };
}

/** Computes this run's BudgetDecision from the ledger, the schedule and the triaged candidates. */
export async function decideForRun(ctx: RunCtx): Promise<{ decision: BudgetDecision; note: string }> {
  const { byId, slugs } = await sourceInfo(ctx.db);
  const systemChars = prefixChars(buildSystemPrompt('.', slugs).text);
  const rows = await ctx.db.select().from(items).where(and(eq(items.status, 'triaged'), eq(items.backfill, false)));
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

/**
 * The backfill's budget decision for one chunk (tools/backfill.ts). The same guard as decideForRun
 * (decideBudget over the month's spend, the remaining slots and their median), with the chunk's own
 * story count: N is the largest count whose N most expensive candidates still fit `perRunCap`, never
 * more than `quota`. The estimate is passed as every level's estimate, so the guard never degrades
 * the model: it either allows N Sonnet stories or generates nothing (monthly cap).
 */
export async function decideForBackfill(
  ctx: RunCtx, o: { window: ItemWindow; quota: number; perRunCap: number },
): Promise<{ decision: BudgetDecision; note: string; n: number }> {
  const { byId, slugs } = await sourceInfo(ctx.db);
  const systemChars = prefixChars(buildSystemPrompt('.', slugs).text);
  const rows = await ctx.db.select().from(items).where(and(eq(items.status, 'triaged'), inWindow(o.window)));
  const costs: number[] = [];
  for (const r of rows) {
    const t = parseTriage(r.triage);
    if (!t) continue;
    const c: EstimateCand = { length: t.length, userChars: buildUserMessage(promptItem(r, byId.get(r.sourceId)), t, []).length + RELATED_ALLOWANCE };
    costs.push(itemCost(MODEL_SONNET, c, systemChars));
  }
  costs.sort((a, b) => b - a);
  let n = 0;
  let est = 0;
  while (n < Math.min(o.quota, costs.length) && est + costs[n]! <= o.perRunCap) est += costs[n++]!;
  const mtd = await monthToDate(ctx.db, ctx.now);
  const left = remainingRuns(ctx.now);
  const median = await medianRunCost(ctx.db, ctx.runId);
  const d = decideBudget({ mtd, estimates: { l0: est, l1: est, l2: est }, remainingRuns: left, medianRunCost: median, perRunCap: o.perRunCap });
  const usd = (x: number) => `$${x.toFixed(2)}`;
  const generate = d.generate && n > 0;
  const decision: BudgetDecision = generate
    ? { ...d, stories: n }
    : { ...d, generate: false, stories: 0, level: 3, reason: d.generate ? 'no generation: no triaged candidates in the window, or none fits the per-run cap' : d.reason };
  const note =
    `backfill budget: ${generate ? `${n} stories` : 'no generation'} (quota ${o.quota}, ${costs.length} candidates, worst case ${usd(est)} vs per-run cap ${usd(o.perRunCap)}; ` +
    `mtd ${usd(mtd)}, ${left} runs left x median ${usd(median)}, forecast ${usd(d.forecast)}): ${decision.reason}`;
  return { decision, note, n };
}

// ---------- generation ----------

/** Up to 10 published stories sharing a subject or a competency: same subject first, then newest. */
export async function relatedCandidates(db: Db, t: { subjects: string[]; competencies: string[] }): Promise<RelatedCandidate[]> {
  const conds = [
    t.subjects.length ? arrayOverlaps(stories.subjects, t.subjects) : undefined,
    t.competencies.length ? arrayOverlaps(stories.competencies, t.competencies) : undefined,
  ].filter((c): c is SQL => c !== undefined);
  if (!conds.length) return [];
  // Without subjects there is no "same subject first" term (Postgres rejects ORDER BY a constant).
  const order = [
    ...(t.subjects.length ? [sql`(${arrayOverlaps(stories.subjects, t.subjects)}) desc`] : []),
    sql`${stories.publishedAt} desc nulls last`,
  ];
  const rows = await db
    .select({
      id: sql<string>`${stories.json}->>'id'`,
      h: sql<string | null>`${stories.json}->'slides'->0->>'h'`,
      subjects: stories.subjects,
    })
    .from(stories)
    .where(and(eq(stories.status, 'published'), sql`${stories.json}->>'id' is not null`, or(...conds)))
    .orderBy(...order)
    .limit(MAX_RELATED);
  return rows.map((r) => ({ id: r.id, h: r.h ?? '', subjects: r.subjects }));
}

/**
 * Puts this run's still-`selected` items (optionally only `ids`) back to 'triaged' with no
 * selection, so a later run can pick them. Returns how many were released.
 */
export async function releaseItems(db: Db, runId: string, ids?: string[]): Promise<number> {
  if (ids && !ids.length) return 0;
  const got = await db
    .update(items)
    .set({ status: 'triaged', selectedRunId: null, selectedRank: null })
    .where(and(eq(items.selectedRunId, runId), eq(items.status, 'selected'), ids ? inArray(items.id, ids) : undefined))
    .returning({ id: items.id });
  return got.length;
}

/** Per-invocation inputs shared by every story request: sources, the cached system prompt, versions. */
export type GenerationPrep = {
  byId: Map<string, SourceRow>;
  system: { text: string; version: string };
  guideV: string;
  inputSchema: object;
};

export async function prepareGeneration(db: Db): Promise<GenerationPrep> {
  const { byId, slugs } = await sourceInfo(db);
  return { byId, system: buildSystemPrompt('.', slugs), guideV: readGuideVersion(), inputSchema: storyJsonSchema() };
}

/**
 * The emit_story request for one item: cached system prompt, the item's user message with its
 * related candidates, the emit_story tool (forced where the model allows it, server/llm.ts) and
 * medium effort on Sonnet (thinking is always on there; medium keeps output tokens down).
 * Used by the batch submit and by Task 18's standard-API retry.
 */
export async function buildStoryRequest(
  db: Db, prep: GenerationPrep, row: ItemRow, triage: StoredTriage, model: ModelId, maxTokens: number, arc?: 'storytime',
): Promise<LlmRequest> {
  const user = buildUserMessage({ ...promptItem(row, prep.byId.get(row.sourceId)), ...(arc ? { arc } : {}) }, triage, await relatedCandidates(db, triage));
  // No webSearch: a batch cannot continue a pause_turn.
  return {
    model, system: [{ text: prep.system.text, cache: true }], user, maxTokens, tool: { name: STORY_TOOL, inputSchema: prep.inputSchema },
    ...(supportsEffort(model) ? { effort: STORY_EFFORT } : {}),
  };
}

/** Story effort on models that take it. */
export const STORY_EFFORT = 'medium' as const;

export type GenerationItem = { model: ModelId; maxTokens: number; generatorVersion: string; arc?: 'storytime' };

/** Storytime trial slots left: STORYTIME_TRIAL minus the stories already written with the arc (any status). */
export async function storytimeLeft(db: Db): Promise<number> {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(stories)
    .where(sql`${stories.generatorVersion} like ${'%' + STORYTIME_TAG}`);
  return Math.max(0, STORYTIME_TRIAL - (r?.n ?? 0));
}

/** True for items that may take the storytime arc: feed stories, not research papers (those stay explainers). */
const arcEligible = (src: SourceRow | undefined) => src?.category !== RESEARCH_CATEGORY;

export const generatorVersion = (model: string, promptVersion: string, guideVersion: string) =>
  `${model}@${promptVersion}/guide@${guideVersion}/schema@${SCHEMA_VERSION}`;

/**
 * Submits one batch request per item (custom_id = item id, emit_story tool, no web search) and
 * stores the batch id on runs.batch_id with each item's generator_version in runs.counts.generation.
 * A run that already has a batch returns it without submitting again; a run that started a submit
 * (submittingAt) but has no batch_id throws instead of risking a second batch. Items that would
 * push the run over PER_RUN_CAP are dropped from the end (lowest rank) and released. Returns null
 * when nothing is left to submit.
 */
export async function submitGeneration(
  ctx: RunCtx, itemIds: string[], decision: BudgetDecision, perRunCap: number = PER_RUN_CAP,
): Promise<string | null> {
  const [run] = await ctx.db.select({ batchId: runs.batchId, counts: runs.counts }).from(runs).where(eq(runs.id, ctx.runId));
  if (!run) throw new Error(`run ${ctx.runId} not found`);
  if (run.batchId) return run.batchId;
  const since = (run.counts as { generation?: { submittingAt?: string } } | null)?.generation?.submittingAt;
  if (since) {
    const msg = `possible orphan batch since ${since}: a submit started but no batch id was stored; not resubmitting`;
    await ctx.log(`generate: ${msg}`);
    throw new Error(msg);
  }
  if (!itemIds.length) throw new Error('submitGeneration: no items to submit');

  const prep = await prepareGeneration(ctx.db);
  const { system, guideV } = prep;
  const prefix = prefixChars(system.text);
  const rows = new Map((await ctx.db.select().from(items).where(inArray(items.id, itemIds))).map((r) => [r.id, r]));

  const reqs: { customId: string; params: LlmRequest; usd: number }[] = [];
  const gen: Record<string, GenerationItem> = {};
  let arcLeft = await storytimeLeft(ctx.db);
  for (const id of itemIds) {
    const row = rows.get(id);
    if (!row) throw new Error(`submitGeneration: item ${id} not found`);
    const t = parseTriage(row.triage);
    if (!t) throw new Error(`submitGeneration: item ${id} has no valid triage`);
    const model: ModelId = t.length === 10 ? decision.tenSlideModel : MODEL_SONNET;
    const { maxTokens } = lengthPlan(t.length);
    const arc = arcLeft > 0 && arcEligible(prep.byId.get(row.sourceId)) ? ('storytime' as const) : undefined;
    if (arc) arcLeft--;
    const params = await buildStoryRequest(ctx.db, prep, row, t, model, maxTokens, arc);
    const usd = itemCost(model, { length: t.length, userChars: params.user.length }, prefix);
    reqs.push({ customId: id, usd, params });
    const gv = generatorVersion(model, system.version, guideV) + (arc ? STORYTIME_TAG : '');
    gen[id] = { model, maxTokens, generatorVersion: gv, ...(arc ? { arc } : {}) };
  }

  // Per-run hard cap (TD §9) on the actual requests: drop the lowest-ranked items until it fits.
  const dropped: string[] = [];
  let total = reqs.reduce((a, r) => a + r.usd, 0);
  while (reqs.length && total > perRunCap) {
    const r = reqs.pop()!;
    total -= r.usd;
    dropped.push(r.customId);
    delete gen[r.customId];
  }
  if (dropped.length) {
    const n = await releaseItems(ctx.db, ctx.runId, dropped);
    await ctx.log(`generate: worst case over the $${perRunCap.toFixed(2)} per-run cap; dropped and released ${n} lowest-ranked items (${dropped.join(', ')}), $${total.toFixed(2)} left`);
  }
  if (!reqs.length) return null;

  const submittingAt = ctx.now.toISOString();
  await ctx.db
    .update(runs)
    .set({ counts: sql`coalesce(${runs.counts}, '{}'::jsonb) || ${JSON.stringify({ generation: { submittingAt } })}::jsonb` })
    .where(eq(runs.id, ctx.runId));
  const batchId = await ctx.llm.submitBatch(reqs.map(({ customId, params }) => ({ customId, params })));
  const generation = { batchId, submittingAt, promptVersion: system.version, guideVersion: guideV, schemaVersion: SCHEMA_VERSION, worstCaseUsd: Number(total.toFixed(4)), items: gen };
  await ctx.db
    .update(runs)
    .set({ batchId, counts: sql`coalesce(${runs.counts}, '{}'::jsonb) || ${JSON.stringify({ generation })}::jsonb` })
    .where(eq(runs.id, ctx.runId));
  await ctx.log(`generate: batch ${batchId} with ${reqs.length} stories, worst case $${total.toFixed(2)} (prompt ${system.version}, guide ${guideV}, schema ${SCHEMA_VERSION})`);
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
  // A throw fails the run; the run-failure hook (server/run.ts onRunFailed) releases its items.
  // The per-run cap covers the whole run: what the run already spent (triage) comes off it, as in the backfill.
  const batchId = await submitGeneration(ctx, ids, decision, PER_RUN_CAP - (await runCost(ctx.db, ctx.runId)));
  if (!batchId) {
    await ctx.log('no generation: nothing fits the per-run cap');
    return 'done';
  }
  return 'submitted';
}

// Task 31 moved these to server/forecast.ts (shared with GET /api/cost); re-exported for existing callers.
export { MEDIAN_RUNS, medianRunCost, remainingRuns } from '../forecast.js';
