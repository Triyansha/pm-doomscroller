import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchFeed, laneOf, MAX_DELTA } from '../../prototype/src/api';
import { memoryFeedCache } from '../../prototype/src/feed-cache';
import type { Story } from '../../prototype/src/types';
import { STORIES } from '../../prototype/src/data/stories/index.eager';

const st = (id: string, extra: Partial<Story> = {}): Story => ({ ...STORIES[0], id, ...extra });
const base = { nextRun: '2030-01-01T00:00:00Z', viewer: { role: 'owner' } };
const res = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });

/** A fake /api/feed over `all` (newest first) with versions `ver`; records every URL asked for. */
function server(all: Story[], ver: Record<string, string>, lane: Record<string, string> = {}) {
  const calls: string[] = [];
  const index = () => all.map((s) => ({ id: s.id, lane: lane[s.id] ?? 'blog', v: ver[s.id] }));
  const fetchStub = vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input), 'https://app.test');
    calls.push(url.pathname + url.search);
    if (url.searchParams.get('index') === '1') return res({ ...base, stories: [], lanes: {}, index: index() });
    const ids = url.searchParams.get('ids');
    if (ids !== null) {
      const want = new Set(ids.split(','));
      return res({ ...base, stories: all.filter((s) => want.has(s.id)), lanes: {} });
    }
    return res({ ...base, stories: all, lanes: Object.fromEntries(index().map((e) => [e.id, e.lane])), index: index() });
  });
  vi.stubGlobal('fetch', fetchStub);
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('fetchFeed with the device cache', () => {
  it('the first load fetches everything and saves it with versions and lanes', async () => {
    const cache = memoryFeedCache();
    const calls = server([st('a'), st('b')], { a: '1', b: '1' }, { a: 'research' });
    const r = await fetchFeed(1000, cache);
    expect(r.kind).toBe('ok');
    expect(calls).toEqual(['/api/feed']);
    expect(cache.current!.stories.map((s) => s.id)).toEqual(['a', 'b']);
    expect(cache.current!.v).toEqual({ a: '1', b: '1' });
    expect(cache.current!.lanes.a).toBe('research');
  });

  it('a later load asks only for the index when nothing changed', async () => {
    const cache = memoryFeedCache({ stories: [st('a'), st('b')], lanes: {}, v: { a: '1', b: '1' } });
    const calls = server([st('a'), st('b')], { a: '1', b: '1' });
    const r = await fetchFeed(1000, cache);
    expect(calls).toEqual(['/api/feed?index=1']);
    expect(r.kind === 'ok' && r.stories.map((s) => s.id)).toEqual(['a', 'b']);
  });

  it('fetches only new and changed stories, drops retired ones, and keeps the server order', async () => {
    const cache = memoryFeedCache({ stories: [st('a', { simulated: 'old' }), st('b'), st('gone')], lanes: {}, v: { a: '1', b: '1', gone: '1' } });
    const calls = server([st('new', {}), st('a', { simulated: 'new' }), st('b')], { new: '1', a: '2', b: '1' }, { new: 'research' });
    const r = await fetchFeed(1000, cache);
    expect(calls).toEqual(['/api/feed?index=1', '/api/feed?ids=new,a']);
    if (r.kind !== 'ok') throw new Error(r.kind);
    expect(r.stories.map((s) => s.id)).toEqual(['new', 'a', 'b']);
    expect(r.stories[1].simulated).toBe('new');
    expect(cache.current!.v).toEqual({ new: '1', a: '2', b: '1' });
    expect(laneOf('new', () => 'blog')).toBe('research');
  });

  it('too many changes fall back to one full fetch', async () => {
    const cache = memoryFeedCache({ stories: [st('a')], lanes: {}, v: { a: '1' } });
    const all = Array.from({ length: MAX_DELTA + 1 }, (_, i) => st(`s${i}`));
    const calls = server(all, Object.fromEntries(all.map((s) => [s.id, '1'])));
    await fetchFeed(1000, cache);
    expect(calls).toEqual(['/api/feed?index=1', '/api/feed']);
  });

  it('offline: returns the cached stories so the app can show them', async () => {
    const cache = memoryFeedCache({ stories: [st('a')], lanes: { a: 'company' }, v: { a: '1' } });
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('network'); }));
    const r = await fetchFeed(1000, cache);
    expect(r).toEqual({ kind: 'failed', cached: [st('a')] });
    expect(laneOf('a', () => 'blog')).toBe('company');
  });

  it('a 401 never shows the cached stories', async () => {
    const cache = memoryFeedCache({ stories: [st('a')], lanes: {}, v: { a: '1' } });
    vi.stubGlobal('fetch', vi.fn(async () => res({ error: 'locked' }, 401)));
    expect(await fetchFeed(1000, cache)).toEqual({ kind: 'locked', message: 'locked' });
  });

  it('a broken cache store means a plain full fetch', async () => {
    const calls = server([st('a')], { a: '1' });
    const broken = { load: async () => { throw new Error('quota'); }, save: async () => { throw new Error('quota'); } };
    const r = await fetchFeed(1000, broken);
    expect(r.kind).toBe('ok');
    expect(calls).toEqual(['/api/feed']);
  });
});
