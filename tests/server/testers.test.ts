import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHmac, randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { makeTesters } from '../../server/routes/testers';
import { makeJoin } from '../../server/routes/join';
import { makeFeed } from '../../server/routes/feed';
import { makeStory } from '../../server/routes/story';
import { makeEvents } from '../../server/routes/events';
import { makeFeedback } from '../../server/routes/feedback';
import { makeCost } from '../../server/routes/cost';
import { seed } from '../../server/db/seed';
import { feedback, stories, testers, userEvents } from '../../server/db/schema';
import { hashToken } from '../../server/auth';
import { makeTestDb } from '../helpers/db';
import { STORIES } from '../../prototype/src/data/stories/index.eager';
import type { Db } from '../../server/db/client';
import type { Story } from '../../shared/schema';

const KEY = 'test-owner-key-0123456789';
const OWNER = `pmds_owner=${createHmac('sha256', KEY).update('pmds-owner-v1').digest('hex')}`;
const NOW = new Date('2026-12-11T20:00:00Z');
let db: Db;
beforeEach(async () => {
  vi.stubEnv('OWNER_KEY', KEY);
  db = await makeTestDb();
  await seed(db);
});
afterEach(() => vi.unstubAllEnvs());

const deps = () => ({ getDb: () => db, now: () => NOW, sleep: async () => {}, waitUntil: () => {} });
const req = (path: string, cookie?: string, init: RequestInit = {}) =>
  new Request(`https://app.test${path}`, { ...init, headers: { ...(cookie ? { cookie } : {}), 'content-type': 'application/json' } });
const T = () => makeTesters(deps());

async function invite(name = 'Priya') {
  const res = await T().POST(req('/api/testers', OWNER, { method: 'POST', body: JSON.stringify({ name }) }));
  expect(res.status).toBe(201);
  const { id, link } = (await res.json()) as { id: string; link: string };
  const token = new URL(link).searchParams.get('t')!;
  return { id, link, token, cookie: `pmds_tester=${token}` };
}
const feedOf = async (cookie: string) => {
  const res = await makeFeed(deps())(req('/api/feed', cookie));
  return { status: res.status, body: res.status === 200 ? ((await res.json()) as { stories: Story[]; viewer: { role: string; name?: string } }) : null };
};
async function makePrivate(storyId: string) {
  await db.update(stories).set({ json: sql`jsonb_set(${stories.json}, '{private}', 'true'::jsonb)` }).where(eq(sql`${stories.json}->>'id'`, storyId));
}

describe('beta testers', () => {
  it('only the owner can create, list or turn off testers', async () => {
    const { cookie, id } = await invite();
    expect((await T().GET(req('/api/testers'))).status).toBe(401);
    expect((await T().GET(req('/api/testers', cookie))).status).toBe(401);
    expect((await T().POST(req('/api/testers', cookie, { method: 'POST', body: '{"name":"x"}' }))).status).toBe(401);
    expect((await T().DELETE(req(`/api/testers/${id}`, cookie, { method: 'DELETE' }))).status).toBe(401);
  });

  it('stores only a hash of the invite token', async () => {
    const { token } = await invite();
    const rows = await db.select().from(testers);
    expect(rows[0]!.tokenHash).toBe(hashToken(token));
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  it('the invite link sets the tester cookie; a bad token is refused without a cookie', async () => {
    const { token } = await invite();
    const ok = await makeJoin(deps())(req(`/api/join?t=${token}`));
    expect(ok.status).toBe(302);
    expect(ok.headers.get('set-cookie')).toContain(`pmds_tester=${token}`);
    expect(ok.headers.get('location')).toBe('/?welcome=Priya');
    const bad = await makeJoin(deps())(req('/api/join?t=not-a-real-token-at-all-xx'));
    expect(bad.status).toBe(401);
    expect(bad.headers.get('set-cookie')).toBeNull();
  });

  it('a tester reads the feed as a tester and never sees a private story', async () => {
    const { cookie } = await invite('Priya');
    const secret = STORIES[0]!.id;
    await makePrivate(secret);
    const owner = await feedOf(OWNER);
    const tester = await feedOf(cookie);
    expect(owner.body!.viewer).toEqual({ role: 'owner' });
    expect(tester.body!.viewer).toEqual({ role: 'tester', name: 'Priya' });
    expect(owner.body!.stories.map((s) => s.id)).toContain(secret);
    // every story carries its Companies | Blogs lane (owner, 2026-12-12)
    const lanes = (owner.body as unknown as { lanes: Record<string, string> }).lanes;
    expect(owner.body!.stories.every((s) => lanes[s.id] === 'company' || lanes[s.id] === 'blog')).toBe(true);
    expect(tester.body!.stories.map((s) => s.id)).not.toContain(secret);
    expect(tester.body!.stories).toHaveLength(owner.body!.stories.length - 1);
    expect((await makeStory(deps())(req(`/api/story/${secret}`, cookie))).status).toBe(404);
    expect((await makeStory(deps())(req(`/api/story/${secret}`, OWNER))).status).toBe(200);
  });

  it('turning a tester off locks them out at once; a new link revives them and retires the old one', async () => {
    const { id, cookie } = await invite();
    expect((await feedOf(cookie)).status).toBe(200);
    expect((await T().DELETE(req(`/api/testers/${id}`, OWNER, { method: 'DELETE' }))).status).toBe(200);
    const off = await makeFeed(deps())(req('/api/feed', cookie));
    expect(off.status).toBe(401);
    expect(await off.json()).toMatchObject({ error: 'This invite was turned off' });
    const res = await T().POST(req(`/api/testers/${id}`, OWNER, { method: 'POST', body: JSON.stringify({ action: 'link' }) }));
    const { link } = (await res.json()) as { link: string };
    expect((await feedOf(cookie)).status).toBe(401);
    expect((await feedOf(`pmds_tester=${new URL(link).searchParams.get('t')}`)).status).toBe(200);
  });

  it('the owner cookie wins when both are present', async () => {
    const { cookie } = await invite();
    expect((await feedOf(`${OWNER}; ${cookie}`)).body!.viewer).toEqual({ role: 'owner' });
  });

  it('owner-only routes stay closed to testers', async () => {
    const { cookie } = await invite();
    expect((await makeCost(deps())(req('/api/cost', cookie))).status).toBe(401);
    expect((await makeFeedback(deps()).GET(req('/api/feedback', cookie))).status).toBe(401);
  });

  it("each tester's events, time and feedback are their own, and the owner sees the totals", async () => {
    const a = await invite('Ana');
    const b = await invite('Ben');
    const dwell = (ms: number, ts: string) => ({ id: randomUUID(), type: 'dwell', deviceId: 'd1', ts, payload: { ms } });
    const post = (cookie: string, events: unknown[]) => makeEvents(deps())(req('/api/events', cookie, { method: 'POST', body: JSON.stringify({ events }) }));
    expect((await post(a.cookie, [dwell(60_000, '2026-12-11T18:00:00Z'), dwell(30_000, '2026-12-01T18:00:00Z')])).status).toBe(200);
    expect((await post(b.cookie, [dwell(5_000, '2026-12-11T18:00:00Z')])).status).toBe(200);
    const owners = await db.select().from(userEvents).where(eq(userEvents.userId, 'owner'));
    expect(owners).toHaveLength(0);

    const list = (await (await T().GET(req('/api/testers', OWNER))).json()) as { testers: { name: string; weekMs: number; totalMs: number; activeDays: number; lastSeenAt: string | null }[] };
    expect(list.testers.map((t) => [t.name, t.weekMs, t.totalMs, t.activeDays])).toEqual([
      ['Ana', 60_000, 90_000, 2],
      ['Ben', 5_000, 5_000, 1],
    ]);
    expect(list.testers[0]!.lastSeenAt).toBe(NOW.toISOString());

    const days = (await (await T().GET(req(`/api/testers/${a.id}`, OWNER))).json()) as { days: { date: string; ms: number }[] };
    expect(days.days).toHaveLength(14);
    expect(days.days[0]).toMatchObject({ date: '2026-12-11', ms: 60_000 });

    await makeFeedback(deps()).POST(req('/api/feedback', b.cookie, { method: 'POST', body: JSON.stringify({ text: 'love the quiz' }) }));
    expect((await db.select().from(feedback))[0]).toMatchObject({ userId: `tester:${b.id}`, text: 'love the quiz' });
  });
});
