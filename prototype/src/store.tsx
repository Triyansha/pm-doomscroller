import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Competency, Story } from './types';

// Prototype persistence: localStorage on this device.
// SIMULATED: the full build syncs this same shape to a cloud DB (see specs/tech-design.md),
// so seen posts, slides, bookmarks and position follow you across devices.

export interface Submission {
  id: string;
  url: string;
  at: string;
  status: 'queued' | 'duplicate' | 'invalid';
  note: string;
}

export interface AppState {
  seenStories: Record<string, string>; // storyId -> first seen ISO
  doneSlides: Record<string, string[]>; // storyId -> slide ids completed
  finished: Record<string, string>; // storyId -> finished ISO
  bookmarks: string[]; // `${storyId}` or `${storyId}#${slideId}`
  position: { story: string; slide: number } | null;
  slidePos: Record<string, number>; // per-story last slide index
  xp: number;
  activeDays: string[]; // YYYY-MM-DD
  calls: Record<string, { pick: number; correct: boolean }>; // `${story}#${slide}`
  stances: Record<string, 'agree' | 'disagree'>; // opinion commits
  affinity: { company: Record<string, number>; skill: Record<string, number> };
  submissions: Submission[];
  achievements: string[];
}

const blank: AppState = {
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
  submissions: [],
  achievements: [],
};

const KEY = 'pmds:v1';

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blank;
    return { ...blank, ...JSON.parse(raw) };
  } catch {
    return blank;
  }
}

const today = () => new Date().toISOString().slice(0, 10);

export function streakOf(days: string[]): number {
  const set = new Set(days);
  let n = 0;
  const d = new Date();
  // a streak survives if today isn't done yet but yesterday was
  if (!set.has(d.toISOString().slice(0, 10))) d.setDate(d.getDate() - 1);
  while (set.has(d.toISOString().slice(0, 10))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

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

export interface Toast {
  id: number;
  text: string;
  big?: boolean;
}

interface Ctx {
  s: AppState;
  toasts: Toast[];
  markSlide: (story: Story, slideId: string, idx: number) => void;
  setPosition: (story: string, slide: number) => void;
  toggleBookmark: (key: string) => void;
  call: (storyId: string, slideId: string, pick: number, correct: boolean) => void;
  commit: (storyId: string, stance: 'agree' | 'disagree') => void;
  submit: (url: string, knownUrls: string[]) => Submission;
  bump: (companies: string[], skills: Competency[], w: number) => void;
  reset: () => void;
  notify: (text: string) => void;
}

const C = createContext<Ctx | null>(null);

export function normalizeUrl(u: string): string | null {
  try {
    const url = new URL(u.trim());
    if (!/^https?:$/.test(url.protocol)) return null;
    url.hash = '';
    [...url.searchParams.keys()].forEach((k) => {
      if (/^(utm_|ref$|ref_|fbclid|gclid|mc_|s$|r$)/i.test(k)) url.searchParams.delete(k);
    });
    url.hostname = url.hostname.replace(/^www\./, '').toLowerCase();
    let out = url.toString();
    if (out.endsWith('/')) out = out.slice(0, -1);
    return out.replace(/^http:/, 'https:');
  } catch {
    return null;
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<AppState>(load);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const tid = useRef(0);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      /* private mode: state lives in memory */
    }
  }, [s]);

  const toast = useCallback((text: string, big = false) => {
    const id = ++tid.current;
    setToasts((t) => [...t, { id, text, big }]);
    if (big && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      import('canvas-confetti').then(({ default: confetti }) =>
        confetti({ particleCount: 70, spread: 70, origin: { y: 0.15 }, colors: ['#f2b84b', '#7dd3a8', '#ffffff'], disableForReducedMotion: true }),
      );
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), big ? 2600 : 1600);
  }, []);

  const award = useCallback(
    (st: AppState, n: number, why?: string): AppState => {
      if (why) toast(`+${n} xp  ${why}`);
      const before = levelOf(st.xp).i;
      const xp = st.xp + n;
      const after = levelOf(xp);
      if (after.i > before) setTimeout(() => toast(`Level up: ${after.name}`, true), 400);
      const d = today();
      return { ...st, xp, activeDays: st.activeDays.includes(d) ? st.activeDays : [...st.activeDays, d] };
    },
    [toast],
  );

  const achieve = useCallback(
    (st: AppState, id: string, label: string): AppState => {
      if (st.achievements.includes(id)) return st;
      setTimeout(() => toast(`Badge: ${label}`, true), 700);
      return { ...st, achievements: [...st.achievements, id] };
    },
    [toast],
  );

  const markSlide = useCallback(
    (story: Story, slideId: string, idx: number) => {
      setS((st) => {
        let n = { ...st, slidePos: { ...st.slidePos, [story.id]: idx } };
        if (!n.seenStories[story.id]) n.seenStories = { ...n.seenStories, [story.id]: new Date().toISOString() };
        const done = n.doneSlides[story.id] || [];
        if (!done.includes(slideId)) {
          const nd = [...done, slideId];
          n.doneSlides = { ...n.doneSlides, [story.id]: nd };
          n = award(n, 2);
          // personalization signal: dwell on a slide nudges affinity a little
          n = bumpInto(n, story.subjects, story.competencies, 0.2);
          if (nd.length === story.slides.length && !n.finished[story.id]) {
            n.finished = { ...n.finished, [story.id]: new Date().toISOString() };
            n = award(n, 40, 'case finished');
            n = bumpInto(n, story.subjects, story.competencies, 2);
            const fin = Object.keys(n.finished).length;
            if (fin === 1) n = achieve(n, 'first-case', 'First full case');
            if (fin === 3) n = achieve(n, 'three-cases', 'Three deep dives');
            if (story.slides.length >= 30) n = achieve(n, 'long-haul', 'Went the distance on a 30+ slide case');
          }
        }
        return n;
      });
    },
    [award, achieve],
  );

  const setPosition = useCallback((story: string, slide: number) => {
    setS((st) =>
      st.position?.story === story && st.position.slide === slide ? st : { ...st, position: { story, slide } },
    );
  }, []);

  const toggleBookmark = useCallback(
    (key: string) => {
      setS((st) => {
        const has = st.bookmarks.includes(key);
        toast(has ? 'Removed from saved' : 'Saved');
        let n = { ...st, bookmarks: has ? st.bookmarks.filter((b) => b !== key) : [key, ...st.bookmarks] };
        if (!has && n.bookmarks.length === 5) n = achieve(n, 'collector', 'Five saves');
        return n;
      });
    },
    [toast, achieve],
  );

  const call = useCallback(
    (storyId: string, slideId: string, pick: number, correct: boolean) => {
      setS((st) => {
        const k = `${storyId}#${slideId}`;
        if (st.calls[k]) return st;
        let n = { ...st, calls: { ...st.calls, [k]: { pick, correct } } };
        n = award(n, correct ? 15 : 5, correct ? 'called it' : 'for committing');
        const right = Object.values(n.calls).filter((c) => c.correct).length;
        if (right === 3) n = achieve(n, 'oracle', 'Three correct calls');
        return n;
      });
    },
    [award, achieve],
  );

  const commit = useCallback(
    (storyId: string, stance: 'agree' | 'disagree') => {
      setS((st) => {
        if (st.stances[storyId]) return { ...st, stances: { ...st.stances, [storyId]: stance } };
        let n = { ...st, stances: { ...st.stances, [storyId]: stance } };
        n = award(n, 10, 'took a position');
        if (stance === 'disagree') n = achieve(n, 'contrarian', 'Argued the other side');
        return n;
      });
    },
    [award, achieve],
  );

  const submit = useCallback(
    (raw: string, knownUrls: string[]): Submission => {
      const norm = normalizeUrl(raw);
      const id = Math.random().toString(36).slice(2, 9);
      const at = new Date().toISOString();
      let sub: Submission;
      if (!norm) sub = { id, url: raw, at, status: 'invalid', note: 'That does not look like an http(s) link.' };
      else if (knownUrls.map(normalizeUrl).includes(norm) || s.submissions.some((x) => normalizeUrl(x.url) === norm && x.status === 'queued'))
        sub = { id, url: norm, at, status: 'duplicate', note: 'Already in your registry. Nothing new queued.' };
      else sub = { id, url: norm, at, status: 'queued', note: `Queued for the next ingestion run (${nextRun()}).` };
      setS((st) => ({ ...st, submissions: [sub, ...st.submissions] }));
      if (sub.status === 'queued') toast('Queued for next run');
      return sub;
    },
    [s.submissions, toast],
  );

  const bump = useCallback((companies: string[], skills: Competency[], w: number) => {
    setS((st) => bumpInto(st, companies, skills, w));
  }, []);

  const reset = useCallback(() => setS(blank), []);

  const v = useMemo(
    () => ({ s, toasts, markSlide, setPosition, toggleBookmark, call, commit, submit, bump, reset, notify: (t: string) => toast(t, true) }),
    [s, toasts, markSlide, setPosition, toggleBookmark, call, commit, submit, bump, reset, toast],
  );
  return <C.Provider value={v}>{children}</C.Provider>;
}

function bumpInto(st: AppState, companies: string[], skills: Competency[], w: number): AppState {
  const company = { ...st.affinity.company };
  const skill = { ...st.affinity.skill };
  companies.forEach((c) => (company[c] = +((company[c] || 0) + w).toFixed(2)));
  skills.forEach((c) => (skill[c] = +((skill[c] || 0) + w).toFixed(2)));
  return { ...st, affinity: { company, skill } };
}

// Next ingestion run: 08:00 or 18:00 America/Los_Angeles (DST aware via Intl).
export function nextRun(now = new Date()): string {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    hour: 'numeric',
    hour12: false,
  });
  const h = Number(fmt.format(now));
  const label = h < 8 ? 'today 8 a.m.' : h < 18 ? 'today 6 p.m.' : 'tomorrow 8 a.m.';
  return `${label} Pacific`;
}

export function useStore() {
  const v = useContext(C);
  if (!v) throw new Error('StoreProvider missing');
  return v;
}
