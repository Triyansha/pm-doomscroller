import { describe, expect, it } from 'vitest';
import { gateDecision, hasUnlockMarker } from '../../prototype/src/gate';

describe('gateDecision', () => {
  it('shows the app with server stories when the feed answers', () => {
    for (const markerPresent of [true, false]) for (const dev of [true, false])
      expect(gateDecision({ feed: 'ok', markerPresent, dev })).toBe('app');
  });

  it('a 401 always shows the private card, even with the marker or in dev', () => {
    for (const markerPresent of [true, false]) for (const dev of [true, false])
      expect(gateDecision({ feed: 'locked', markerPresent, dev })).toBe('private');
  });

  it('a failed feed (timeout, 5xx, empty, non-JSON) shows the private card to a browser that never unlocked', () => {
    expect(gateDecision({ feed: 'failed', markerPresent: false, dev: false })).toBe('private');
  });

  it('a failed feed falls back to bundled stories for an unlocked browser or in dev', () => {
    expect(gateDecision({ feed: 'failed', markerPresent: true, dev: false })).toBe('offline');
    expect(gateDecision({ feed: 'failed', markerPresent: false, dev: true })).toBe('offline');
  });
});

describe('hasUnlockMarker', () => {
  it('finds pmds_unlocked=1 among other cookies', () => {
    expect(hasUnlockMarker('a=1; pmds_unlocked=1; b=2')).toBe(true);
    expect(hasUnlockMarker('pmds_unlocked=1')).toBe(true);
  });
  it('ignores a missing, other-valued or look-alike cookie', () => {
    expect(hasUnlockMarker('')).toBe(false);
    expect(hasUnlockMarker('pmds_unlocked=0')).toBe(false);
    expect(hasUnlockMarker('xpmds_unlocked=1')).toBe(false);
    expect(hasUnlockMarker('pmds_unlocked=10')).toBe(false);
  });
});

describe('fetchFeed timeout', () => {
  it('the first feed load allows 20 s (headers and body); timeline keeps 5 s', async () => {
    const { vi } = await import('vitest');
    const { fetchFeed, fetchTimeline } = await import('../../prototype/src/api');
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const fetchStub = vi.fn(async () => new Response('{}', { status: 500 }));
    vi.stubGlobal('fetch', fetchStub);
    try {
      await fetchFeed();
      expect(timeout).toHaveBeenLastCalledWith(20_000);
      await fetchTimeline('exa');
      expect(timeout).toHaveBeenLastCalledWith(5_000);
    } finally {
      vi.unstubAllGlobals();
      timeout.mockRestore();
    }
  });
});
