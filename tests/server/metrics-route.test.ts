import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHmac, randomUUID } from 'node:crypto';
import { makeMetrics } from '../../server/routes/metrics';
import { makeEvents } from '../../server/routes/events';
import { seed } from '../../server/db/seed';
import { makeTestDb } from '../helpers/db';
import type { Db } from '../../server/db/client';
import type { WeeklyMetrics } from '../../shared/metrics';
import { STORIES } from '../../prototype/src/data/stories/index.eager';

const KEY = 'test-owner-key-0123456789';
const cookie = `pmds_owner=${createHmac('sha256', KEY).update('pmds-owner-v1').digest('hex')}`;
const NOW = new Date('2026-12-07T20:00:00Z');
let db: Db;
beforeEach(async () => {
  vi.stubEnv('OWNER_KEY', KEY);
  db = await makeTestDb();
  await seed(db);
});
afterEach(() => vi.unstubAllEnvs());
const deps = () => ({ getDb: () => db, now: () => NOW });

describe('GET /api/metrics', () => {
  it('401 without the cookie', async () => {
    expect((await makeMetrics(deps())(new Request('https://app.test/api/metrics'))).status).toBe(401);
  });

  it('folds the event log into the weekly metrics', async () => {
    const story = STORIES[0]!;
    const events = story.slides.slice(0, 2).map((sl, i) => ({
      id: randomUUID(), deviceId: 'A', ts: new Date(Date.parse('2026-12-07T18:00:00Z') + i * 60_000).toISOString(), type: 'slide_done', storyId: story.id, slideId: sl.id,
    }));
    await makeEvents(deps())(new Request('https://app.test/api/events', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ events }) }));
    const res = await makeMetrics(deps())(new Request('https://app.test/api/metrics', { headers: { cookie } }));
    const m = (await res.json()) as WeeklyMetrics;
    expect(res.status).toBe(200);
    expect(m.returnDays).toBe(1);
    expect(m.sessions).toBe(1);
    expect(m.slidesPerSession).toBe(2);
  });
});
