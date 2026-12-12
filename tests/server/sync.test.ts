import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHmac, randomUUID } from 'node:crypto';
import { makeEvents } from '../../server/routes/events';
import { makeState } from '../../server/routes/state';
import { makeExport } from '../../server/routes/export';
import { seed } from '../../server/db/seed';
import { userEvents, userState } from '../../server/db/schema';
import { STORIES } from '../../prototype/src/data/stories/index.eager';
import { materialize, type UserEvent, type UserState } from '../../shared/events';
import { localToEvents } from '../../prototype/src/sync';
import type { AppState } from '../../prototype/src/store';
import { makeTestDb } from '../helpers/db';
import { loadStories } from '../../server/state';
import type { Db } from '../../server/db/client';

const KEY = 'test-owner-key-0123456789';
const cookie = `pmds_owner=${createHmac('sha256', KEY).update('pmds-owner-v1').digest('hex')}`;
const NOW = new Date('2026-12-07T20:00:00Z');
const TZ = 'America/Los_Angeles';

let db: Db;
beforeEach(async () => {
  vi.stubEnv('OWNER_KEY', KEY);
  db = await makeTestDb();
  await seed(db);
});
afterEach(() => vi.unstubAllEnvs());

const deps = () => ({ getDb: () => db, now: () => NOW });
const post = (events: unknown[], withCookie = true) =>
  makeEvents(deps())(
    new Request('https://app.test/api/events', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(withCookie ? { cookie } : {}) },
      body: JSON.stringify({ events }),
    }),
  );
const getState = () => makeState(deps())(new Request('https://app.test/api/state', { headers: { cookie } }));

const story = STORIES[0];
const at = (min: number) => new Date(Date.parse('2026-12-07T18:00:00Z') + min * 60_000).toISOString();
const ev = (type: UserEvent['type'], ts: string, rest: Partial<UserEvent> = {}): UserEvent => ({
  id: randomUUID(),
  deviceId: 'A',
  ts,
  type,
  ...rest,
});

describe('POST /api/events', () => {
  it('rejects a request without the owner cookie with 401', async () => {
    const res = await post([ev('seen', at(0), { storyId: story.id })], false);
    expect(res.status).toBe(401);
  });

  it('posting the same batch twice changes nothing', async () => {
    const batch = [
      ev('bookmark', at(1), { storyId: story.id, payload: { on: true } }),
      ev('slide_done', at(2), { storyId: story.id, slideId: story.slides[0].id, payload: { idx: 0 } }),
      ev('call', at(3), { storyId: story.id, slideId: story.slides[1].id, payload: { pick: 0, correct: true } }),
    ];
    const r1 = await post(batch);
    expect(r1.status).toBe(200);
    const s1 = ((await r1.json()) as { state: UserState }).state;
    const r2 = await post(batch);
    expect(r2.status).toBe(200);
    const s2 = ((await r2.json()) as { state: UserState }).state;
    expect(s2).toEqual(s1);
    expect(await db.select().from(userEvents)).toHaveLength(3);
    expect(s1.bookmarks).toEqual([story.id]);
    expect(s1.xp).toBe(2 + 15);
    const [row] = await db.select().from(userState);
    expect(row.userId).toBe('owner');
    expect(row.xp).toBe(17);
    expect(row.bookmarks).toEqual([story.id]);
  });

  it('events from two devices produce the merged state from Task 7', async () => {
    const ids = story.slides.map((s) => s.id);
    const half = Math.ceil(ids.length / 2);
    const a = [
      ev('bookmark', at(1), { deviceId: 'A', storyId: story.id, payload: { on: true } }),
      ...ids.slice(0, half + 1).map((id, i) => ev('slide_done', at(2 + i), { deviceId: 'A', storyId: story.id, slideId: id })),
    ];
    const b = [
      ev('bookmark', at(100), { deviceId: 'B', storyId: story.id, payload: { on: false } }),
      ...ids.slice(half).map((id, i) => ev('slide_done', at(101 + i), { deviceId: 'B', storyId: story.id, slideId: id })),
      ev('position', at(200), { deviceId: 'B', storyId: story.id, payload: { slide: 3 } }),
    ];
    // B syncs first, then A comes back online
    await post(b);
    const res = await post(a);
    const merged = ((await res.json()) as { state: UserState }).state;
    const expected = materialize([...a, ...b], { tz: TZ, now: NOW, stories: STORIES });
    expect(merged).toEqual(expected);
    expect(merged.finished[story.id]).toBeTruthy();
    expect(merged.bookmarks).not.toContain(story.id);
    expect(merged.position).toEqual({ story: story.id, slide: 3 });
    // GET /api/state agrees
    const st = (await (await getState()).json()) as UserState;
    expect(st).toEqual(expected);
  });

  it('rejects more than 200 events with 413', async () => {
    const many = Array.from({ length: 201 }, (_, i) => ev('seen', at(i), { storyId: story.id }));
    const res = await post(many);
    expect(res.status).toBe(413);
    expect(await db.select().from(userEvents)).toHaveLength(0);
    const ok = await post(many.slice(0, 200));
    expect(ok.status).toBe(200);
  });

  it('one bad event in a valid batch: the valid events are stored and the bad id is listed in rejected', async () => {
    const good = [
      ev('bookmark', at(0), { storyId: story.id, payload: { on: true } }),
      // an extra field is stripped, not invalid
      { ...ev('seen', at(1), { storyId: story.id }), extra: 'ignored' },
    ];
    const res = await post([good[0], { id: 'not-a-uuid', type: 'seen', ts: 'x' }, good[1], 'junk']);
    expect(res.status).toBe(200);
    const b = (await res.json()) as { state: UserState; rejected: { id: string | null; reason: string }[] };
    expect(b.rejected.map((r) => r.id)).toEqual(['not-a-uuid', null]);
    expect(b.rejected.every((r) => r.reason.length > 0)).toBe(true);
    const rows = await db.select().from(userEvents);
    expect(rows.map((r) => r.id).sort()).toEqual(good.map((e) => e.id).sort());
    expect(b.state.bookmarks).toEqual([story.id]);
  });

  it('a malformed body is a 400', async () => {
    const send = (body: string) =>
      makeEvents(deps())(new Request('https://app.test/api/events', { method: 'POST', headers: { cookie }, body }));
    expect((await send('not json')).status).toBe(400);
    expect((await send('[]')).status).toBe(400);
    expect((await send('{"events":{}}')).status).toBe(400);
  });
});

describe('GET /api/state and /api/export', () => {
  it('state is blank before any event, and 401 without the cookie', async () => {
    const st = (await (await getState()).json()) as UserState;
    expect(st.xp).toBe(0);
    expect(st.bookmarks).toEqual([]);
    const res = await makeState(deps())(new Request('https://app.test/api/state'));
    expect(res.status).toBe(401);
  });

  it('export returns every event as a JSON download', async () => {
    const batch = [
      ev('dwell', at(1), { payload: { ms: 4000 } }),
      ev('bookmark', at(0), { storyId: story.id, slideId: story.slides[2].id, payload: { on: true } }),
    ];
    await post(batch);
    const res = await makeExport(deps())(new Request('https://app.test/api/export', { headers: { cookie } }));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-disposition')).toMatch(/^attachment; filename="pmds-events-.*\.json"$/);
    const body = (await res.json()) as { events: UserEvent[] };
    // oldest first, same shape as posted
    expect(body.events).toEqual([batch[1], batch[0]]);
    const denied = await makeExport(deps())(new Request('https://app.test/api/export'));
    expect(denied.status).toBe(401);
  });
});

describe('loadStories', () => {
  it('selects only the story facts materialize needs, and the folded state is unchanged against full stories', async () => {
    const facts = await loadStories(db);
    const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
    expect([...facts].sort(byId)).toEqual(
      STORIES.map((s) => ({ id: s.id, subjects: s.subjects, competencies: s.competencies, slides: s.slides.map((x) => ({ id: x.id, kind: x.kind })) })).sort(byId),
    );
    // A log that finishes a story (every slide done), bookmarks, calls and dwells.
    const events: UserEvent[] = [
      ev('seen', at(0), { storyId: story.id }),
      ev('bookmark', at(1), { storyId: story.id, payload: { on: true } }),
      ...story.slides.map((x, i) => ev('slide_done', at(2 + i), { storyId: story.id, slideId: x.id, payload: { idx: i } })),
      ev('call', at(90), { storyId: story.id, slideId: story.slides[1].id, payload: { pick: 0, correct: true } }),
      ev('dwell', at(91), { storyId: story.id, payload: { ms: 60_000 } }),
    ];
    const full = materialize(events, { tz: TZ, now: NOW, stories: STORIES });
    expect(Object.keys(full.finished)).toEqual([story.id]);
    expect(materialize(events, { tz: TZ, now: NOW, stories: facts })).toEqual(full);
  });
});

describe('localToEvents', () => {
  it('migrateLocal converts bookmarks, doneSlides, finished, calls, stances and position', () => {
    const two = STORIES.find((s) => s.id !== story.id && s.slides.length > 3)!;
    const ids = two.slides.map((s) => s.id);
    const legacy: AppState = {
      seenStories: { [two.id]: '2026-12-01T10:00:00.000Z', [story.id]: '2026-12-02T10:00:00.000Z' },
      doneSlides: { [two.id]: ids, [story.id]: [story.slides[0].id] },
      finished: { [two.id]: '2026-12-01T11:00:00.000Z' },
      bookmarks: [`${story.id}#${story.slides[0].id}`, two.id], // newest first
      position: { story: story.id, slide: 4 },
      slidePos: { [two.id]: ids.length - 1, [story.id]: 0 },
      xp: 999,
      activeDays: ['2026-12-01'],
      calls: { [`${two.id}#${ids[1]}`]: { pick: 2, correct: true } },
      stances: { [two.id]: 'disagree' },
      affinity: { company: {}, skill: {} },
      achievements: [],
      streak: 0,
      restDaysUsed: [],
      lastEventTs: '',
      time: { byDay: {}, sessions: 0, totalMs: 0 },
      selfchecks: {},
    };
    const events = localToEvents(legacy, 'dev-1');
    expect(events.every((e) => e.deviceId === 'dev-1')).toBe(true);
    expect(events.every((e) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(e.id))).toBe(true);
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
    // stable: converting the same blob twice yields the same ids, so a retried migration is harmless
    expect(localToEvents(legacy, 'dev-1').map((e) => e.id)).toEqual(events.map((e) => e.id));

    const st = materialize(events, { tz: TZ, now: new Date('2026-12-02T12:00:00Z'), stories: STORIES });
    expect(st.bookmarks).toEqual(legacy.bookmarks);
    expect(st.doneSlides).toEqual(legacy.doneSlides);
    expect(st.finished).toEqual(legacy.finished);
    expect(st.calls).toEqual(legacy.calls);
    expect(st.stances).toEqual(legacy.stances);
    expect(st.position).toEqual(legacy.position);
    expect(st.slidePos).toEqual(legacy.slidePos);
    expect(st.seenStories).toEqual(legacy.seenStories);
    expect(st.achievements).toEqual(expect.arrayContaining(['first-case', 'contrarian']));
  });
});
