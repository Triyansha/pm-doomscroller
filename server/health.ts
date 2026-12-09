// Staleness banner (TD §12). Slot math comes from shared/schedule.ts.
//
// Definition: the latest slot (LA 08:00 or 18:00) whose 2-hour window has passed is "published" when
// at least one story has published_at at or after that slot's start. We read stories, not runs.counts:
// a story is the thing the owner sees, and it also covers the audit finishing long after the run is done.
// If it is not published the banner shows, whether the run failed, is still going, or never existed
// (crons off: that is what the banner is for). The one exception is a database with zero daily runs
// ever (a fresh deploy, even one that already ran the backfill), which stays quiet. Backfill runs
// (run_key backfill-…) and their stories never count: a backfill story published by the audit says
// nothing about whether the daily slot ran.
import { and, count, eq, gte, isNull, like, max, notInArray, notLike, or } from 'drizzle-orm';
import type { Db } from './db/client.js';
import { runs, stories } from './db/schema.js';
import { BACKFILL_KEY_PREFIX } from './run.js';
import { laParts, laSlot } from '../shared/schedule.js';

export const STALE_AFTER_MS = 2 * 3_600_000;
const HOUR = 3_600_000;

/** Start of the latest slot at or before `t` (whole hours, so DST-safe). */
function slotAtOrBefore(t: Date): Date {
  let x = Math.floor(t.getTime() / HOUR) * HOUR;
  for (let i = 0; i < 49; i++, x -= HOUR) if (laSlot(new Date(x)).runKey) return new Date(x);
  throw new Error('no LA run slot in 48 hours');
}

const clock = (slot: Date) => (laParts(slot).hour === 8 ? '8 a.m.' : '6 p.m.');
const dayNum = (d: Date) => {
  const p = laParts(d);
  return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day)) / 86_400_000;
};

function dayLabel(slot: Date, now: Date): string {
  const diff = dayNum(now) - dayNum(slot);
  if (diff === 0) return 'today';
  if (diff === 1) return 'yesterday';
  return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', weekday: 'short', month: 'short', day: 'numeric' }).format(slot);
}

export async function staleBanner(db: Db, now: Date): Promise<string | undefined> {
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(runs).where(notLike(runs.runKey, `${BACKFILL_KEY_PREFIX}%`));
  if (!n) return undefined;
  const slot = slotAtOrBefore(new Date(now.getTime() - STALE_AFTER_MS));
  const backfillRuns = db.select({ id: runs.id }).from(runs).where(like(runs.runKey, `${BACKFILL_KEY_PREFIX}%`));
  const live = and(eq(stories.status, 'published'), or(isNull(stories.runId), notInArray(stories.runId, backfillRuns)));
  const [fresh] = await db.select({ id: stories.id }).from(stories).where(and(live, gte(stories.publishedAt, slot))).limit(1);
  if (fresh) return undefined;
  const [last] = await db.select({ at: max(stories.publishedAt) }).from(stories).where(live);
  const good = last?.at ? slotAtOrBefore(last.at) : null;
  return `The ${clock(slot)} run hasn't finished. Last good run: ${good ? `${dayLabel(good, now)} ${clock(good)}` : 'none yet.'}`;
}
