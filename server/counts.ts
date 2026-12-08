// runs.counts (TD §12). Canonical keys are the ones the run detail shows; steps also keep their own
// nested working keys here (fetchCursor, generation, retry), which bumpCounts never touches.
import { eq, sql, type SQL } from 'drizzle-orm';
import type { Db } from './db/client.js';
import { runs } from './db/schema.js';
import type { RunCtx } from './run.js';

/**
 * Written by: fetch (fetched, failed, new, duplicate, near_duplicate), triage (triaged), select
 * (selected), collect (generated = stories that passed lint, lint_failed, retried), the audit result
 * endpoint (published). `usd` is never stored: GET /api/runs/:id sums cost_ledger on read.
 */
export const CANONICAL_COUNTS = ['fetched', 'failed', 'new', 'duplicate', 'near_duplicate', 'triaged', 'selected', 'generated', 'lint_failed', 'retried', 'published', 'usd'] as const;
export type CanonicalCount = (typeof CANONICAL_COUNTS)[number];

export const zeroCounts = (): Record<CanonicalCount, number> =>
  Object.fromEntries(CANONICAL_COUNTS.map((k) => [k, 0])) as Record<CanonicalCount, number>;

/** Atomically adds each delta to its counts key (a missing key counts as 0); other keys are untouched. */
export async function bumpRunCounts(db: Db, runId: string, partial: Partial<Record<CanonicalCount, number>>): Promise<void> {
  const entries = Object.entries(partial).filter(([, n]) => n);
  if (!entries.length) return;
  let expr: SQL = sql`coalesce(${runs.counts}, '{}'::jsonb)`;
  for (const [k, n] of entries) {
    if (!(CANONICAL_COUNTS as readonly string[]).includes(k)) throw new Error(`unknown counts key ${k}`);
    expr = sql`jsonb_set(${expr}, ARRAY[${k}]::text[], to_jsonb(coalesce((${runs.counts}->>${k})::numeric, 0) + ${n}::numeric))`;
  }
  await db.update(runs).set({ counts: expr }).where(eq(runs.id, runId));
}

export const bumpCounts = (ctx: RunCtx, partial: Partial<Record<CanonicalCount, number>>) => bumpRunCounts(ctx.db, ctx.runId, partial);
