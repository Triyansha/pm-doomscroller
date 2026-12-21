// GET /api/cost response (Task 31), shared by server/routes/cost.ts and the app.
export const COST_LINES = ['story', 'triage', 'retry', 'pdf', 'backfill', 'hosting', 'ask'] as const;
export type CostLine = (typeof COST_LINES)[number];

export interface CostPayload {
  /** Month-to-date spend, USD (LA calendar month). */
  mtd: number;
  /** mtd + remaining runs x median of the last 10 runs (TD section 9). */
  forecast: number;
  cap: number;
  byLine: Record<CostLine, number>;
  /** Latest runs first. `usd` is the run's ledger total; `published` its published stories. */
  runs: { id: string; runKey: string; usd: number; published: number }[];
  /** Level-free sentence when the forecast is over the cap. */
  nextRunPlan?: string;
  /** With nextRunPlan: what the latest run's stored budget decision did, as history. */
  lastRunNote?: string;
}
