import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../../server/db/client';
import { feedback } from '../../server/db/schema';
import { makeFeedback, MAX_FEEDBACK_CHARS } from '../../server/routes/feedback';
import { ownerCookieValue, OWNER_COOKIE } from '../../server/auth';
import { makeTestDb } from '../helpers/db';

const KEY = 'k';
let db: Db;
beforeEach(async () => {
  db = await makeTestDb();
  vi.stubEnv('OWNER_KEY', KEY);
});
const authed = (url: string, init: RequestInit = {}) =>
  new Request(url, { ...init, headers: { cookie: `${OWNER_COOKIE}=${ownerCookieValue(KEY)}`, 'content-type': 'application/json' } });
const post = (body: unknown) => authed('http://x/api/feedback', { method: 'POST', body: JSON.stringify(body) });

describe('api/feedback', () => {
  it('requires the owner for both methods', async () => {
    const h = makeFeedback({ getDb: () => db });
    expect((await h.POST(new Request('http://x/api/feedback', { method: 'POST', body: '{"text":"hi"}' }))).status).toBe(401);
    expect((await h.GET(new Request('http://x/api/feedback'))).status).toBe(401);
  });
  it('stores the note with its context and drops unknown context keys', async () => {
    const h = makeFeedback({ getDb: () => db, now: () => new Date('2026-12-09T20:00:00Z') });
    const res = await h.POST(post({ text: '  this chart is confusing  ', context: { screen: 'feed', storyId: 's1', slideIndex: 3, secret: 'x' } }));
    expect(res.status).toBe(201);
    const [row] = await db.select().from(feedback);
    expect(row).toMatchObject({ text: 'this chart is confusing', status: 'new', context: { screen: 'feed', storyId: 's1', slideIndex: 3 } });
    expect(row!.context).not.toHaveProperty('secret');
  });
  it('keeps the section in view of a company page', async () => {
    const h = makeFeedback({ getDb: () => db, now: () => new Date('2026-12-12T20:00:00Z') });
    expect((await h.POST(post({ text: 'the map is busy', context: { screen: 'company:amazon', section: 'Money map' } }))).status).toBe(201);
    const [row] = await db.select().from(feedback);
    expect(row!.context).toEqual({ screen: 'company:amazon', section: 'Money map' });
    expect((await h.POST(post({ text: 'x', context: { screen: 'company:amazon', section: 'x'.repeat(61) } }))).status).toBe(400);
  });
  it('refuses empty, too-long and non-JSON bodies', async () => {
    const h = makeFeedback({ getDb: () => db });
    expect((await h.POST(post({ text: '   ' }))).status).toBe(400);
    expect((await h.POST(post({ text: 'x'.repeat(MAX_FEEDBACK_CHARS + 1) }))).status).toBe(400);
    expect((await h.POST(authed('http://x/api/feedback', { method: 'POST', body: 'nope' }))).status).toBe(400);
    expect(await db.select().from(feedback)).toHaveLength(0);
  });
  it('lists newest first, filtered by since', async () => {
    let t = new Date('2026-12-09T10:00:00Z');
    const h = makeFeedback({ getDb: () => db, now: () => t });
    await h.POST(post({ text: 'old' }));
    t = new Date('2026-12-09T18:00:00Z');
    await h.POST(post({ text: 'new' }));
    const all = (await (await h.GET(authed('http://x/api/feedback'))).json()) as { items: { text: string }[] };
    expect(all.items.map((x) => x.text)).toEqual(['new', 'old']);
    const some = (await (await h.GET(authed('http://x/api/feedback?since=2026-12-09T12:00:00Z'))).json()) as { items: { text: string }[] };
    expect(some.items.map((x) => x.text)).toEqual(['new']);
    expect((await h.GET(authed('http://x/api/feedback?since=garbage'))).status).toBe(400);
  });
});
