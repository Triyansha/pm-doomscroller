import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { askJobs, stories } from '../../server/db/schema';
import type { Db } from '../../server/db/client';
import { makeAsk } from '../../server/routes/ask/index';
import { makeAskStep } from '../../server/routes/ask/step';
import { ROUTES } from '../../server/router';
import { ownerCookieValue, OWNER_COOKIE, TESTER_COOKIE } from '../../server/auth';
import type { Story } from '../../shared/schema';
import validStory from '../fixtures/stories/valid.json';
import { fakeLlm } from '../helpers/fake-llm';
import { makeTestDb } from '../helpers/db';

const OWNER_KEY = 'test-owner-key';
const BASE = 'https://app.example.com';
const owner = () => ({ cookie: `${OWNER_COOKIE}=${ownerCookieValue(OWNER_KEY)}`, 'content-type': 'application/json' });
const tester = () => ({ cookie: `${TESTER_COOKIE}=sometoken`, 'content-type': 'application/json' });

let db: Db;
beforeEach(async () => {
  db = await makeTestDb();
  vi.stubEnv('OWNER_KEY', OWNER_KEY);
  vi.stubEnv('LLM_FAKE', '');
});
afterEach(() => vi.unstubAllEnvs());

const none = { toolInput: { ids: [] }, stopReason: 'tool_use', usage: { input_tokens: 10, output_tokens: 5 }, requestId: 'r', webUrls: [] };
const ask = (llm = fakeLlm({})) => makeAsk({ getDb: () => db, getLlm: () => llm, now: () => new Date() });
const step = (llm = fakeLlm({})) => makeAskStep({ getDb: () => db, getLlm: () => llm, now: () => new Date() });
const post = (body: unknown, headers: Record<string, string> = owner()) =>
  new Request(`${BASE}/api/ask`, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });
const stepReq = (id: string, headers: Record<string, string> = owner()) =>
  new Request(`${BASE}/api/ask/${id}/step`, { method: 'POST', headers });

describe('routes are registered', { timeout: 20_000 }, () => {
  it('lists /api/ask and /api/ask/:id/step', () => {
    expect(ROUTES.find((r) => r.pattern === '/api/ask')?.methods).toEqual(['GET', 'POST']);
    expect(ROUTES.find((r) => r.pattern === '/api/ask/:id/step')?.methods).toEqual(['POST']);
  });
});

describe('owner only', { timeout: 20_000 }, () => {
  it('refuses a tester and anonymous on all three', async () => {
    const id = '00000000-0000-4000-8000-000000000000';
    for (const h of [tester(), {}]) {
      expect((await ask().GET(new Request(`${BASE}/api/ask`, { headers: h }))).status).toBeGreaterThanOrEqual(401);
      expect((await ask().POST(post({ q: 'x' }, h))).status).toBeGreaterThanOrEqual(401);
      expect((await step().POST(stepReq(id, h))).status).toBeGreaterThanOrEqual(401);
    }
    expect((await ask().POST(post({ q: 'x' }, tester()))).status).toBe(401);
  });
});

describe('POST /api/ask', { timeout: 20_000 }, () => {
  it('400 for empty or missing q, and for a non-JSON body', async () => {
    expect((await ask().POST(post({ q: '   ' }))).status).toBe(400);
    expect((await ask().POST(post({}))).status).toBe(400);
    expect((await ask().POST(post('nope'))).status).toBe(400);
  });

  it('answers { match } when a published story fits', async () => {
    await db.insert(stories).values({ json: { ...(validStory as Story), id: 'a' }, status: 'published', publishedAt: new Date(1e12) });
    const llm = { calls: [], create: async () => ({ ...none, toolInput: { ids: ['a'] } }) } as unknown as ReturnType<typeof fakeLlm>;
    const res = await ask(llm).POST(post({ q: 'how does a?' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ match: ['a'] });
  });

  it('owner flow: start -> GET open job -> step -> terminal', async () => {
    const llm = fakeLlm({}); // no script: the find step throws every time; after 3 tries the job ends failed
    const res = await ask(llm).POST(post({ q: 'what is a moat?' }));
    expect(res.status).toBe(200);
    const { job } = (await res.json()) as { job: { id: string; status: string } };
    expect(job.status).toBe('finding');

    const open = await ask(llm).GET(new Request(`${BASE}/api/ask`, { headers: owner() }));
    expect(((await open.json()) as { job: { id: string } }).job.id).toBe(job.id);

    // a failing find is retried by the next poll (500), not turned into "nothing found"
    for (let i = 0; i < 3; i++) {
      const r = await step(llm).POST(stepReq(job.id));
      expect(r.status).toBe(500);
      expect(await r.json()).toEqual({ error: 'step failed; try again' });
    }
    const s = await step(llm).POST(stepReq(job.id));
    expect(s.status).toBe(200);
    expect(((await s.json()) as { job: { status: string; reason: string } }).job).toMatchObject({ status: 'failed', reason: "couldn't finish that; try again" });

    const after = await ask(llm).GET(new Request(`${BASE}/api/ask`, { headers: owner() }));
    expect(await after.json()).toEqual({ job: null });
  });

  it('429 { error } when refused (daily limit)', async () => {
    for (let i = 0; i < 10; i++) await db.insert(askJobs).values({ question: `q${i}`, status: 'failed' });
    const res = await ask().POST(post({ q: 'a new topic' }));
    expect(res.status).toBe(429);
    expect(typeof ((await res.json()) as { error: string }).error).toBe('string');
  });
});

describe('POST /api/ask/:id/step', { timeout: 20_000 }, () => {
  it('404 for an unknown or malformed id', async () => {
    expect((await step().POST(stepReq('00000000-0000-4000-8000-000000000000'))).status).toBe(404);
    expect((await step().POST(stepReq('not-an-id'))).status).toBe(404);
  });

  it('returns a ready job as it is, even when its story is gone', async () => {
    const [j] = await db.insert(askJobs).values({ question: 'q', status: 'ready', storyId: 'ask-gone' }).returning();
    const res = await step().POST(stepReq(j!.id));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ job: { id: j!.id, status: 'ready', storyId: 'ask-gone' } });
  });

  it('500 with a generic message when the model is unavailable', async () => {
    const [j] = await db.insert(askJobs).values({ question: 'secret question' }).returning();
    const bad = makeAskStep({ getDb: () => db, getLlm: () => { throw new Error('ANTHROPIC_API_KEY is not set'); }, now: () => new Date() });
    const res = await bad.POST(stepReq(j!.id));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).toBe('{"error":"step failed; try again"}');
  });
});
