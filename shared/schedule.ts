// Run schedule: 08:00 and 18:00 America/Los_Angeles (TD §3). Vercel Cron runs in UTC every hour (so
// unfinished runs are collected promptly); laSlot() is the guard that decides which tick starts a run. Shared by the server
// (cron guard, feed nextRun) and the client (nextRunLabel), so there is one implementation.

const fmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  hourCycle: 'h23',
  hour: 'numeric',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export const SLOT_HOURS = [8, 18] as const;

/** LA wall-clock date parts for an instant. */
export function laParts(now: Date): { year: string; month: string; day: string; hour: number } {
  const parts = fmt.formatToParts(now);
  const get = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)!.value;
  return { year: get('year'), month: get('month'), day: get('day'), hour: Number(get('hour')) };
}

const isSlot = (h: number) => h === 8 || h === 18;

/**
 * The LA hour at `now`, and the run key (`YYYY-MM-DD-HH`, LA date) when that hour is a slot.
 * `runKey` is null for the DST twin that lands at LA 7, 9, 17 or 19.
 */
export function laSlot(now: Date): { laHour: number; runKey: string | null } {
  const { year, month, day, hour } = laParts(now);
  return { laHour: hour, runKey: isSlot(hour) ? `${year}-${month}-${day}-${String(hour).padStart(2, '0')}` : null };
}

/** The first whole hour strictly after `now` whose LA hour is 8 or 18, as an ISO string. */
export function nextRunAt(now: Date): string {
  const t = new Date(now);
  t.setUTCMinutes(0, 0, 0);
  for (let i = 0; i < 48; i++) {
    t.setUTCHours(t.getUTCHours() + 1);
    if (isSlot(laParts(t).hour)) return t.toISOString();
  }
  throw new Error('no LA run slot in 48 hours');
}

/** Human label for the next run, e.g. "today 6 p.m. Pacific". */
export function nextRunLabel(now: Date = new Date()): string {
  const next = new Date(nextRunAt(now));
  const a = laParts(now);
  const b = laParts(next);
  const day = a.year === b.year && a.month === b.month && a.day === b.day ? 'today' : 'tomorrow';
  return `${day} ${b.hour === 8 ? '8 a.m.' : '6 p.m.'} Pacific`;
}
