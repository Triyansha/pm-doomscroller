// The month forecast inputs (TD section 9), shared by the run's budget guard (pipeline/generate.ts)
// and the cost sheet (routes/cost.ts).
import { and, desc, eq, ne, notLike, sql } from 'drizzle-orm';
import type { Db } from './db/client.js';
import { costLedger, runs } from './db/schema.js';
import { laParts, nextRunAt } from '../shared/schedule.js';

export const MEDIAN_RUNS = 10;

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

/** Median total USD per run over the last MEDIAN_RUNS runs with ledger rows (excluding `runId` when given); 0 without history. */
export async function medianRunCost(db: Db, runId?: string): Promise<number> {
  const rows = await db
    .select({ usd: sql<number>`sum(${costLedger.usd})::float8` })
    .from(costLedger)
    .innerJoin(runs, eq(runs.id, costLedger.runId))
    // Backfill sub-runs (run_key backfill-…) are one-off and not slot-sized: they must not move the per-slot median.
    .where(and(notLike(runs.runKey, 'backfill-%'), runId ? ne(costLedger.runId, runId) : undefined))
    .groupBy(costLedger.runId, runs.startedAt)
    .orderBy(desc(runs.startedAt))
    .limit(MEDIAN_RUNS);
  const v = rows.map((r) => Number(r.usd)).sort((a, b) => a - b);
  if (!v.length) return 0;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid]! : (v[mid - 1]! + v[mid]!) / 2;
}

