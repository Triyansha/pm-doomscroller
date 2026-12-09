// A publication-date window for the backfill (tools/backfill.ts): [from, to). Items with no date
// are in no window: the backfill cannot place them in a month, so they are left to the ordinary
// runs. The twice-daily run passes no window and sees every item, as before.
import { and, gte, lt, type SQL } from 'drizzle-orm';
import { items } from '../db/schema.js';

export type ItemWindow = { from: Date; to: Date };

/** SQL condition on items.published_at for the window. */
export function inWindow(w: ItemWindow): SQL {
  return and(gte(items.publishedAt, w.from), lt(items.publishedAt, w.to))!;
}

export function dateInWindow(d: Date | null, w: ItemWindow): boolean {
  return !!d && d >= w.from && d < w.to;
}
