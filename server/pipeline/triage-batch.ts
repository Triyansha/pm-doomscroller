// Triage through the Batch API (the 12-month backfill, TD §4.12): half the standard price, and the
// answers are applied by the same code as the twice-daily run (applyTriage in triage.ts), so the
// scores, skip rules, retry policy and ledger rows are identical; only `batch` is true and the
// ledger kind is the run's (`backfill`).
//
// One batch per call of the step, custom_id = item id. State lives in runs.counts.triageBatch:
//   { submittingAt }                written BEFORE the API call; a re-entry that finds it without a
//                                   batchId cannot tell whether a batch exists, so it fails the run
//                                   rather than submit (and pay) twice (same rule as submitGeneration)
//   { submittingAt, batchId, ids }  the batch to wait for; once it has ended every answer is applied
//                                   and the key is removed. Only items still pending are applied, so
//                                   a crash half-way through never double-books an answer.
// Budget: the batch's worst case (actual user chars, max_tokens out, cache write on every prefix)
// plus what the run has already spent must fit the per-run cap, else the run fails before submitting.
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { items, runs } from '../db/schema.js';
import { runCost } from '../ledger.js';
import type { LlmRequest } from '../llm.js';
import { bumpCounts } from '../counts.js';
import { BATCH_GIVE_UP_MS, type RunCtx, type RunStatus } from '../run.js';
import { MODEL_HAIKU, priceUsage } from '../../shared/pricing.js';
import { extractPending, purgeExpiredText } from './extract.js';
import { applyTriage, pendingWhere, triageContext, triageInputSchema, triageRequest, TRIAGE_MAX_TOKENS } from './triage.js';
import { CHARS_PER_TOKEN } from './generate.js';
import type { ItemWindow } from './window.js';

export const TRIAGE_BATCH_MAX = 5_000;

type TriageBatchState = { submittingAt?: string; batchId?: string; ids?: string[]; worstCaseUsd?: number };

/** Worst-case batch cost of one triage request: cached prefix written, user text as input, max_tokens out. */
export function triageItemUsd(prefixChars: number, userChars: number): number {
  return priceUsage(MODEL_HAIKU, {
    input_tokens: Math.ceil(userChars / CHARS_PER_TOKEN),
    cache_creation_input_tokens: Math.ceil(prefixChars / CHARS_PER_TOKEN),
    output_tokens: TRIAGE_MAX_TOKENS,
  }, { batch: true });
}

const getState = async (ctx: RunCtx): Promise<TriageBatchState | null> => {
  const [r] = await ctx.db.select({ counts: runs.counts }).from(runs).where(eq(runs.id, ctx.runId));
  if (!r) throw new Error(`run ${ctx.runId} not found`);
  return ((r.counts as { triageBatch?: TriageBatchState } | null)?.triageBatch) ?? null;
};
const setState = (ctx: RunCtx, st: TriageBatchState) =>
  ctx.db.update(runs).set({ counts: sql`coalesce(${runs.counts}, '{}'::jsonb) || ${JSON.stringify({ triageBatch: st })}::jsonb` }).where(eq(runs.id, ctx.runId));
const clearState = (ctx: RunCtx) =>
  ctx.db.update(runs).set({ counts: sql`coalesce(${runs.counts}, '{}'::jsonb) - 'triageBatch'` }).where(eq(runs.id, ctx.runId));

/**
 * One call of the triage half of the backfill's `triaging` step: submit a batch for the window's
 * pending items, or wait for / apply the one in flight. Returns 'triaging' until nothing is pending.
 */
export async function triageBatchStep(ctx: RunCtx, window: ItemWindow, perRunCap: number): Promise<RunStatus> {
  const st = await getState(ctx);

  if (st?.batchId) {
    let state: string;
    try {
      state = await ctx.llm.batchStatus(st.batchId);
    } catch (e) {
      state = 'error';
      await ctx.log(`triage batch ${st.batchId}: status check failed, will retry: ${e instanceof Error ? e.message : String(e)}`);
    }
    const since = new Date(st.submittingAt ?? ctx.now.toISOString());
    if (state !== 'ended') {
      if (ctx.now.getTime() - since.getTime() >= BATCH_GIVE_UP_MS) throw new Error(`triage batch ${st.batchId} not ended within 24 h of submit (last status: ${state})`);
      return 'triaging';
    }
    const entries = new Map((await ctx.llm.batchResults(st.batchId)).map((e) => [e.customId, e]));
    const ids = st.ids ?? [];
    const still = await ctx.db.select().from(items).where(and(inArray(items.id, ids), pendingWhere(ctx.runId, window)));
    const { slugs, research, submitted } = await triageContext(ctx);
    for (const item of still) {
      const e = entries.get(item.id);
      await applyTriage(ctx, item, e?.result ?? { error: e?.error ?? 'no result in the triage batch' }, slugs, true, research.has(item.sourceId), submitted.has(item.id));
    }
    await bumpCounts(ctx, { triaged: still.length });
    await clearState(ctx);
    await ctx.log(`triage batch ${st.batchId}: applied ${still.length} of ${ids.length} answers`);
    return 'triaging';
  }

  if (st?.submittingAt) {
    const msg = `possible orphan triage batch since ${st.submittingAt}: a submit started but no batch id was stored; not resubmitting`;
    await ctx.log(`triage: ${msg}`);
    throw new Error(msg);
  }

  const batch = await ctx.db.select().from(items).where(pendingWhere(ctx.runId, window)).orderBy(asc(items.publishedAt), asc(items.id)).limit(TRIAGE_BATCH_MAX);
  if (!batch.length) return 'selecting';

  const { system, names } = await triageContext(ctx);
  const reqs: { customId: string; params: LlmRequest }[] = batch.map((it) => ({ customId: it.id, params: triageRequest(it, names.get(it.sourceId) ?? 'unknown', system) }));
  // the cached prefix is the system prompt plus the emit_triage tool schema (same basis as the plan's unit cost)
  const prefix = system.length + JSON.stringify(triageInputSchema()).length;
  const worst = reqs.reduce((a, r) => a + triageItemUsd(prefix, r.params.user.length), 0);
  const spent = await runCost(ctx.db, ctx.runId);
  if (spent + worst > perRunCap) {
    const msg = `triage worst case $${worst.toFixed(2)} for ${reqs.length} items plus $${spent.toFixed(2)} already spent is over the $${perRunCap} per-run cap; use a smaller window`;
    await ctx.log(`triage: ${msg}`);
    throw new Error(msg);
  }
  const submittingAt = ctx.now.toISOString();
  await setState(ctx, { submittingAt });
  const batchId = await ctx.llm.submitBatch(reqs);
  await setState(ctx, { submittingAt, batchId, ids: reqs.map((r) => r.customId), worstCaseUsd: Number(worst.toFixed(4)) });
  await ctx.log(`triage batch ${batchId} with ${reqs.length} items, worst case $${worst.toFixed(2)}`);
  return 'triaging';
}

/** The backfill's `triaging` step: purge expired text, extract the window's items (chunk by chunk), then triage them by batch. */
export async function backfillTriagingStep(ctx: RunCtx, window: ItemWindow, perRunCap: number): Promise<RunStatus> {
  const purged = await purgeExpiredText(ctx.db, ctx.now);
  if (purged) await ctx.log(`purged expired text from ${purged} items`);
  const { remaining } = await extractPending(ctx, {}, window);
  if (remaining > 0) return 'triaging';
  return triageBatchStep(ctx, window, perRunCap);
}
