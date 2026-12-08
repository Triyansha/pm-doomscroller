import { MODEL_HAIKU, MODEL_SONNET } from '../shared/pricing.js';

export type BudgetDecision = {
  forecast: number;
  level: 0 | 1 | 2 | 3;
  stories: 5 | 3 | 0;
  tenSlideModel: typeof MODEL_SONNET | typeof MODEL_HAIKU;
  generate: boolean;
  reason: string;
};

export const MONTHLY_CAP = 100;
export const PER_RUN_CAP = 5;

/**
 * Cost of a run at each ladder level relative to the level-0 estimate.
 * L1: 3 of 5 stories. L2: 3 stories and 10-slide cases on Haiku (~20x cheaper, roughly half the spend).
 * L3: nothing generated.
 */
type Level = { level: 0 | 1 | 2 | 3; stories: 5 | 3 | 0; model: BudgetDecision['tenSlideModel']; factor: number };
const LEVELS: readonly Level[] = [
  { level: 0, stories: 5, model: MODEL_SONNET, factor: 1 },
  { level: 1, stories: 3, model: MODEL_SONNET, factor: 3 / 5 },
  { level: 2, stories: 3, model: MODEL_HAIKU, factor: (3 / 5) * 0.5 },
  { level: 3, stories: 0, model: MODEL_HAIKU, factor: 0 },
];

/**
 * Step up from level 0 while the month forecast exceeds the cap, recomputing the run estimate at
 * each level. Forecast = spent + this run + (remainingRuns - 1) future runs at the median cost
 * (remainingRuns includes this run; future runs are scaled by the same level factor).
 */
export function decideBudget(i: {
  mtd: number;
  runEstimate: number;
  remainingRuns: number;
  medianRunCost: number;
  cap?: number;
  perRunCap?: number;
}): BudgetDecision {
  const cap = i.cap ?? MONTHLY_CAP;
  const perRunCap = i.perRunCap ?? PER_RUN_CAP;
  const future = Math.max(0, i.remainingRuns - 1);
  let chosen: Level = LEVELS[3]!;
  let forecast = i.mtd;
  for (const l of LEVELS) {
    forecast = i.mtd + (i.runEstimate + future * i.medianRunCost) * l.factor;
    if (forecast <= cap) { chosen = l; break; }
    if (l.level === 3) chosen = l;
  }
  const estimate = i.runEstimate * chosen.factor;
  let generate = chosen.level < 3;
  let reason = chosen.level === 0
    ? `forecast $${forecast.toFixed(2)} within cap $${cap}`
    : chosen.level === 3
      ? `forecast exceeds cap $${cap} at every level; generation skipped`
      : `forecast over cap $${cap}; stepped down to level ${chosen.level}`;
  if (generate && estimate > perRunCap) {
    generate = false;
    reason = `run estimate $${estimate.toFixed(2)} exceeds per-run cap $${perRunCap}`;
  }
  return {
    forecast, level: chosen.level, stories: chosen.stories,
    tenSlideModel: chosen.model, generate, reason,
  };
}
