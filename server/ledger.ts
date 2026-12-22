import { and, eq, gte, lt, sql } from 'drizzle-orm';
import type { Db } from './db/client.js';
import { costLedger } from './db/schema.js';
import { PRICE_VERSION, priceUsage, type ModelId, type Usage } from '../shared/pricing.js';

export type LedgerKind = 'triage' | 'story' | 'retry' | 'backfill' | 'pdf' | 'hosting' | 'ask';

/** Price a call, write a cost_ledger row, and return the USD charged (rounded to 4 dp as stored). */
export async function recordUsage(
  db: Db,
  r: { runId?: string; pdfJobId?: string; model: ModelId; kind: LedgerKind; batch: boolean; usage: Usage; requestId?: string },
): Promise<number> {
  const usd = Number(priceUsage(r.model, r.usage, { batch: r.batch }).toFixed(4));
  await db.insert(costLedger).values({
    runId: r.runId,
    pdfJobId: r.pdfJobId,
    provider: 'anthropic',
    model: r.model,
    kind: r.kind,
    batch: r.batch,
    tokensIn: r.usage.input_tokens,
    tokensOut: r.usage.output_tokens,
    cacheRead: r.usage.cache_read_input_tokens ?? 0,
    cacheWrite: r.usage.cache_creation_input_tokens ?? 0,
    usd: usd.toFixed(4),
    priceVersion: PRICE_VERSION,
    requestId: r.requestId,
  });
  return usd;
}

const LA = 'America/Los_Angeles';

function laParts(d: Date): { y: number; m: number; day: number; hour: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: LA, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23',
  }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return { y: get('year'), m: get('month'), day: get('day'), hour: get('hour') };
}

/** UTC instant of 00:00 on the 1st of y-m (1-based month) in Los Angeles, DST-aware. */
function laMonthStart(y: number, m: number): Date {
  for (const offset of [7, 8]) {
    const c = new Date(Date.UTC(y, m - 1, 1, offset));
    const p = laParts(c);
    if (p.day === 1 && p.hour === 0) return c;
  }
  throw new Error(`Cannot resolve LA month start for ${y}-${m}`);
}

/** [start, next start) of the LA calendar month containing `now`. */
export function monthBounds(now: Date): { start: Date; next: Date } {
  const { y, m } = laParts(now);
  return { start: laMonthStart(y, m), next: laMonthStart(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1) };
}

/** Total USD spent in the LA calendar month containing `now`. */
export async function monthToDate(db: Db, now: Date): Promise<number> {
  const { start, next } = monthBounds(now);
  const rows = await db
    .select({ total: sql<number>`coalesce(sum(${costLedger.usd}), 0)::float8` })
    .from(costLedger)
    .where(and(gte(costLedger.at, start), lt(costLedger.at, next)));
  return Number(rows[0]?.total ?? 0);
}

/** Total USD recorded for one run so far. */
export async function runCost(db: Db, runId: string): Promise<number> {
  const [r] = await db
    .select({ total: sql<number>`coalesce(sum(${costLedger.usd}), 0)::float8` })
    .from(costLedger)
    .where(eq(costLedger.runId, runId));
  return Number(r?.total ?? 0);
}

/** USD per ledger kind in the LA calendar month containing `now`; kinds with no rows are absent. */
export async function monthByKind(db: Db, now: Date): Promise<Record<string, number>> {
  const { start, next } = monthBounds(now);
  const rows = await db
    .select({ kind: costLedger.kind, total: sql<number>`sum(${costLedger.usd})::float8` })
    .from(costLedger)
    .where(and(gte(costLedger.at, start), lt(costLedger.at, next)))
    .groupBy(costLedger.kind);
  return Object.fromEntries(rows.map((r) => [r.kind, Number(r.total)]));
}
