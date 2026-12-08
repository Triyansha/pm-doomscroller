import { describe, expect, it } from 'vitest';
import { LEGACY_KEY, MIGRATED_KEY, createSync, memoryOutbox, migrateLocalNow, type OutboxStore } from '../../prototype/src/sync';

function memStorage(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}
const blob = JSON.stringify({
  seenStories: { S: '2026-12-01T10:00:00.000Z' },
  doneSlides: { S: ['s1'] },
  finished: {},
  bookmarks: ['S'],
  position: { story: 'S', slide: 0 },
  slidePos: { S: 0 },
  calls: {},
  stances: {},
});
const noFetch = async () => new Response('', { status: 503 });

describe('migrateLocalNow', () => {
  it('queues the events at once and sets pmds:migrated only after the outbox write resolves', async () => {
    const storage = memStorage({ [LEGACY_KEY]: blob });
    const outbox = memoryOutbox();
    const sync = createSync({ outbox, fetch: noFetch, onState: () => {}, debounceMs: 60_000 });
    const { count, durable } = migrateLocalNow({ storage, sync, device: 'dev-1' });
    expect(count).toBe(4);
    expect(sync.pending()).toHaveLength(4);
    expect(await durable).toBe(true);
    expect(storage.getItem(MIGRATED_KEY)).toBe('1');
    expect(await outbox.all()).toHaveLength(4);
    // a second run is a no-op
    expect(migrateLocalNow({ storage, sync, device: 'dev-1' }).count).toBe(0);
  });

  it('leaves the flag unset when the outbox write rejects, and a re-run does not duplicate events', async () => {
    const storage = memStorage({ [LEGACY_KEY]: blob });
    const failing: OutboxStore = { ...memoryOutbox(), put: async () => Promise.reject(new Error('quota')) };
    const sync = createSync({ outbox: failing, fetch: noFetch, onState: () => {}, debounceMs: 60_000 });
    const first = migrateLocalNow({ storage, sync, device: 'dev-1' });
    expect(await first.durable).toBe(false);
    expect(storage.getItem(MIGRATED_KEY)).toBeNull();
    // deterministic ids: running again (next open) queues the same events, not copies
    migrateLocalNow({ storage, sync, device: 'dev-1' });
    expect(sync.pending()).toHaveLength(4);
  });
});
