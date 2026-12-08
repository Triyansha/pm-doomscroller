// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { auditRequest, fetchAuditStory, withoutAuditToken } from '../../prototype/src/audit';
import { StoreProvider, useStore } from '../../prototype/src/store';
import { pending } from '../../prototype/src/sync';
import { STORIES } from '../../prototype/src/data/stories/index.eager';

const jsonRes = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('auditRequest', () => {
  it('reads ?audit=<id>&token=<t>', () => {
    expect(auditRequest('?audit=acme-checkout&token=s3cr%2Bt')).toEqual({ id: 'acme-checkout', token: 's3cr+t' });
  });
  it('is null without both parts', () => {
    expect(auditRequest('')).toBeNull();
    expect(auditRequest('?audit=x')).toBeNull();
    expect(auditRequest('?token=t')).toBeNull();
    expect(auditRequest('?key=abc')).toBeNull();
  });
});

describe('withoutAuditToken', () => {
  it('drops the token from the address, keeps everything else', () => {
    expect(withoutAuditToken('https://a.test/?audit=x&token=t#h')).toBe('https://a.test/?audit=x#h');
  });
});

describe('fetchAuditStory', () => {
  it('sends the token as a Bearer header to /api/audit/pending and picks the story', async () => {
    const f = vi.fn(async () => jsonRes({ stories: [STORIES[1], STORIES[0]] }));
    const s = await fetchAuditStory({ id: STORIES[0]!.id, token: 'tok' }, f as unknown as typeof fetch);
    expect(s?.id).toBe(STORIES[0]!.id);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`/api/audit/pending?id=${encodeURIComponent(STORIES[0]!.id)}`);
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer tok');
    expect(init.credentials).toBe('omit');
  });
  it('is null on 401, a network error or a missing story', async () => {
    expect(await fetchAuditStory({ id: 'x', token: 't' }, (async () => jsonRes({ error: 'unauthorized' }, 401)) as typeof fetch)).toBeNull();
    expect(await fetchAuditStory({ id: 'x', token: 't' }, (async () => { throw new Error('down'); }) as typeof fetch)).toBeNull();
    expect(await fetchAuditStory({ id: 'x', token: 't' }, (async () => jsonRes({ stories: [STORIES[0]] })) as typeof fetch)).toBeNull();
  });
});

describe('StoreProvider readOnly (audit mode)', () => {
  afterEach(() => vi.restoreAllMocks());
  it('records nothing: no outbox events, no sync', async () => {
    const fetchSpy = vi.fn(async () => jsonRes({}));
    vi.stubGlobal('fetch', fetchSpy);
    let store: ReturnType<typeof useStore> | null = null;
    const Probe = () => {
      store = useStore();
      return null;
    };
    const story = STORIES[0]!;
    const before = pending().length;
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const root = createRoot(document.createElement('div'));
    act(() =>
      root.render(
        <StoreProvider stories={[story]} readOnly>
          <Probe />
        </StoreProvider>,
      ),
    );
    act(() => {
      store!.markSlide(story, story.slides[0]!.id, 0);
      store!.record('seen', { storyId: story.id });
    });
    expect(pending().length).toBe(before);
    expect(store!.s.xp).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
    act(() => root.unmount());
    vi.unstubAllGlobals();
  });
});
