// A publication-date window for the backfill (tools/backfill.ts): [from, to). Items with no date
// are in no window: the backfill cannot place them in a month, so they are left to the ordinary
// runs. The twice-daily run passes no window and sees every item, as before.
import { and, eq, gte, lt, type SQL } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { items } from '../db/schema.js';

export type ItemWindow = { from: Date; to: Date };

/** SQL condition on items.published_at for the window. */
export function inWindow(w: ItemWindow): SQL {
  return and(gte(items.publishedAt, w.from), lt(items.publishedAt, w.to))!;
}

export function dateInWindow(d: Date | null, w: ItemWindow): boolean {
  return !!d && d >= w.from && d < w.to;
}

/**
 * Flags every item published in the window as the backfill's (items.backfill), so the twice-daily
 * runs never extract, triage or select them. Idempotent. Returns how many were newly flagged.
 */
export async function markBackfillItems(db: Db, w: ItemWindow): Promise<number> {
  const got = await db.update(items).set({ backfill: true }).where(and(inWindow(w), eq(items.backfill, false))).returning({ id: items.id });
  return got.length;
}
