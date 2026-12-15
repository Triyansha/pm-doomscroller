// The device's copy of the feed (owner, 2026-12-15): the full feed is ~10 MB, so after the first
// load the app asks only for an index (/api/feed?index=1) and the stories it lacks or holds an old
// copy of (api.ts fetchFeed). IndexedDB, because localStorage caps out near 5 MB. Every call is
// wrapped: a private window, blocked storage or a broken entry just means "no cache" (full fetch).
import type { Story } from './types';
import type { Lane } from './api';

export interface CachedFeed {
  stories: Story[];
  lanes: Record<string, Lane>;
  /** story id -> the server's version hash (FeedIndexEntry.v) of the copy held here */
  v: Record<string, string>;
}

export interface FeedCacheStore {
  load(): Promise<CachedFeed | null>;
  save(c: CachedFeed): Promise<void>;
}

/** Bump when CachedFeed's shape changes: an older entry is ignored. */
const VERSION = 1;
const DB = 'pmds';
const STORE = 'kv';
const KEY = 'feed';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('indexedDB blocked'));
  });
}

function isCachedFeed(x: unknown): x is CachedFeed {
  if (!x || typeof x !== 'object') return false;
  const c = x as Partial<CachedFeed>;
  return Array.isArray(c.stories) && !!c.lanes && typeof c.lanes === 'object' && !!c.v && typeof c.v === 'object';
}

export const idbFeedCache: FeedCacheStore = {
  async load() {
    try {
      if (typeof indexedDB === 'undefined') return null;
      const db = await open();
      try {
        const got = await new Promise<unknown>((resolve, reject) => {
          const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(KEY);
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        const entry = got as { version?: number; feed?: unknown } | undefined;
        return entry?.version === VERSION && isCachedFeed(entry.feed) ? entry.feed : null;
      } finally {
        db.close();
      }
    } catch {
      return null;
    }
  },
  async save(feed) {
    try {
      if (typeof indexedDB === 'undefined') return;
      const db = await open();
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE, 'readwrite');
          tx.objectStore(STORE).put({ version: VERSION, feed }, KEY);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
        });
      } finally {
        db.close();
      }
    } catch {
      /* quota or private mode: the next open fetches everything again */
    }
  },
};

/** An in-memory store (tests; and a no-op stand-in where IndexedDB is missing). */
export function memoryFeedCache(initial: CachedFeed | null = null): FeedCacheStore & { current: CachedFeed | null } {
  const m = {
    current: initial,
    async load() {
      return m.current;
    },
    async save(c: CachedFeed) {
      m.current = c;
    },
  };
  return m;
}
