// Time-in-app measurement. Active time accrues only while the tab is visible and the reader has
// interacted within the last IDLE_MS. A `dwell` event is emitted every FLUSH_MS of active time, and
// when the tab is hidden, the reader goes idle, or tracking stops. A dwell's ts is the START of its
// span and payload.ms its length (shared/events.ts). There is no cap and no cue: this only measures.
import type { UserEvent } from '../../shared/events';
import { newEvent } from './sync';

export const IDLE_MS = 2 * 60_000;
export const FLUSH_MS = 30_000;
const TICK_MS = 1000;
const INTERACTIONS = ['pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll', 'mousemove'] as const;

export interface TimeDeps {
  now: () => number;
  doc: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;
  setInterval: (fn: () => void, ms: number) => unknown;
  clearInterval: (h: unknown) => void;
  make: (ts: string, ms: number) => UserEvent;
}

const real = (): TimeDeps => ({
  now: () => Date.now(),
  doc: document,
  setInterval: (fn, ms) => setInterval(fn, ms),
  clearInterval: (h) => clearInterval(h as ReturnType<typeof setInterval>),
  make: (ts, ms) => newEvent('dwell', { ts, payload: { ms } }),
});

export function startTimeTracking(emit: (e: UserEvent) => void, deps: Partial<TimeDeps> = {}): () => void {
  const d = { ...real(), ...deps };
  let last = d.now(); // last interaction; opening the app counts as one
  let start: number | null = null; // start of the current active span
  const visible = () => d.doc.visibilityState === 'visible';

  // Close or roll the current span up to `end`, emitting what accrued.
  const flush = (end: number, reopen: boolean) => {
    if (start === null) return;
    const ms = Math.round(end - start);
    if (ms > 0) emit(d.make(new Date(start).toISOString(), ms));
    start = reopen ? end : null;
  };
  const tick = () => {
    const t = d.now();
    if (!visible()) return flush(Math.min(t, last + IDLE_MS), false);
    if (t - last >= IDLE_MS) return flush(last + IDLE_MS, false);
    if (start === null) start = t;
    else if (t - start >= FLUSH_MS) flush(t, true);
  };
  const touch = () => {
    const t = d.now();
    if (start !== null && t - last >= IDLE_MS) flush(last + IDLE_MS, false); // idle ended the span first
    last = t;
    if (start === null && visible()) start = t;
  };
  const onVis = () => {
    const t = d.now();
    if (!visible()) flush(Math.min(t, last + IDLE_MS), false);
    else {
      last = t; // returning to the tab is an interaction
      start = t;
    }
  };

  if (visible()) start = last;
  const h = d.setInterval(tick, TICK_MS);
  INTERACTIONS.forEach((e) => d.doc.addEventListener(e, touch, { capture: true, passive: true }));
  d.doc.addEventListener('visibilitychange', onVis);
  return () => {
    d.clearInterval(h);
    INTERACTIONS.forEach((e) => d.doc.removeEventListener(e, touch, { capture: true }));
    d.doc.removeEventListener('visibilitychange', onVis);
    flush(Math.min(d.now(), last + IDLE_MS), false);
  };
}
