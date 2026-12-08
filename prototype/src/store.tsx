import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Story } from './types';
import { BADGES, LEVELS, XP, levelOf, streakOf } from '../../shared/rules';
import { blankUserState, materialize, type UserEvent, type UserState } from '../../shared/events';
import { LEGACY_KEY, clearOutbox, enqueue, migrateLocalNow, newEvent, onServerState, outboxReady, pending, startSync } from './sync';

// State is a fold of events (shared/events.ts). Every action appends a UserEvent to the outbox
// (sync.ts) and re-folds locally at once: the unsent outbox on top of the last state the server
// returned. The outbox flushes to /api/events in the background, so the phone and the laptop share
// one state; the UI never waits on the network.

export interface Submission {
  id: string;
  url: string;
  at: string;
  status: 'queued' | 'duplicate' | 'invalid';
  note: string;
}

/** UserState (see shared/events.ts) plus this device's link submissions (local until Task 23). */
export type AppState = UserState & { submissions: Submission[] };

export const TZ = 'America/Los_Angeles';
const VIEW_KEY = 'pmds:view'; // last folded state, so the first paint needs no IndexedDB read
const REMOTE_KEY = 'pmds:remote'; // last state the server returned
const SUBS_KEY = 'pmds:submissions';

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function write(key: string, v: unknown) {
  try {
    if (v === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* private mode: state lives in memory */
  }
}

// Levels and streaks live in shared/rules.ts (one source for the prototype, server and materialize()).
// The streak to show is state.streak (finished cases per Pacific day, with rest days).
export { LEVELS, levelOf, streakOf };

export interface Toast {
  id: number;
  text: string;
  big?: boolean;
}

type EventFields = Partial<Pick<UserEvent, 'storyId' | 'slideId' | 'payload' | 'ts'>>;

interface Ctx {
  s: AppState;
  toasts: Toast[];
  markSlide: (story: Story, slideId: string, idx: number) => void;
  setPosition: (story: string, slide: number) => void;
  toggleBookmark: (key: string) => void;
  call: (storyId: string, slideId: string, pick: number, correct: boolean) => void;
  commit: (storyId: string, stance: 'agree' | 'disagree') => void;
  submit: (url: string, knownUrls: string[]) => Submission;
  /** Logs any other event (dwell, opened_external, path_pick, selfcheck). A dwell's ts is its START. */
  record: (type: UserEvent['type'], fields?: EventFields) => void;
  reset: () => void;
  notify: (text: string) => void;
  /** The first state the server returned since open (null until then); set once, never updated. */
  firstServerState: UserState | null;
  /** True once the reader has touched, scrolled, clicked or typed since open. */
  hasUserMoved: () => boolean;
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

export function StoreProvider({ stories, children }: { stories: Story[]; children: ReactNode }) {
  // every story this app has loaded (bundled or feed, plus PDF stories once read): materialize needs
  // their slides to know when a case is finished
  const known = useRef(new Map<string, Story>());
  stories.forEach((x) => known.current.set(x.id, x));
  const remote = useRef<UserState | null>(read<UserState>(REMOTE_KEY));

  const fold = useCallback(
    (): UserState =>
      materialize(pending(), { tz: TZ, now: new Date(), stories: [...known.current.values()], base: remote.current ?? undefined }),
    [],
  );

  const [view, setView] = useState<UserState>(() => {
    const queued = migrateLocalNow().count; // once per browser: pmds:v1 -> events
    const cached = read<UserState>(VIEW_KEY);
    return cached && !queued ? { ...blankUserState(), ...cached } : fold();
  });
  const viewRef = useRef(view);
  const [submissions, setSubmissions] = useState<Submission[]>(
    () => read<Submission[]>(SUBS_KEY) ?? read<{ submissions?: Submission[] }>(LEGACY_KEY)?.submissions ?? [],
  );
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [firstServerState, setFirstServerState] = useState<UserState | null>(null);
  const tid = useRef(0);

  // Programmatic scrolls (resume on open) must not record a position: a stale local resume would
  // otherwise out-date (by ts) the newer position another device synced. Only a reader's own
  // input counts, so positions are recorded once they have moved.
  const userMoved = useRef(false);
  useEffect(() => {
    const mark = () => (userMoved.current = true);
    const evs = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
    evs.forEach((e) => window.addEventListener(e, mark, { capture: true, passive: true }));
    return () => evs.forEach((e) => window.removeEventListener(e, mark, { capture: true }));
  }, []);
  const hasUserMoved = useCallback(() => userMoved.current, []);

  const show = useCallback((st: UserState) => {
    viewRef.current = st;
    setView(st);
  }, []);

  useEffect(() => write(VIEW_KEY, view), [view]);
  useEffect(() => write(SUBS_KEY, submissions), [submissions]);

  useEffect(() => {
    const off = onServerState((st) => {
      remote.current = st;
      write(REMOTE_KEY, st);
      show(fold());
      setFirstServerState((f) => f ?? st);
    });
    outboxReady().then(() => show(fold()));
    const stop = startSync();
    return () => {
      off();
      stop();
    };
  }, [fold, show]);

  const toast = useCallback((text: string, big = false) => {
    const id = ++tid.current;
    setToasts((t) => [...t, { id, text, big }]);
    if (big && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      import('canvas-confetti').then(({ default: confetti }) =>
        confetti({ particleCount: 70, spread: 70, origin: { y: 0.15 }, colors: ['#f2b84b', '#7dd3a8', '#ffffff'], disableForReducedMotion: true }),
      );
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), big ? 2600 : 1600);
  }, []);

  // Queue events, re-fold, and celebrate what changed. Returns the states before and after.
  const act = useCallback(
    (events: UserEvent[]) => {
      const prev = viewRef.current;
      events.forEach(enqueue);
      const next = fold();
      show(next);
      const after = levelOf(next.xp);
      if (after.i > levelOf(prev.xp).i) setTimeout(() => toast(`Level up: ${after.name}`, true), 400);
      for (const a of next.achievements)
        if (!prev.achievements.includes(a)) setTimeout(() => toast(`Badge: ${BADGES[a] ?? a}`, true), 700);
      return { prev, next };
    },
    [fold, show, toast],
  );

  const markSlide = useCallback(
    (story: Story, slideId: string, idx: number) => {
      known.current.set(story.id, story);
      const st = viewRef.current;
      if (st.doneSlides[story.id]?.includes(slideId) && st.slidePos[story.id] === idx) return;
      const { prev, next } = act([newEvent('slide_done', { storyId: story.id, slideId, payload: { idx } })]);
      if (next.finished[story.id] && !prev.finished[story.id]) toast(`+${XP.finished} xp  case finished`);
    },
    [act, toast],
  );

  const setPosition = useCallback(
    (story: string, slide: number) => {
      const p = viewRef.current.position;
      if (!userMoved.current || (p?.story === story && p.slide === slide)) return;
      act([newEvent('position', { storyId: story, payload: { slide } })]);
    },
    [act],
  );

  const toggleBookmark = useCallback(
    (key: string) => {
      const has = viewRef.current.bookmarks.includes(key);
      const [storyId, slideId] = key.split('#');
      toast(has ? 'Removed from saved' : 'Saved');
      act([newEvent('bookmark', { storyId, ...(slideId ? { slideId } : {}), payload: { on: !has } })]);
    },
    [act, toast],
  );

  const call = useCallback(
    (storyId: string, slideId: string, pick: number, correct: boolean) => {
      if (viewRef.current.calls[`${storyId}#${slideId}`]) return;
      act([newEvent('call', { storyId, slideId, payload: { pick, correct } })]);
      toast(correct ? `+${XP.callRight} xp  called it` : `+${XP.callWrong} xp  for committing`);
    },
    [act, toast],
  );

  const commit = useCallback(
    (storyId: string, stance: 'agree' | 'disagree') => {
      const was = viewRef.current.stances[storyId];
      if (was === stance) return;
      act([newEvent('stance', { storyId, payload: { stance } })]);
      if (!was) toast(`+${XP.stance} xp  took a position`);
    },
    [act, toast],
  );

  const submit = useCallback(
    (raw: string, knownUrls: string[]): Submission => {
      const norm = normalizeUrl(raw);
      const id = Math.random().toString(36).slice(2, 9);
      const at = new Date().toISOString();
      let sub: Submission;
      if (!norm) sub = { id, url: raw, at, status: 'invalid', note: 'That does not look like an http(s) link.' };
      else if (knownUrls.map(normalizeUrl).includes(norm) || submissions.some((x) => normalizeUrl(x.url) === norm && x.status === 'queued'))
        sub = { id, url: norm, at, status: 'duplicate', note: 'Already in your registry. Nothing new queued.' };
      else sub = { id, url: norm, at, status: 'queued', note: `Queued for the next ingestion run (${nextRun()}).` };
      setSubmissions((list) => [sub, ...list]);
      act([newEvent('submit_local', { payload: { url: sub.url, status: sub.status } })]);
      if (sub.status === 'queued') toast('Queued for next run');
      return sub;
    },
    [submissions, act, toast],
  );

  const record = useCallback(
    (type: UserEvent['type'], fields: EventFields = {}) => {
      act([newEvent(type, fields)]);
    },
    [act],
  );

  // Clears this device: unsent events, cached state and submissions. Events already on the server
  // stay (the log is append-only; /api/export has them) and come back on the next pull.
  const reset = useCallback(() => {
    clearOutbox();
    remote.current = null;
    write(REMOTE_KEY, null);
    setSubmissions([]);
    show(fold());
  }, [fold, show]);

  const s = useMemo<AppState>(() => ({ ...view, submissions }), [view, submissions]);
  const v = useMemo(
    () => ({ s, toasts, markSlide, setPosition, toggleBookmark, call, commit, submit, record, reset, notify: (t: string) => toast(t, true), firstServerState, hasUserMoved }),
    [s, toasts, markSlide, setPosition, toggleBookmark, call, commit, submit, record, reset, toast, firstServerState, hasUserMoved],
  );
  return <C.Provider value={v}>{children}</C.Provider>;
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
