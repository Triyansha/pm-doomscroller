// GET /api/cost (owner cookie): the cost sheet and the top bar, every number a SELECT over
// cost_ledger and runs (Task 31, PRD K1, TD section 9).
//   mtd       spend in the LA calendar month
//   forecast  mtd + remainingRuns x median of the last 10 runs (the same inputs as decideBudget)
//   byLine    month-to-date USD per ledger kind
//   runs      the last 10 runs, newest first, with their ledger total and published count
//   nextRunPlan  only when forecast > cap: what the next run would do, from decideBudget's level
import { desc, eq, sql } from 'drizzle-orm';
import { requireOwner } from '../auth.js';
import { decideBudget, MONTHLY_CAP } from '../budget.js';
import { costLedger, runs } from '../db/schema.js';
import { medianRunCost, remainingRuns, MEDIAN_RUNS } from '../forecast.js';
import { json, withDeps, type Deps } from '../http.js';
import { monthByKind, monthToDate } from '../ledger.js';
import { COST_LINES, type CostPayload } from '../../shared/cost.js';

/** Plain-words description of what a guard level does to the next run. */
export function planFor(level: 0 | 1 | 2 | 3): string | undefined {
  if (level === 1) return 'Next run writes 3 stories instead of 5';
  if (level === 2) return 'Next run writes 3 stories and uses the cheaper model for the long ones';
  if (level === 3) return 'Next run skips writing and only gathers articles';
  return undefined;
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
      })
      .from(runs)
      .leftJoin(costLedger, eq(costLedger.runId, runs.id))
      .groupBy(runs.id)
      .orderBy(desc(runs.startedAt))
      .limit(MEDIAN_RUNS);

    const out: CostPayload = {
      mtd, forecast, cap: 100, byLine,
      runs: recent.map((r) => ({ id: r.id, runKey: r.runKey, usd: Number(r.usd), published: Number(r.published) })),
    };
    if (forecast > MONTHLY_CAP && left > 0) {
      // The next run is one of the `left` slots; level 0 is the median, level 1 writes 3 of 5 stories,
      // level 2 swaps the long cases to the cheaper model (rough ratios: the real estimate needs the candidates).
      const decision = decideBudget({
        mtd,
        estimates: { l0: median, l1: median * 0.6, l2: median * 0.4 },
        remainingRuns: left - 1,
        medianRunCost: median,
      });
      const plan = planFor(decision.level);
      if (plan) out.nextRunPlan = plan;
    }
    return json(out);
  };
}

export const GET = makeCost();
