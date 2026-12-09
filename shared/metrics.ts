// Weekly learning metrics (PRD §2.1), folded from the raw event log. They need event timestamps
// (sessions, revisits), which UserState does not keep, so the server computes them (GET /api/metrics).
import { SESSION_GAP_MS, localDay, materialize, type UserEvent } from './events.js';

export type WeeklyMetrics = {
  /** The 7 local days ending today, oldest first. */
  days: string[];
  returnDays: number; // days with at least one slide_done, of 7
  finishedCases: number;
  casesPerDay: number | null; // finished cases per day that had one; null when none
  sessions: number; // sessions with at least one slide_done
  slidesPerSession: number | null;
  selfCheck: { passed: number; total: number; rate: number | null }; // all four boxes ticked
  bookmarks: { made: number; revisited: number }; // reopened at least 2 days after saving
  timeMs: number;
};

const dayNum = (d: string) => Date.parse(`${d}T00:00:00Z`) / 86_400_000;
const ACTIVITY = new Set(['slide_done', 'call', 'stance', 'selfcheck', 'seen', 'bookmark', 'dwell']);

export function weeklyMetrics(events: UserEvent[], now: Date, tz: string, stories: Parameters<typeof materialize>[1]['stories'] = []): WeeklyMetrics {
  const today = localDay(now, tz);
  const days = Array.from({ length: 7 }, (_, i) => new Date(dayNum(today) * 86_400_000 - (6 - i) * 86_400_000).toISOString().slice(0, 10));
  const inWeek = new Set(days);
  const ids = new Set<string>();
  const log = events
    .filter((e) => !Number.isNaN(Date.parse(e.ts)) && !ids.has(e.id) && (ids.add(e.id), true))
    .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts) || (a.id < b.id ? -1 : 1));
  const week = log.filter((e) => inWeek.has(localDay(e.ts, tz)));

  const slideDays = new Set(week.filter((e) => e.type === 'slide_done').map((e) => localDay(e.ts, tz)));

  const st = materialize(log, { tz, now, stories });
  const finishDays = Object.values(st.finished).map((f) => localDay(f, tz)).filter((d) => inWeek.has(d));
  const finishedCases = finishDays.length;

  // sessions: activity with gaps under SESSION_GAP_MS; only those with a slide_done count
  let sessions = 0;
  let slides = 0;
  let prev = -Infinity;
  let cur = 0;
  const close = () => cur > 0 && (sessions++, (slides += cur));
  for (const e of week) {
    if (!ACTIVITY.has(e.type)) continue;
    const t = Date.parse(e.ts);
    if (t - prev >= SESSION_GAP_MS) (close(), (cur = 0));
    if (e.type === 'slide_done') cur++;
    prev = t;
  }
  close();

  // PRD §2.1: of finished stories, the share with all four boxes ticked
  const checks = Object.entries(st.selfchecks).filter(([sid, c]) => st.finished[sid] && inWeek.has(localDay(c.ts, tz))).map(([, c]) => c);
  const passed = checks.filter((c) => c.explain && c.alternative && c.evidence && c.mindChange).length;

  // bookmarks: the first time a story was bookmarked in the week; revisited when the story is seen,
  // read or resumed on a later local day at least 2 days on
  const saved = new Map<string, string>();
  for (const e of week) if (e.type === 'bookmark' && e.payload?.on === true && e.storyId && !saved.has(e.storyId)) saved.set(e.storyId, localDay(e.ts, tz));
  const reopens = new Map<string, number[]>(); // storyId -> day numbers of seen/slide_done/position
  for (const e of log)
    if (e.storyId && saved.has(e.storyId) && ['seen', 'slide_done', 'position'].includes(e.type)) (reopens.get(e.storyId) ?? reopens.set(e.storyId, []).get(e.storyId)!).push(dayNum(localDay(e.ts, tz)));
  let revisited = 0;
  for (const [sid, day] of saved) if (reopens.get(sid)?.some((d) => d - dayNum(day) >= 2)) revisited++;

  const timeMs = week.reduce((a, e) => a + (e.type === 'dwell' && typeof e.payload?.ms === 'number' && e.payload.ms > 0 ? e.payload.ms : 0), 0);

  return {
    days,
    returnDays: slideDays.size,
    finishedCases,
    casesPerDay: finishedCases ? finishedCases / new Set(finishDays).size : null,
    sessions,
    slidesPerSession: sessions ? slides / sessions : null,
    selfCheck: { passed, total: checks.length, rate: checks.length ? passed / checks.length : null },
    bookmarks: { made: saved.size, revisited },
    timeMs,
  };
}
