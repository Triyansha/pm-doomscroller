// Client sync: every action is a UserEvent. enqueue() keeps it in an IndexedDB outbox
// (pmds-sync/outbox) and flush() posts the outbox to /api/events, at most 200 per request; the
// server answers with the state folded from every device's events. The UI never waits on any of
// this: the store folds the outbox onto the last server state locally (materialize with a base).
// When /api is unreachable (offline, or vite dev with no api/) events simply stay and retry.
import type { UserEvent, UserState } from '../../shared/events';
import type { AppState } from './store';

export const MAX_BATCH = 200;
export const FLUSH_DEBOUNCE_MS = 5000;

// ---- outbox storage -----------------------------------------------------------------------------

/** Where unsent events wait. IndexedDB in the browser; in memory for tests and as a fallback. */
export interface OutboxStore {
  all(): Promise<UserEvent[]>;
  put(events: UserEvent[]): Promise<void>;
  remove(ids: string[]): Promise<void>;
}

export function memoryOutbox(): OutboxStore {
  const m = new Map<string, UserEvent>();
  return {
    all: async () => [...m.values()],
    put: async (es) => es.forEach((e) => m.set(e.id, e)),
    remove: async (ids) => ids.forEach((id) => m.delete(id)),
  };
}

const done = (r: IDBRequest | IDBTransaction) =>
  new Promise<void>((res, rej) => {
    if (r instanceof IDBTransaction) {
      r.oncomplete = () => res();
      r.onerror = r.onabort = () => rej(r.error);
    } else {
      r.onsuccess = () => res();
      r.onerror = () => rej(r.error);
    }
  });

/** IndexedDB database `pmds-sync`, object store `outbox` keyed by event id. */
export function idbOutbox(): OutboxStore {
  let dbp: Promise<IDBDatabase> | null = null;
  const open = () =>
    (dbp ??= new Promise<IDBDatabase>((res, rej) => {
      const req = indexedDB.open('pmds-sync', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('outbox', { keyPath: 'id' });
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    }));
  return {
    async all() {
      const db = await open();
      const req = db.transaction('outbox').objectStore('outbox').getAll();
      await done(req);
      // getAll() is in key (random uuid) order; materialize sorts by ts anyway, keep it stable here
      return (req.result as UserEvent[]).sort((a, b) => a.ts.localeCompare(b.ts) || a.id.localeCompare(b.id));
    },
    async put(es) {
      const tx = (await open()).transaction('outbox', 'readwrite');
      es.forEach((e) => tx.objectStore('outbox').put(e));
      await done(tx);
    },
    async remove(ids) {
      const tx = (await open()).transaction('outbox', 'readwrite');
      ids.forEach((id) => tx.objectStore('outbox').delete(id));
      await done(tx);
    },
  };
}

// ---- sync engine --------------------------------------------------------------------------------

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export interface SyncOpts {
  outbox: OutboxStore;
  fetch: Fetch;
  /** A fresh server state: after a successful flush, or a pull no flush has overtaken. */
  onState: (st: UserState) => void;
  debounceMs?: number;
  /** Called after every flush finishes, sent or not (the submit sheet refreshes its log). */
  onFlush?: () => void;
}

async function jsonOf<T>(r: Response): Promise<T> {
  if (!r.ok || !r.headers.get('content-type')?.includes('application/json')) throw new Error(`sync: HTTP ${r.status}`);
  return (await r.json()) as T;
}

/** A link pasted while offline (SubmitSheet): `submit_local` with status 'offline' and the raw url. */
export const isOfflineSubmit = (e: UserEvent): boolean =>
  e.type === 'submit_local' && e.payload?.status === 'offline' && typeof e.payload.url === 'string';

/**
 * Replays an offline submission to POST /api/submit. True when the server has dealt with it: any
 * 2xx (queued, duplicate, invalid and rejected are all answers) or a 400 that retrying cannot
 * fix. Idempotent: the server dedupes on the normalised URL, so a replay after a lost response
 * comes back `duplicate` rather than queuing twice.
 */
export async function replaySubmit(f: Fetch, e: UserEvent): Promise<boolean> {
  try {
    const r = await f('/api/submit', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: e.payload!.url }),
    });
    return r.ok || r.status === 400;
  } catch {
    return false;
  }
}

export function createSync({ outbox, fetch, onState, onFlush, debounceMs = FLUSH_DEBOUNCE_MS }: SyncOpts) {
  // In-memory mirror of the outbox, in enqueue order, so the store can fold it synchronously.
  let mirror: UserEvent[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let epoch = 0; // bumps on every successful flush; a pull that started earlier is stale
  let running: Promise<void> | null = null;

  // events a previous page load left unsent
  const ready: Promise<void> = outbox
    .all()
    .then((stored) => {
      const have = new Set(mirror.map((e) => e.id));
      mirror = [...stored.filter((e) => !have.has(e.id)), ...mirror];
    })
    .catch(() => {});

  function enqueue(e: UserEvent): void {
    void enqueueAll([e]).catch(() => {});
  }

  /**
   * Queues events now (pending() sees them at once; ids already pending are skipped) and resolves
   * when the outbox has stored them, rejecting if that write fails.
   */
  function enqueueAll(events: UserEvent[]): Promise<void> {
    const have = new Set(mirror.map((e) => e.id));
    mirror.push(...events.filter((e) => !have.has(e.id)));
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), debounceMs);
    return outbox.put(events);
  }

  async function flushOnce(keepalive: boolean): Promise<void> {
    await ready;
    clearTimeout(timer);
    // send what is pending now; events enqueued meanwhile wait for their own debounce
    const todo = new Set(mirror.map((e) => e.id));
    for (;;) {
      const batch = mirror.filter((e) => todo.has(e.id)).slice(0, MAX_BATCH);
      if (!batch.length) return;
      const body = JSON.stringify({ events: batch });
      let state: UserState | null = null;
      try {
        const r = await fetch('/api/events', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body,
          // a page being hidden may be unloaded; keepalive lets the request outlive it (64 KB cap)
          keepalive: keepalive && body.length < 60_000,
        });
        // 400 means the body itself was malformed: retrying cannot help, so drop it rather than stall
        if (r.status === 400) console.warn('sync: dropped a rejected batch', await r.text().catch(() => ''));
        else {
          const res = await jsonOf<{ state: UserState; rejected?: { id: string | null; reason: string }[] }>(r);
          state = res.state;
          // the server stored the rest; invalid events would fail again, so they go too
          if (res.rejected?.length) console.warn('sync: server rejected events', res.rejected.map((x) => `${x.id}: ${x.reason}`));
        }
      } catch {
        return; // keep everything; the next trigger retries
      }
      // offline link submissions: post them now; one the server has not accepted stays queued
      const sent = new Set(batch.map((e) => e.id));
      // in order: after the first failure the rest wait too, so links reach the server as pasted
      let blocked = false;
      for (const e of batch) {
        if (!isOfflineSubmit(e)) continue;
        if (!blocked && (await replaySubmit(fetch, e))) continue;
        blocked = true;
        sent.delete(e.id);
        todo.delete(e.id);
      }
      mirror = mirror.filter((e) => !sent.has(e.id));
      await outbox.remove([...sent]).catch(() => {});
      if (state) {
        epoch++;
        onState(state);
      }
    }
  }

  /** Posts the outbox. One flush at a time; a call during a flush runs again after it. */
  function flush(opts: { keepalive?: boolean } = {}): Promise<void> {
    const prev = running ?? Promise.resolve();
    const next = prev.then(() => flushOnce(!!opts.keepalive)).finally(() => onFlush?.());
    running = next;
    void next.finally(() => {
      if (running === next) running = null;
    });
    return next;
  }

  /** GET /api/state. Rejects when the server is unreachable. */
  async function pull(): Promise<UserState> {
    const at = epoch;
    const st = await jsonOf<UserState>(await fetch('/api/state', { credentials: 'same-origin' }));
    if (at === epoch) onState(st);
    return st;
  }

  /** Drops every unsent event (the store's reset). */
  function clear(): void {
    const ids = mirror.map((e) => e.id);
    mirror = [];
    clearTimeout(timer);
    outbox.remove(ids).catch(() => {});
  }

  return { enqueue, enqueueAll, flush, pull, clear, ready, pending: () => mirror.slice() };
}

export type Sync = ReturnType<typeof createSync>;

// ---- the app's instance -------------------------------------------------------------------------

const listeners = new Set<(st: UserState) => void>();
const flushListeners = new Set<() => void>();
let app: Sync | null = null;

function getSync(): Sync {
  return (app ??= createSync({
    outbox: typeof indexedDB === 'undefined' ? memoryOutbox() : idbOutbox(),
    fetch: (url, init) => fetch(url, init),
    onState: (st) => listeners.forEach((l) => l(st)),
    onFlush: () => flushListeners.forEach((l) => l()),
  }));
}

export const enqueue = (e: UserEvent): void => getSync().enqueue(e);
export const flush = (): Promise<void> => getSync().flush();
export const pull = (): Promise<UserState> => getSync().pull();
export const pending = (): UserEvent[] => getSync().pending();
export const clearOutbox = (): void => getSync().clear();
export const outboxReady = (): Promise<void> => getSync().ready;
export function onServerState(l: (st: UserState) => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Runs `l` after every flush (success or not). Returns cleanup. */
export function onFlushed(l: () => void): () => void {
  flushListeners.add(l);
  return () => flushListeners.delete(l);
}

/** Wires the triggers: flush and pull on open, flush when hidden, pull on focus. Returns cleanup. */
export function startSync(): () => void {
  const s = getSync();
  const open = () => void s.flush().then(() => s.pull()).catch(() => {});
  const onVis = () => {
    if (document.visibilityState === 'hidden') void s.flush({ keepalive: true });
    else open();
  };
  const onFocus = () => void s.pull().catch(() => {});
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('focus', onFocus);
  open();
  return () => {
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('focus', onFocus);
  };
}

// ---- device id, event ids -----------------------------------------------------------------------

const uuid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : stableId(`${Date.now()}|${Math.random()}|${Math.random()}`);

export function deviceId(): string {
  try {
    let id = localStorage.getItem('pmds:device');
    if (!id) localStorage.setItem('pmds:device', (id = uuid()));
    return id;
  } catch {
    return 'unknown-device';
  }
}

export function newEvent(type: UserEvent['type'], fields: Partial<Omit<UserEvent, 'type'>> = {}): UserEvent {
  return { id: uuid(), deviceId: deviceId(), ts: new Date().toISOString(), type, ...fields };
}

/** Deterministic UUID-shaped id from a string (4 × FNV-1a 32 with different seeds). */
export function stableId(s: string): string {
  let hex = '';
  for (const seed of [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b]) {
    let h = seed >>> 0;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
    hex += h.toString(16).padStart(8, '0');
  }
  const v = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-${v}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

// ---- one-time migration of the localStorage prototype state ---------------------------------------

export const LEGACY_KEY = 'pmds:v1';
export const MIGRATED_KEY = 'pmds:migrated';

type Legacy = Pick<AppState, 'seenStories' | 'doneSlides' | 'finished' | 'bookmarks' | 'position' | 'slidePos' | 'calls' | 'stances'>;

/**
 * Synthetic events that rebuild a pmds:v1 blob under materialize(). Ids are derived from the
 * device and the fact they record, so converting the same blob twice yields the same events (a
 * retried migration is deduplicated by the server). XP, levels, streaks and badges are not copied:
 * they are recomputed from the events under the shared rules.
 */
export function localToEvents(state: Legacy, device: string): UserEvent[] {
  const out: UserEvent[] = [];
  const ms = (iso: string | undefined) => (iso && !Number.isNaN(Date.parse(iso)) ? Date.parse(iso) : NaN);
  const add = (key: string, t: number, e: Omit<UserEvent, 'id' | 'deviceId' | 'ts'>) =>
    out.push({ id: stableId(`${device}|${key}`), deviceId: device, ts: new Date(t).toISOString(), ...e });
  const known = [...Object.values(state.seenStories ?? {}), ...Object.values(state.finished ?? {})].map(ms).filter((t) => !Number.isNaN(t));
  // facts without a timestamp of their own land just after the newest one the blob has
  let tick = known.length ? Math.max(...known) : Date.now();
  const next = () => ++tick;

  for (const [sid, seen] of Object.entries(state.seenStories ?? {}))
    if (!Number.isNaN(ms(seen))) add(`seen|${sid}`, ms(seen), { type: 'seen', storyId: sid });

  for (const [sid, slides] of Object.entries(state.doneSlides ?? {})) {
    const fin = ms(state.finished?.[sid]);
    const start = ms(state.seenStories?.[sid]);
    slides.forEach((slideId, i) => {
      // a finished story's last slide carries the finish time, so the streak day is kept
      const t = !Number.isNaN(fin) ? fin - (slides.length - 1 - i) : !Number.isNaN(start) ? start + i : next();
      const last = i === slides.length - 1;
      const idx = state.slidePos?.[sid];
      add(`slide|${sid}|${slideId}`, t, {
        type: 'slide_done',
        storyId: sid,
        slideId,
        ...(last && typeof idx === 'number' ? { payload: { idx } } : {}),
      });
    });
  }

  // newest first in the blob; replay oldest first so the fold rebuilds the same order
  for (const key of [...(state.bookmarks ?? [])].reverse()) {
    const [sid, slideId] = key.split('#');
    add(`bookmark|${key}`, next(), { type: 'bookmark', storyId: sid, ...(slideId ? { slideId } : {}), payload: { on: true } });
  }
  for (const [key, c] of Object.entries(state.calls ?? {})) {
    const [sid, slideId] = key.split('#');
    add(`call|${key}`, next(), { type: 'call', storyId: sid, slideId, payload: { pick: c.pick, correct: c.correct } });
  }
  for (const [sid, stance] of Object.entries(state.stances ?? {}))
    add(`stance|${sid}`, next(), { type: 'stance', storyId: sid, payload: { stance } });
  if (state.position)
    add('position', next(), { type: 'position', storyId: state.position.story, payload: { slide: state.position.slide } });
  return out;
}

type KV = { getItem(k: string): string | null; setItem(k: string, v: string): void };

/**
 * Once per browser: turns the pmds:v1 blob into events on the outbox. The events are pending at
 * once (the store calls this before its first render; count is how many were queued), but
 * pmds:migrated=1 is set only after the outbox has stored them durably. If that write fails the
 * flag stays unset and the next open converts again; the ids are deterministic, so nothing doubles.
 */
export function migrateLocalNow(
  deps: { storage?: KV; sync?: Pick<Sync, 'enqueueAll'>; device?: string } = {},
): { count: number; durable: Promise<boolean> } {
  const none = { count: 0, durable: Promise.resolve(false) };
  try {
    const storage = deps.storage ?? localStorage;
    if (storage.getItem(MIGRATED_KEY) === '1') return none;
    const raw = storage.getItem(LEGACY_KEY);
    const events = raw ? localToEvents(JSON.parse(raw) as Legacy, deps.device ?? deviceId()) : [];
    const write = events.length ? (deps.sync ?? getSync()).enqueueAll(events) : Promise.resolve();
    const durable = write.then(
      () => {
        storage.setItem(MIGRATED_KEY, '1');
        return true;
      },
      () => false,
    );
    return { count: events.length, durable };
  } catch {
    return none; // unreadable blob or no storage: try again next open
  }
}

export async function migrateLocal(): Promise<number> {
  const { count, durable } = migrateLocalNow();
  await durable;
  return count;
}
