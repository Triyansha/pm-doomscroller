// Next scheduled story run: 08:00 or 18:00 America/Los_Angeles (Global Constraints, TD §3).
const laHour = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hourCycle: 'h23', hour: 'numeric' });

/** The first whole hour strictly after `now` whose LA hour is 8 or 18, as an ISO string. */
export function nextRunAt(now: Date): string {
  const t = new Date(now);
  t.setUTCMinutes(0, 0, 0);
  for (let i = 0; i < 48; i++) {
    t.setUTCHours(t.getUTCHours() + 1);
    const h = Number(laHour.format(t));
    if (h === 8 || h === 18) return t.toISOString();
  }
  throw new Error('no LA run slot in 48 hours');
}
