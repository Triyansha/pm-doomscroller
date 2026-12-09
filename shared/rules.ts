// Game rules shared by the prototype, the server and materialize(): XP table, levels, badges, streaks.
// Owner decisions (2026-12-07): no daily cap, no stop cue, no late-night block. xpFor is only the table.
import type { UserEvent } from './events.js';
import type { Competency } from './schema.js';

export const XP = { slide: 2, finished: 40, callRight: 15, callWrong: 5, stance: 10 } as const;

// XP for one event on its own. Uniqueness (once per slide, per call, per stance) and the
// finished-case bonus (XP.finished, which has no event of its own) are applied by materialize().
export function xpFor(e: UserEvent): number {
  switch (e.type) {
    case 'slide_done':
      return XP.slide;
    case 'call':
      return e.payload?.correct === true ? XP.callRight : XP.callWrong;
    case 'stance':
      return XP.stance;
    default:
      return 0;
  }
}

// Affinity weights per signal; decayed with a 30-day half-life at materialize time.
export const AFFINITY = { slide: 0.2, finished: 2, bookmark: 1, call: 0.5 } as const;
export const AFFINITY_HALF_LIFE_DAYS = 30;

export const LEVELS = [
  { xp: 0, name: 'Lurker' },
  { xp: 120, name: 'Note-taker' },
  { xp: 350, name: 'Analyst' },
  { xp: 700, name: 'Debater' },
  { xp: 1200, name: 'Strategist' },
  { xp: 2000, name: 'Decision-maker' },
];

export function levelOf(xp: number) {
  let i = 0;
  while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].xp) i++;
  const next = LEVELS[i + 1];
  return { i, name: LEVELS[i].name, next, pct: next ? (xp - LEVELS[i].xp) / (next.xp - LEVELS[i].xp) : 1 };
}

export const COMPETENCY_LABEL: Record<Competency, string> = {
  strategy: 'Strategy',
  'product-sense': 'Product sense',
  pricing: 'Pricing',
  gtm: 'Go-to-market',
  metrics: 'Metrics',
  execution: 'Execution',
  technical: 'Technical',
  'ai-product': 'AI product',
  estimation: 'Estimation',
  leadership: 'Leadership',
  critique: 'Critique',
};

// Cases finished in one competency that earn its badge (`comp-<competency>`).
export const COMPETENCY_BADGE_AT = 5;

export const BADGES: Record<string, string> = {
  'first-case': 'First full case',
  'three-cases': 'Three deep dives',
  'long-haul': 'Went the distance',
  collector: 'Five saves',
  oracle: 'Three correct calls',
  contrarian: 'Argued the other side',
  ...Object.fromEntries(
    Object.entries(COMPETENCY_LABEL).map(([k, label]) => [`comp-${k}`, `${label}: ${COMPETENCY_BADGE_AT} cases`]),
  ),
};

// ---- days -------------------------------------------------------------------------------------

const DAY_MS = 86_400_000;
const dayNum = (d: string) => Date.parse(`${d}T00:00:00Z`) / DAY_MS;
const dayStr = (n: number) => new Date(n * DAY_MS).toISOString().slice(0, 10);

// Walks back from `today` over YYYY-MM-DD days. A day with activity adds 1. A missed day may be
// bridged as a rest day (adds 0) when `canRest(day)` says so and no other rest day sits within the
// 7 days after it, so any rolling 7 days hold at most one rest day. A rest day only sticks if an
// active day comes before it. If today has no activity yet the walk starts at yesterday: an
// unfinished today never breaks the streak.
function walk(days: string[], canRest: (day: string) => boolean, today: string): { streak: number; rests: string[] } {
  const active = new Set(days);
  if (active.size === 0) return { streak: 0, rests: [] };
  const first = Math.min(...[...active].map(dayNum));
  let d = dayNum(today);
  if (!active.has(today)) d -= 1;
  const start = d;
  let streak = 0;
  const rests: number[] = []; // committed, newest first
  let pending: number | null = null; // a rest day not yet followed (further back) by an active day
  for (; d >= first; d--) {
    if (active.has(dayStr(d))) {
      if (pending !== null) rests.push(pending);
      pending = null;
      streak++;
      continue;
    }
    // two missed days in a row break it; so does a gap before any activity, except yesterday when
    // today is still open (that rest day keeps an older run alive)
    if (pending !== null || (streak === 0 && d !== start)) break;
    const last = rests[rests.length - 1];
    if (!canRest(dayStr(d)) || (last !== undefined && last - d < 7)) break;
    pending = d;
  }
  return { streak, rests: rests.map(dayStr).sort() };
}

// A day counts toward the streak with at least one finished case. Each day in `restDays` bridges a
// missed day, at most one per rolling 7 days; a second missed day in that window breaks the streak.
// `today` defaults to the UTC date, which is how the prototype keys activeDays; materialize passes
// the local (opts.tz) date.
export function streakOf(days: string[], restDays: string[] = [], today: string = new Date().toISOString().slice(0, 10)): number {
  const rest = new Set(restDays);
  return walk(days, (d) => rest.has(d), today).streak;
}

// The rest days the streak needs: every missed day that the 1-per-rolling-7 budget can bridge.
export function restDaysFor(days: string[], today: string): string[] {
  return walk(days, () => true, today).rests;
}
