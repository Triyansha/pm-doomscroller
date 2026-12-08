import { describe, expect, it, vi } from 'vitest';
import { createSync, memoryOutbox } from '../../prototype/src/sync';
import { blankUserState, type UserEvent } from '../../shared/events';

let n = 0;
const offlineSubmit = (url: string): UserEvent => ({
  id: `00000000-0000-4000-9000-${String(++n).padStart(12, '0')}`,
  deviceId: 'A',
  ts: new Date(Date.UTC(2026, 11, 7, 18, 0, n)).toISOString(),
  type: 'submit_local',
  payload: { url, status: 'offline' },
});
const jsonRes = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('offline submissions', () => {
  it('replays submit_local events to /api/submit on flush, and only once they are accepted', async () => {
    const calls: string[] = [];
    let submitUp = false;
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(url);
      if (url === '/api/events') return jsonRes({ state: blankUserState() });
      if (!submitUp) throw new Error('offline');
      return jsonRes({ status: 'queued', reason: '', id: 'x' });
    });
    const sync = createSync({ outbox: memoryOutbox(), fetch, onState: () => {}, debounceMs: 10_000 });
    const e = offlineSubmit('https://blog.example.com/a');
    sync.enqueue(e);
    await sync.flush();
    expect(sync.pending()).toEqual([e]); // the replay failed, so the event stays queued on the device
    submitUp = true;
    await sync.flush();
    expect(sync.pending()).toEqual([]);
    expect(calls.filter((c) => c === '/api/submit')).toHaveLength(2);
  });

  it('a duplicate answer counts as done (idempotent), a 5xx does not', async () => {
    let status = 200;
    const fetch = vi.fn(async (url: string) =>
      url === '/api/events' ? jsonRes({ state: blankUserState() }) : jsonRes(status === 200 ? { status: 'duplicate', reason: 'Already in your registry', id: 'y' } : { error: 'x' }, status),
    );
    const sync = createSync({ outbox: memoryOutbox(), fetch, onState: () => {}, debounceMs: 10_000 });
    sync.enqueue(offlineSubmit('https://blog.example.com/b'));
    status = 502;
    await sync.flush();
    expect(sync.pending()).toHaveLength(1);
    status = 200;
    await sync.flush();
    expect(sync.pending()).toHaveLength(0);
  });
});
