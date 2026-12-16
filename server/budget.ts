import { MODEL_HAIKU, MODEL_SONNET } from '../shared/pricing.js';

export type BudgetDecision = {
  forecast: number;
  level: 0 | 1 | 2 | 3;
  /** 5 / 3 / 0 for the twice-daily run; the backfill (tools/backfill.ts) sets its own N. */
  stories: number;
  tenSlideModel: typeof MODEL_SONNET | typeof MODEL_HAIKU;
  generate: boolean;
  reason: string;
};

export const MONTHLY_CAP = 150; // owner, 2026-12-16: OK to exceed the old $100 by $50
export const PER_RUN_CAP = 5;

type Level = { level: 0 | 1 | 2 | 3; stories: 5 | 3 | 0; model: BudgetDecision['tenSlideModel'] };
const LEVELS: readonly Level[] = [
  { level: 0, stories: 5, model: MODEL_SONNET },
  { level: 1, stories: 3, model: MODEL_SONNET },
  { level: 2, stories: 3, model: MODEL_HAIKU },
];

export type BudgetInput = {
  /** Spend so far this LA month. */
  mtd: number;
  /** Estimated cost of THIS run at each level, from prompt token counts plus max_tokens (TD section 9). Level 3 is 0. */
  estimates: { l0: number; l1: number; l2: number };
  /** Runs still to come this month, EXCLUDING this run. Each is guarded on its own, so never scaled by level. */
  remainingRuns: number;
  medianRunCost: number;
  cap?: number;
  perRunCap?: number;
};

/**
 * Start at level 0 and step up while `forecast(level) > cap || estimates[level] > perRunCap`.
 * forecast = mtd + levelEstimate + remainingRuns * medianRunCost (TD section 9).
 * Any no-generation result is level 3, stories 0, generate false.
 */
export function decideBudget(i: BudgetInput): BudgetDecision {
  const cap = i.cap ?? MONTHLY_CAP;
  const perRunCap = i.perRunCap ?? PER_RUN_CAP;
  const future = i.remainingRuns * i.medianRunCost;
  const est = [i.estimates.l0, i.estimates.l1, i.estimates.l2];
  let last = '';
  for (const l of LEVELS) {
    const e = est[l.level]!;
    const forecast = i.mtd + e + future;
    const overMonth = forecast > cap;
    const overRun = e > perRunCap;
    if (!overMonth && !overRun) {
      return {
        forecast, level: l.level, stories: l.stories, tenSlideModel: l.model, generate: true,
        reason: l.level === 0
          ? `monthly forecast $${forecast.toFixed(2)} within $${cap}`
          : `stepped down to level ${l.level}: forecast $${forecast.toFixed(2)} fits $${cap}`,
      };
    }
    const why: string[] = [];
    if (overMonth) why.push(`monthly forecast $${forecast.toFixed(2)} over $${cap}`);
    if (overRun) why.push(`run estimate $${e.toFixed(2)} over $${perRunCap} per-run cap`);
    last = why.join(' and ');
  }
  return {
    forecast: i.mtd + future, level: 3, stories: 0, tenSlideModel: MODEL_HAIKU, generate: false,
    reason: `no generation: ${last}`,
  };
}
