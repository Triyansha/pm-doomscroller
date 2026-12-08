import { describe, expect, it, vi } from 'vitest';
import { createSync, memoryOutbox } from '../../prototype/src/sync';
import { blankUserState, type UserEvent, type UserState } from '../../shared/events';

let n = 0;
const ev = (type: UserEvent['type'] = 'seen'): UserEvent => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
  deviceId: 'A',
  ts: new Date(Date.UTC(2026, 11, 7, 18, 0, n)).toISOString(),
  type,
  storyId: 'S',
});
const okState = (xp: number): UserState => ({ ...blankUserState(), xp });
const jsonRes = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('client outbox', () => {
  it('enqueue is synchronous and visible in pending() before any network', () => {
    const fetch = vi.fn();
    const sync = createSync({ outbox: memoryOutbox(), fetch, onState: () => {}, debounceMs: 10_000 });
    const e = ev();
    sync.enqueue(e);
    expect(sync.pending()).toEqual([e]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('flush keeps events when the server is unreachable, then sends them once it answers', async () => {
    const outbox = memoryOutbox();
    const onState = vi.fn();
    const fetch = vi.fn<(...a: unknown[]) => Promise<Response>>().mockRejectedValueOnce(new Error('offline'));
    fetch.mockResolvedValueOnce(new Response('<html>', { status: 404, headers: { 'content-type': 'text/html' } }));
    fetch.mockResolvedValueOnce(jsonRes({ state: okState(7) }));
    const sync = createSync({ outbox, fetch, onState, debounceMs: 10_000 });
    const a = ev();
    const b = ev();
    sync.enqueue(a);
    sync.enqueue(b);
    await sync.flush(); // network error
    await sync.flush(); // vite dev: no /api
    expect(sync.pending()).toEqual([a, b]);
    expect(await outbox.all()).toEqual([a, b]);
    expect(onState).not.toHaveBeenCalled();
    await sync.flush();
    expect(sync.pending()).toEqual([]);
    expect(await outbox.all()).toEqual([]);
    expect(onState).toHaveBeenCalledWith(okState(7));
    const [url, init] = fetch.mock.calls[2] as [string, RequestInit];
    expect(url).toBe('/api/events');
    expect(JSON.parse(String(init.body))).toEqual({ events: [a, b] });
  });

  it('flush sends at most 200 events per request', async () => {
    const fetch = vi.fn(async () => jsonRes({ state: okState(1) }));
    const sync = createSync({ outbox: memoryOutbox(), fetch, onState: () => {}, debounceMs: 10_000 });
    for (let i = 0; i < 450; i++) sync.enqueue(ev());
    await sync.flush();
    const sizes = fetch.mock.calls.map((c) => JSON.parse(String((c as unknown as [string, RequestInit])[1].body)).events.length);
    expect(sizes).toEqual([200, 200, 50]);
    expect(sync.pending()).toEqual([]);
  });

  it('an event enqueued while a flush is in flight stays pending', async () => {
    let release!: (r: Response) => void;
    const fetch = vi.fn(() => new Promise<Response>((r) => (release = r)));
    const sync = createSync({ outbox: memoryOutbox(), fetch, onState: () => {}, debounceMs: 10_000 });
    const a = ev();
    sync.enqueue(a);
    const p = sync.flush();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    const b = ev();
    sync.enqueue(b);
    release(jsonRes({ state: okState(1) }));
    await p;
    expect(sync.pending()).toEqual([b]);
  });

  it('events stored by an earlier page load are picked up and flushed', async () => {
    const outbox = memoryOutbox();
    const old = ev();
    await outbox.put([old]);
    const fetch = vi.fn(async () => jsonRes({ state: okState(2) }));
    const sync = createSync({ outbox, fetch, onState: () => {}, debounceMs: 10_000 });
    await sync.ready;
    expect(sync.pending()).toEqual([old]);
    await sync.flush();
    expect(await outbox.all()).toEqual([]);
  });

  it('enqueue flushes after the debounce', async () => {
    vi.useFakeTimers();
    try {
      const fetch = vi.fn(async () => jsonRes({ state: okState(1) }));
      const sync = createSync({ outbox: memoryOutbox(), fetch, onState: () => {}, debounceMs: 5000 });
      sync.enqueue(ev());
      await vi.advanceTimersByTimeAsync(4000);
      sync.enqueue(ev());
      await vi.advanceTimersByTimeAsync(4000);
      expect(fetch).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1500);
      expect(fetch).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('pull returns the server state and drops a reply that a newer flush overtook', async () => {
    const onState = vi.fn();
    let releasePull!: (r: Response) => void;
    const fetch = vi.fn((url: string) =>
      url === '/api/state' ? new Promise<Response>((r) => (releasePull = r)) : Promise.resolve(jsonRes({ state: okState(9) })),
    );
    const sync = createSync({ outbox: memoryOutbox(), fetch, onState, debounceMs: 10_000 });
    const p = sync.pull();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    sync.enqueue(ev());
    await sync.flush();
    releasePull(jsonRes(okState(1)));
    expect((await p).xp).toBe(1);
    expect(onState.mock.calls.map((c) => (c[0] as UserState).xp)).toEqual([9]);
  });

  it('a batch the server rejects as invalid (400) is dropped so it cannot stall the outbox', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetch = vi.fn(async () => jsonRes({ error: 'invalid event' }, 400));
    const sync = createSync({ outbox: memoryOutbox(), fetch, onState: () => {}, debounceMs: 10_000 });
    sync.enqueue(ev());
    await sync.flush();
    expect(sync.pending()).toEqual([]);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('a flush whose reply lists rejected events removes the whole sent set and warns with the rejected ids', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const onState = vi.fn();
    const a = ev();
    const b = ev();
    const fetch = vi.fn(async () => jsonRes({ state: okState(3), rejected: [{ id: b.id, reason: 'bad' }] }));
    const outbox = memoryOutbox();
    const sync = createSync({ outbox, fetch, onState, debounceMs: 10_000 });
    sync.enqueue(a);
    sync.enqueue(b);
    await sync.flush();
    expect(sync.pending()).toEqual([]);
    expect(await outbox.all()).toEqual([]);
    expect(onState).toHaveBeenCalledWith(okState(3));
    expect(String(warn.mock.calls[0])).toContain(b.id);
    warn.mockRestore();
  });
});
