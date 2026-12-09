// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startTimeTracking } from '../../prototype/src/time';
import type { UserEvent } from '../../shared/events';

let vis: 'visible' | 'hidden';
const setVis = (v: typeof vis) => {
  vis = v;
  document.dispatchEvent(new Event('visibilitychange'));
};
let out: UserEvent[];
let stop: () => void;
const mk = (ts: string, ms: number): UserEvent => ({ id: `d${out.length}`, deviceId: 'A', ts, type: 'dwell', payload: { ms } });
const total = () => out.reduce((a, e) => a + (e.payload!.ms as number), 0);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-07T18:00:00Z'));
  vis = 'visible';
  out = [];
  const doc = Object.create(document, { visibilityState: { get: () => vis } }) as Document;
  Object.defineProperty(doc, 'addEventListener', { value: document.addEventListener.bind(document) });
  Object.defineProperty(doc, 'removeEventListener', { value: document.removeEventListener.bind(document) });
  stop = startTimeTracking((e) => out.push(e), { doc, make: mk });
});
afterEach(() => {
  stop();
  vi.useRealTimers();
});
const touch = () => document.dispatchEvent(new Event('pointerdown'));

describe('startTimeTracking', () => {
  it('emits a dwell every 30 s of active time, ts at the span start', () => {
    vi.advanceTimersByTime(30_000);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ type: 'dwell', ts: '2026-12-07T18:00:00.000Z', payload: { ms: 30_000 } });
    vi.advanceTimersByTime(30_000);
    expect(out[1]!.ts).toBe('2026-12-07T18:00:30.000Z');
  });

  it('hidden tab accrues no time', () => {
    vi.advanceTimersByTime(10_000);
    setVis('hidden');
    expect(total()).toBe(10_000); // flushed on hide
    vi.advanceTimersByTime(5 * 60_000);
    expect(total()).toBe(10_000);
    setVis('visible');
    vi.advanceTimersByTime(30_000);
    expect(total()).toBe(40_000);
  });

  it('2 idle minutes stop the clock until the next interaction', () => {
    vi.advanceTimersByTime(10 * 60_000);
    expect(total()).toBe(120_000);
    touch();
    vi.advanceTimersByTime(30_000);
    expect(total()).toBe(150_000);
  });

  it('interaction keeps the clock running past 2 minutes', () => {
    for (let i = 0; i < 10; i++) {
      vi.advanceTimersByTime(60_000);
      touch();
    }
    expect(total()).toBe(600_000);
  });

  it('stop flushes the open span and removes listeners', () => {
    vi.advanceTimersByTime(12_000);
    stop();
    expect(total()).toBe(12_000);
    vi.advanceTimersByTime(60_000);
    expect(total()).toBe(12_000);
  });
});
