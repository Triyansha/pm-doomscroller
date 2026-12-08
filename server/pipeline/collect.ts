// Collect (TD §4.7): the run's `collecting` step. Once the story batch has ended:
//  1. download the batch results (only while some item of the run has no story row yet);
//  2. validate each: a result must be a finished emit_story call (stop_reason tool_use; a
//     max_tokens stop or a missing tool input is a failure), pass parseStory, then lintStory with
//     grounding (sourceText, allowedUrls) and knownStoryIds. Unknown `related` ids are warnings and
//     are dropped from the story before it is stored;
//  3. a failure gets ONE retry on the standard API: the same request (buildStoryRequest, shared with
//     the batch submit) with the failure report appended to the user message. A max_tokens stop
//     retries with max_tokens x 1.5, capped at MAX_TOKENS_CAP;
//  4. a pass is stored as `pending_audit` (publish.ts persistCandidate; Task 19 audits and publishes),
//     the item becomes `storied`. A second failure is `lint_failed`, the item `skipped`, and the run
//     log names the failed rules;
//  5. every result with usage is written to cost_ledger: batch results as kind 'story' at batch
//     price, retries as kind 'retry' at standard price. An errored batch entry has no usage.
//
// Progress and idempotence: the story row for (item, run) is the per-item marker.
//   no row                    → batch result not processed yet
//   draft,  attempts 1        → first attempt failed (report saved); retry pending
//   draft,  attempts 2        → retry started; if seen at the start of a tick, the invocation that
//                               started it died, so it becomes lint_failed ('retry-interrupted')
//                               rather than paying for a second retry
//   pending_audit/lint_failed → done
// The ledger row and the story row for one result are written in one transaction, so a crash never
// double-records a batch result. Retries are marked (attempts 2) before the API call. Up to
// MAX_RETRIES_PER_TICK retries run in parallel per tick; the step returns 'collecting' until every
// item of the run is done, then 'done'.
//
// allowedUrls = the item's URL + every URL in its text and excerpt + the library URLs, read from the
// database (items with origin 'library', and the homepage/feed/ToS URLs of library sources: the
// Task 12 seed writes every event and post of library/**/*.md there), once per collectBatch call.
// It does not include URLs only found in library prose (e.g. a company's second and later primary
// links or mission URL), which the seed does not store.
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { items, runs, sources, stories } from '../db/schema.js';
import type { BatchEntry, LlmResult } from '../llm.js';
import { recordUsage } from '../ledger.js';
import { BATCH_GIVE_UP_MS, type RunCtx, type RunStatus } from '../run.js';
import { lintStory, type LintIssue, type LintReport } from '../../shared/lint.js';
import { parseStory, type Story } from '../../shared/schema.js';
import {
  buildStoryRequest, generatorVersion, parseTriage, prepareGeneration, sourceTextOf,
  type GenerationItem, type GenerationPrep,
} from './generate.js';
import { persistCandidate, writeStoryRow } from './publish.js';

export const MAX_TOKENS_CAP = 20_000;
export const MAX_TOKENS_GROWTH = 1.5;
/** Standard-API retries per tick, run in parallel (a run has at most 5 stories). */
export const MAX_RETRIES_PER_TICK = 5;
/** Lines of the failure report appended to a retry. */
export const MAX_REPORT_LINES = 60;

type ItemRow = typeof items.$inferSelect;
export type CollectCounts = { passed: number; retried: number; discarded: number };

export type Verdict =
  | { ok: true; story: Story; report: LintReport }
  | { ok: false; json: unknown; report: LintReport };

const fail = (json: unknown, errors: LintIssue[]): Verdict => ({ ok: false, json, report: { ok: false, errors, warnings: [] } });

const URL_RE = /https?:\/\/[^\s<>"'`()[\]{}]+/g;
/** URLs in free text, trailing punctuation removed. */
export function urlsIn(text: string | null | undefined): string[] {
  return (text?.match(URL_RE) ?? []).map((u) => u.replace(/[.,;:!?]+$/, ''));
}

export type ValidationCtx = { sourceText: string; allowedUrls: Set<string>; knownStoryIds: Set<string> };

/** Validates one model result. See the header comment, step 2. */
export function validateResult(entry: Pick<BatchEntry, 'result' | 'error'> | undefined, v: ValidationCtx): Verdict {
  if (!entry) return fail({}, [{ rule: 'batch-error', text: 'the batch returned no result for this request' }]);
  if (!entry.result) return fail({}, [{ rule: 'batch-error', text: `the request failed: ${entry.error ?? 'unknown error'}` }]);
  const r = entry.result;
  if (r.stopReason === 'max_tokens')
    return fail(r.toolInput ?? {}, [{ rule: 'max-tokens', text: 'the output hit max_tokens before the emit_story call was complete; write fewer or tighter slides inside the band' }]);
  if (r.toolInput === undefined)
    return fail({}, [{ rule: 'no-tool-call', text: `no complete emit_story call (stop reason: ${r.stopReason})` }]);
  const p = parseStory(r.toolInput);
  if (!p.ok) return fail(r.toolInput, p.issues.map((text) => ({ rule: 'schema', text })));
  const report = lintStory(p.story, v);
  if (!report.ok) return { ok: false, json: p.story, report };
  const story = p.story.related ? { ...p.story, related: p.story.related.filter((id) => v.knownStoryIds.has(id)) } : p.story;
  return { ok: true, story, report };
}

/** The retry's user message: the original one plus the failure report. */
export function withReport(user: string, report: LintReport): string {
  const lines = report.errors.map((e) => `- ${e.rule}${e.slideId ? ` (slide ${e.slideId})` : ''}: ${e.text}`);
  const shown = lines.slice(0, MAX_REPORT_LINES);
  if (lines.length > shown.length) shown.push(`- ... and ${lines.length - shown.length} more`);
  return [
    user,
    '',
    'Your previous attempt at this story failed these checks (rule ids as in the system prompt):',
    ...shown,
    'Call emit_story again with the whole corrected story. Fix every item above and keep what already passed.',
  ].join('\n');
}

export const retryMaxTokens = (maxTokens: number, report: LintReport) =>
  report.errors.some((e) => e.rule === 'max-tokens') ? Math.min(MAX_TOKENS_CAP, Math.round(maxTokens * MAX_TOKENS_GROWTH)) : maxTokens;

/** Library URLs from the seeded sources and items (see the header comment). */
export async function libraryUrls(db: Db): Promise<Set<string>> {
  const out = new Set<string>();
  for (const r of await db.select({ url: items.url }).from(items).where(eq(items.origin, 'library'))) out.add(r.url);
  const src = await db
    .select({ h: sources.homepageUrl, f: sources.feedUrl, t: sources.tosUrl })
    .from(sources)
    .where(eq(sources.origin, 'library'));
  for (const r of src) for (const u of [r.h, r.f, r.t]) if (u) out.add(u);
  return out;
}

/** Story ids (Story.id) of published stories. */
async function publishedIds(db: Db): Promise<Set<string>> {
  const rows = await db
    .select({ id: sql<string>`${stories.json}->>'id'` })
    .from(stories)
    .where(eq(stories.status, 'published'));
  return new Set(rows.map((r) => r.id).filter(Boolean));
}

type Shared = { library: Set<string>; known: Set<string> };
const validationCtx = (item: ItemRow, s: Shared): ValidationCtx => ({
  sourceText: sourceTextOf(item),
  allowedUrls: new Set([item.url, ...urlsIn(item.text), ...urlsIn(item.excerpt), ...s.library]),
  knownStoryIds: s.known,
});

const rulesOf = (r: LintReport) => [...new Set(r.errors.map((e) => e.rule))].join(', ') || 'unknown';

async function discard(ctx: RunCtx, db: Db, item: ItemRow, json: unknown, report: LintReport, gv: string): Promise<void> {
  await writeStoryRow(db, item.id, json, { status: 'lint_failed', report, attempts: 2, runId: ctx.runId, generatorVersion: gv });
  await db.update(items).set({ status: 'skipped' }).where(eq(items.id, item.id));
}

type GenerationState = { batchId: string | null; startedAt: Date; gen: Record<string, GenerationItem> };

async function generationOf(ctx: RunCtx): Promise<GenerationState> {
  const [run] = await ctx.db.select({ batchId: runs.batchId, startedAt: runs.startedAt, counts: runs.counts }).from(runs).where(eq(runs.id, ctx.runId));
  if (!run) throw new Error(`run ${ctx.runId} not found`);
  const gen = (run.counts as { generation?: { items?: Record<string, GenerationItem> } } | null)?.generation?.items ?? {};
  return { batchId: run.batchId, startedAt: run.startedAt, gen };
}

/**
 * Processes the run's batch results and up to MAX_RETRIES_PER_TICK pending retries. Safe to call
 * repeatedly; returns what this call did.
 */
export async function collectBatch(ctx: RunCtx): Promise<CollectCounts> {
  const out: CollectCounts = { passed: 0, retried: 0, discarded: 0 };
  const { batchId, startedAt, gen } = await generationOf(ctx);
  const ids = Object.keys(gen);
  if (!ids.length) return out;
  const db = ctx.db;
  const itemRows = new Map((await db.select().from(items).where(inArray(items.id, ids))).map((r) => [r.id, r]));
  const rowsFor = async () =>
    new Map(
      (await db
        .select({ itemId: stories.itemId, status: stories.status, attempts: stories.attempts, lintReport: stories.lintReport })
        .from(stories)
        .where(and(eq(stories.runId, ctx.runId), inArray(stories.itemId, ids))))
        .map((r) => [r.itemId!, r]),
    );
  let existing = await rowsFor();
  const shared: Shared = { library: await libraryUrls(db), known: await publishedIds(db) };
  const toRetry = new Set<string>();

  // Phase A: batch results for items without a story row.
  const fresh = ids.filter((id) => !existing.has(id) && itemRows.has(id));
  if (fresh.length && batchId) {
    let entries: BatchEntry[];
    try {
      entries = await ctx.llm.batchResults(batchId);
    } catch (e) {
      // Transient API trouble: try again next tick, up to the same 24 h limit as waitForBatch.
      const msg = e instanceof Error ? e.message : String(e);
      if (ctx.now.getTime() - startedAt.getTime() >= BATCH_GIVE_UP_MS) throw new Error(`batch ${batchId} results not downloaded within 24 h: ${msg}`);
      await ctx.log(`collect: batchResults(${batchId}) failed, will retry: ${msg}`);
      return out;
    }
    const results = new Map(entries.map((e) => [e.customId, e]));
    for (const id of fresh) {
      const item = itemRows.get(id)!;
      const g = gen[id]!;
      const entry = results.get(id);
      const v = validateResult(entry, validationCtx(item, shared));
      await db.transaction(async (tx) => {
        const meta = { runId: ctx.runId, generatorVersion: g.generatorVersion };
        if (entry?.result) await recordUsage(tx, { runId: ctx.runId, model: g.model, kind: 'story', batch: true, usage: entry.result.usage, requestId: entry.result.requestId });
        if (v.ok) await persistCandidate(tx, item, v.story, v.report, 1, meta);
        else await writeStoryRow(tx, id, v.json, { status: 'draft', report: v.report, attempts: 1, ...meta });
      });
      if (v.ok) out.passed++;
      else toRetry.add(id);
    }
    existing = await rowsFor();
  }

  // Phase B: retries. A retry already started (attempts 2) by an invocation that died is not redone.
  const pending: string[] = [];
  for (const id of ids) {
    const row = existing.get(id);
    const item = itemRows.get(id);
    if (!row || !item || row.status !== 'draft') continue;
    if (row.attempts >= 2) {
      const report: LintReport = { ok: false, errors: [{ rule: 'retry-interrupted', text: 'the retry was started but its result was never stored' }], warnings: [] };
      await discard(ctx, db, item, {}, report, gen[id]!.generatorVersion);
      await ctx.log(`collect: lint_failed item ${id} (${item.title}): ${rulesOf(report)}`);
      out.discarded++;
    } else pending.push(id);
  }
  const batch = pending.slice(0, MAX_RETRIES_PER_TICK);
  if (!batch.length) return out;

  const prep = await prepareGeneration(db);
  // Serialise database writes; the API calls run in parallel.
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T>(f: () => Promise<T>): Promise<T> => {
    const p = chain.then(f, f);
    chain = p.catch(() => {});
    return p;
  };
  await Promise.all(batch.map((id) => retryOne(ctx, prep, shared, itemRows.get(id)!, gen[id]!, existing.get(id)!.lintReport as LintReport, serial, out)));
  return out;
}

async function retryOne(
  ctx: RunCtx, prep: GenerationPrep, shared: Shared, item: ItemRow, g: GenerationItem, first: LintReport,
  serial: <T>(f: () => Promise<T>) => Promise<T>, out: CollectCounts,
): Promise<void> {
  const db = ctx.db;
  const gv = generatorVersion(g.model, prep.system.version, prep.guideV);
  // Mark the retry started before paying for it; skip if another invocation already did.
  const marked = await serial(() =>
    db.update(stories).set({ attempts: 2 })
      .where(and(eq(stories.itemId, item.id), eq(stories.runId, ctx.runId), eq(stories.status, 'draft'), eq(stories.attempts, 1)))
      .returning({ id: stories.id }),
  );
  if (!marked.length) return;
  out.retried++;

  let result: LlmResult | undefined;
  let error: string | undefined;
  const triage = parseTriage(item.triage);
  if (!triage) error = 'the item has no valid triage';
  else {
    try {
      const req = await serial(() => buildStoryRequest(db, prep, item, triage, g.model, retryMaxTokens(g.maxTokens, first)));
      result = await ctx.llm.create({ ...req, user: withReport(req.user, first) });
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
  }
  const v = result
    ? validateResult({ result }, validationCtx(item, shared))
    : fail({}, [{ rule: 'retry-error', text: `the retry failed: ${error}` }]);

  await serial(() =>
    db.transaction(async (tx) => {
      if (result) await recordUsage(tx, { runId: ctx.runId, model: g.model, kind: 'retry', batch: false, usage: result.usage, requestId: result.requestId });
      // Another invocation may have discarded the item meanwhile (lease expiry); then only the cost is recorded.
      const [row] = await tx.select({ status: stories.status }).from(stories)
        .where(and(eq(stories.itemId, item.id), eq(stories.runId, ctx.runId)));
      if (row?.status !== 'draft') return;
      if (v.ok) await persistCandidate(tx, item, v.story, v.report, 2, { runId: ctx.runId, generatorVersion: gv });
      else await discard(ctx, tx, item, v.json, v.report, gv);
    }),
  );
  if (v.ok) out.passed++;
  else {
    out.discarded++;
    await serial(() => ctx.log(`collect: lint_failed item ${item.id} (${item.title}): ${rulesOf(v.report)}`));
  }
}

/** The run's `collecting` step: collect, then 'done' once every item of the run is passed or discarded. */
export async function collectingStep(ctx: RunCtx): Promise<RunStatus> {
  const c = await collectBatch(ctx);
  if (c.passed || c.retried || c.discarded)
    await ctx.log(`collect: this tick ${c.passed} passed, ${c.retried} retried, ${c.discarded} lint_failed`);
  const { gen } = await generationOf(ctx);
  const ids = Object.keys(gen);
  if (!ids.length) {
    await ctx.log('collect: no generation in this run');
    return 'done';
  }
  const rows = await ctx.db
    .select({ status: stories.status, attempts: stories.attempts })
    .from(stories)
    .where(and(eq(stories.runId, ctx.runId), inArray(stories.itemId, ids)));
  const done = rows.filter((r) => r.status === 'pending_audit' || r.status === 'lint_failed');
  const known = new Set((await ctx.db.select({ id: items.id }).from(items).where(inArray(items.id, ids))).map((r) => r.id));
  if (done.length < known.size) return 'collecting';
  const passed = done.filter((r) => r.status === 'pending_audit').length;
  const retried = done.filter((r) => r.attempts >= 2).length;
  await ctx.log(`collect: ${passed} passed, ${done.length - passed} lint_failed, ${retried} retried; ${passed} pending audit`);
  return 'done';
}
