// GET /api/cost (owner cookie): the cost sheet and the top bar, every number a SELECT over
// cost_ledger and runs (Task 31, PRD K1, TD section 9).
//   mtd       spend in the LA calendar month
//   forecast  mtd + remainingRuns x median of the last 10 runs (the same inputs as decideBudget)
//   byLine    month-to-date USD per ledger kind
//   runs      the last 10 daily runs (no backfill runs), newest first, with their ledger total and published count
//   nextRunPlan  only when forecast > cap: a level-free sentence (the real level is decided at run time)
//   lastRunNote  with it, the latest run's stored budget decision in plain words (history, not a promise)
import { desc, eq, notLike, sql } from 'drizzle-orm';
import { requireOwner } from '../auth.js';
import { MONTHLY_CAP, type BudgetDecision } from '../budget.js';
import { costLedger, runs } from '../db/schema.js';
import { medianRunCost, remainingRuns, MEDIAN_RUNS } from '../forecast.js';
import { json, withDeps, type Deps } from '../http.js';
import { monthByKind, monthToDate } from '../ledger.js';
import { BACKFILL_KEY_PREFIX } from '../run.js';
import { COST_LINES, type CostPayload } from '../../shared/cost.js';

export const OVER_CAP_PLAN =
  'The forecast is over the monthly budget, so the next run will cut back: fewer stories, a cheaper model, or no new stories, depending on how much is left.';

/** The stored decision of the latest run, in plain words, as history rather than a promise. */
export function lastRunLine(b: unknown): string | undefined {
  const d = b as Partial<BudgetDecision> | null;
  if (!d || typeof d.level !== 'number') return undefined;
  const what =
    d.level === 0 ? 'wrote 5 stories as planned'
    : d.level === 1 ? 'wrote 3 stories instead of 5'
    : d.level === 2 ? 'wrote 3 stories and used the cheaper model for the long ones'
    : 'skipped writing and only gathered articles';
  return `Last run: ${what} (budget guard).`;
}

export function makeCost(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  return async function GET(req: Request): Promise<Response> {
    const auth = await requireOwner(req);
    if (auth instanceof Response) return auth;
    const db = deps.getDb();
    const now = deps.now();
    const [mtd, kinds, median] = await Promise.all([monthToDate(db, now), monthByKind(db, now), medianRunCost(db)]);
    const left = remainingRuns(now);
    const forecast = mtd + left * median;
    const byLine = Object.fromEntries(COST_LINES.map((k) => [k, kinds[k] ?? 0])) as CostPayload['byLine'];

    const recent = await db
      .select({
        id: runs.id,
        runKey: runs.runKey,
        usd: sql<number>`coalesce(sum(${costLedger.usd}), 0)::float8`,
        published: sql<number>`coalesce((${runs.counts}->>'published')::float8, 0)`,
        budget: runs.budget,
      })
      .from(runs)
      .leftJoin(costLedger, eq(costLedger.runId, runs.id))
      // Daily runs only: backfill sub-runs are one-off (their spend still shows in byLine as `backfill`).
      .where(notLike(runs.runKey, `${BACKFILL_KEY_PREFIX}%`))
      .groupBy(runs.id, runs.budget)
      .orderBy(desc(runs.startedAt))
      .limit(MEDIAN_RUNS);

    const out: CostPayload = {
      mtd, forecast, cap: MONTHLY_CAP, byLine,
      runs: recent.map((r) => ({ id: r.id, runKey: r.runKey, usd: Number(r.usd), published: Number(r.published) })),
    };
    if (forecast > MONTHLY_CAP && left > 0) {
      out.nextRunPlan = OVER_CAP_PLAN;
      const last = lastRunLine(recent[0]?.budget);
      if (last) out.lastRunNote = last;
    }
    return json(out);
  };
}

export const GET = makeCost();
