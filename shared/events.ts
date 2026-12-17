// Append-only user events and the pure fold that turns them into UserState.
// Every device writes events; any device can rebuild the same state from the merged log, so a phone
// and a laptop that were both offline merge cleanly. materialize() sorts by (ts, id) and drops
// duplicate ids first, so arrival order and repeated delivery never change the result.
import type { Competency, Story } from './schema.js';
import { AFFINITY, AFFINITY_HALF_LIFE_DAYS, COMPETENCY_BADGE_AT, XP, restDaysFor, streakOf, xpFor } from './rules.js';

export type UserEventType =
  | 'seen'
  | 'slide_done'
  | 'bookmark'
  | 'call'
  | 'path_pick'
  | 'stance'
  | 'selfcheck'
  | 'dwell'
  | 'opened_external'
  | 'position'
  | 'submit_local';

// Payloads read by materialize (everything else is carried but ignored here):
//   slide_done { idx?: number }               slide index, kept as slidePos[storyId]
//   bookmark   { on: boolean }                key is storyId, or `${storyId}#${slideId}` with a slideId;
//                                             affinity +1 once per story, ever
//   call       { pick: number; correct: boolean }
//   stance     { stance: 'agree' | 'disagree' }
//   dwell      { ms: number }                 ts is when the dwell STARTED
//   position   { slide: number }              story is the event's storyId
//   selfcheck  { explain, alternative, evidence, mindChange: boolean }  latest per story kept (selfchecks[storyId])
export type UserEvent = {
  id: string;
  deviceId: string;
  ts: string; // ISO 8601
  type: UserEventType;
  storyId?: string;
  slideId?: string;
  payload?: Record<string, unknown>;
};

export type UserState = {
  seenStories: Record<string, string>; // storyId -> first seen ISO
  doneSlides: Record<string, string[]>; // storyId -> slide ids completed, in completion order
  finished: Record<string, string>; // storyId -> ISO of the slide_done that completed it
  bookmarks: string[]; // `${storyId}` or `${storyId}#${slideId}`, newest first
  position: { story: string; slide: number } | null;
  slidePos: Record<string, number>; // per-story last slide index
  xp: number;
  activeDays: string[]; // YYYY-MM-DD in opts.tz with any XP, ascending
  calls: Record<string, { pick: number; correct: boolean }>; // `${story}#${slide}`
  stances: Record<string, 'agree' | 'disagree'>;
  affinity: { company: Record<string, number>; skill: Record<string, number> };
  achievements: string[]; // badge ids in the order earned
  streak: number;
  restDaysUsed: string[]; // YYYY-MM-DD, ascending
  lastEventTs: string; // '' when there are no events
  time: { byDay: Record<string, number>; sessions: number; totalMs: number };
  // The debate-ready self-check, latest submission per story. Task 30's weekly pass rate = stories
  // where all four are true / stories with a selfcheck.
  selfchecks: Record<string, SelfCheck>;
};

export type SelfCheck = { explain: boolean; alternative: boolean; evidence: boolean; mindChange: boolean; ts: string };

/**
 * The story fields materialize() reads: id, subjects, competencies and the slide ids. A full Story
 * satisfies it; the server loads only these (server/state.ts loadStories) instead of every story's JSON.
 */
export type StoryFacts = Pick<Story, 'id' | 'subjects' | 'competencies'> & { slides: { id: string; kind?: string }[]; short?: { id: string; kind?: string }[] };

/**
 * The slides a reader must have done for a story to count as finished: all of them except the final
 * round, the callits that run up to the closing slide. A final round added to a story the reader had
 * already finished must not take the finish (and the streak day) away (2026-12-12, tools/requiz.ts).
 */
export function slidesToFinish(slides: StoryFacts['slides']): { id: string }[] {
  let end = slides.length - 1; // the closing slide stays required
  while (end > 0 && slides[end - 1]!.kind === 'callit') end--;
  return [...slides.slice(0, end), ...slides.slice(slides.length - 1)];
}

export type MaterializeOpts = {
  tz: string;
  now: Date;
  stories: StoryFacts[];
  // Start from this state instead of a blank one: the client folds its unsent outbox onto the last
  // state the server returned. Exact when every event is newer than base.lastEventTs and none is
  // already in base (the outbox guarantees both, barring clock skew between devices); the server
  // always folds the whole log, so any drift is corrected on the next sync. base is not mutated.
  base?: UserState;
};

// A new session starts when a dwell begins this long after the previous dwell ended.
export const SESSION_GAP_MS = 10 * 60_000;

const fmtCache = new Map<string, Intl.DateTimeFormat>();
// YYYY-MM-DD of an instant in a time zone, via Intl (DST aware, no date library).
export function localDay(ts: string | Date, tz: string): string {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
    fmtCache.set(tz, f);
  }
  const p = Object.fromEntries(f.formatToParts(typeof ts === 'string' ? new Date(ts) : ts).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

export function blankUserState(): UserState {
  return {
    seenStories: {},
    doneSlides: {},
    finished: {},
    bookmarks: [],
    position: null,
    slidePos: {},
    xp: 0,
    activeDays: [],
    calls: {},
    stances: {},
    affinity: { company: {}, skill: {} },
    achievements: [],
    streak: 0,
    restDaysUsed: [],
    lastEventTs: '',
    time: { byDay: {}, sessions: 0, totalMs: 0 },
    selfchecks: {},
  };
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const round = (n: number) => Math.round(n * 1e4) / 1e4;

export function materialize(events: UserEvent[], opts: MaterializeOpts): UserState {
  const { tz, now, stories, base } = opts;
  const byId = new Map(stories.map((s) => [s.id, s]));
  const nowMs = now.getTime();
  const halfLifeMs = AFFINITY_HALF_LIFE_DAYS * 86_400_000;

  // sort by (ts, id), then keep the first copy of each id; drop unparseable timestamps. Copies of
  // one id with different bodies (should not happen) are ordered by their JSON, so even that is
  // independent of arrival order.
  const key = (e: UserEvent) => JSON.stringify(e);
  const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const sorted = events
    .map((e) => ({ e, t: Date.parse(e.ts) }))
    .filter((x) => !Number.isNaN(x.t))
    .sort((a, b) => a.t - b.t || cmp(a.e.id, b.e.id) || cmp(key(a.e), key(b.e)));
  const seen = new Set<string>();
  const log = sorted.filter(({ e }) => !seen.has(e.id) && (seen.add(e.id), true));

  const st: UserState = base ? structuredClone(base) : blankUserState();
  st.selfchecks ??= {}; // a base from before selfchecks existed
  const active = new Set<string>(st.activeDays);
  const finishDays = new Set<string>(Object.values(st.finished).map((f) => localDay(f, tz)));
  const compFinished: Partial<Record<Competency, number>> = {};
  for (const sid of Object.keys(st.finished))
    for (const c of byId.get(sid)?.competencies ?? []) compFinished[c] = (compFinished[c] ?? 0) + 1;
  const company: Record<string, number> = { ...st.affinity.company };
  const skill: Record<string, number> = { ...st.affinity.skill };
  const dwells: { t: number; ms: number }[] = [];
  // Bookmarks are story-level for affinity: +1 once per story, the first time any of its bookmark
  // keys (story or slide) turns on, never again (re-toggling or more slide bookmarks add nothing).
  // From a base, a story bookmarked there counts as accrued (one later unbookmarked is not known).
  const bookmarkAccrued = new Set<string>(st.bookmarks.map((b) => b.split('#')[0]));

  const earn = (n: number, t: number) => {
    if (n <= 0) return;
    st.xp += n;
    active.add(localDay(new Date(t), tz));
  };
  const achieve = (id: string) => {
    if (!st.achievements.includes(id)) st.achievements.push(id);
  };
  const bump = (storyId: string, w: number, t: number) => {
    const s = byId.get(storyId);
    if (!s) return;
    const v = w * Math.pow(0.5, (nowMs - t) / halfLifeMs);
    for (const c of s.subjects) company[c] = (company[c] || 0) + v;
    for (const c of s.competencies) skill[c] = (skill[c] || 0) + v;
  };

  for (const { e, t } of log) {
    const sid = e.storyId;
    const p = e.payload ?? {};
    st.lastEventTs = e.ts;
    switch (e.type) {
      case 'seen': {
        if (sid && !st.seenStories[sid]) st.seenStories[sid] = e.ts;
        break;
      }
      case 'slide_done': {
        if (!sid || !e.slideId) break;
        if (!st.seenStories[sid]) st.seenStories[sid] = e.ts;
        if (isNum(p.idx)) st.slidePos[sid] = p.idx;
        const done = st.doneSlides[sid] ?? (st.doneSlides[sid] = []);
        if (done.includes(e.slideId)) break;
        done.push(e.slideId);
        earn(xpFor(e), t);
        bump(sid, AFFINITY.slide, t);
        const story = byId.get(sid);
        // finishing either version counts: the short one or the deep dive (owner, 2026-12-16)
        const all = (sl: StoryFacts['slides'] | undefined) => !!sl && sl.length > 0 && slidesToFinish(sl).every((x) => done.includes(x.id));
        if (story && !st.finished[sid] && (all(story.slides) || all(story.short))) {
          st.finished[sid] = e.ts;
          finishDays.add(localDay(new Date(t), tz));
          earn(XP.finished, t);
          bump(sid, AFFINITY.finished, t);
          const fin = Object.keys(st.finished).length;
          if (fin >= 1) achieve('first-case');
          if (fin >= 3) achieve('three-cases');
          if (story.slides.length >= 30) achieve('long-haul');
          for (const c of story.competencies) {
            compFinished[c] = (compFinished[c] ?? 0) + 1;
            if (compFinished[c] === COMPETENCY_BADGE_AT) achieve(`comp-${c}`);
          }
        }
        break;
      }
      case 'bookmark': {
        if (!sid || typeof p.on !== 'boolean') break;
        const key = e.slideId ? `${sid}#${e.slideId}` : sid;
        st.bookmarks = st.bookmarks.filter((b) => b !== key);
        if (p.on) {
          st.bookmarks.unshift(key);
          if (!bookmarkAccrued.has(sid)) {
            bookmarkAccrued.add(sid);
            bump(sid, AFFINITY.bookmark, t);
          }
          if (st.bookmarks.length >= 5) achieve('collector');
        }
        break;
      }
      case 'call': {
        if (!sid || !e.slideId || !isNum(p.pick) || typeof p.correct !== 'boolean') break;
        const key = `${sid}#${e.slideId}`;
        if (st.calls[key]) break; // first call by (ts, id) wins and earns
        st.calls[key] = { pick: p.pick, correct: p.correct };
        earn(xpFor(e), t);
        bump(sid, AFFINITY.call, t);
        if (Object.values(st.calls).filter((c) => c.correct).length >= 3) achieve('oracle');
        break;
      }
      case 'stance': {
        if (!sid || (p.stance !== 'agree' && p.stance !== 'disagree')) break;
        const first = !st.stances[sid];
        st.stances[sid] = p.stance;
        if (first) {
          earn(xpFor(e), t);
          if (p.stance === 'disagree') achieve('contrarian');
        }
        break;
      }
      case 'position': {
        if (sid && isNum(p.slide)) st.position = { story: sid, slide: p.slide };
        break;
      }
      case 'selfcheck': {
        if (!sid || ![p.explain, p.alternative, p.evidence, p.mindChange].every((v) => typeof v === 'boolean')) break;
        st.selfchecks[sid] = { explain: p.explain as boolean, alternative: p.alternative as boolean, evidence: p.evidence as boolean, mindChange: p.mindChange as boolean, ts: e.ts };
        break;
      }
      case 'dwell': {
        if (isNum(p.ms) && p.ms > 0) dwells.push({ t, ms: p.ms });
        break;
      }
      default:
        // path_pick, opened_external, submit_local: logged for metrics, no state here
        break;
    }
  }

  // Time in app. A dwell is attributed whole to the opts.tz day of its ts (its start), even when it
  // runs past local midnight. Sessions split where a dwell starts ≥ SESSION_GAP_MS after the
  // previous one ended. dwells are already in (ts, id) order.
  // From a base, its last event stands in for the end of its last dwell.
  let prevEnd = base?.lastEventTs ? Date.parse(base.lastEventTs) : -Infinity;
  for (const d of dwells) {
    const day = localDay(new Date(d.t), tz);
    st.time.byDay[day] = (st.time.byDay[day] || 0) + d.ms;
    st.time.totalMs += d.ms;
    if (d.t - prevEnd >= SESSION_GAP_MS) st.time.sessions++;
    prevEnd = Math.max(prevEnd, d.t + d.ms);
  }

  for (const k of Object.keys(company)) company[k] = round(company[k]);
  for (const k of Object.keys(skill)) skill[k] = round(skill[k]);
  st.affinity = { company, skill };
  st.activeDays = [...active].sort();

  const today = localDay(now, tz);
  const days = [...finishDays];
  st.restDaysUsed = restDaysFor(days, today);
  st.streak = streakOf(days, st.restDaysUsed, today);
  return st;
}
