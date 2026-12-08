import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { makeAuditPending } from '../../server/routes/audit/pending';
import { makeAuditResult, MAX_AUDIT_ATTEMPTS, MAX_AUDIT_ISSUES } from '../../server/routes/audit/result';
import { makeFeed } from '../../server/routes/feed';
import { dispatchAuditWorkflow, AUDIT_WORKFLOW_FILE, DEFAULT_GITHUB_REPO } from '../../server/audit-dispatch';
import { stories } from '../../server/db/schema';
import { makeTestDb } from '../helpers/db';
import VALID from '../fixtures/stories/valid.json';
import type { Db } from '../../server/db/client';
import type { Story } from '../../shared/schema';

const SECRET = 'audit-secret-0123456789';
const KEY = 'test-owner-key-0123456789';
const NOW = new Date('2027-07-01T15:10:00Z');
const bearer = { authorization: `Bearer ${SECRET}` };
const story = (id: string): Story => ({ ...(structuredClone(VALID) as Story), id });

let db: Db;
beforeEach(async () => {
  vi.stubEnv('AUDIT_SECRET', SECRET);
  db = await makeTestDb();
});
afterEach(() => vi.unstubAllEnvs());

const pending = (req: Request) => makeAuditPending({ getDb: () => db })(req);
const result = (req: Request) => makeAuditResult({ getDb: () => db, now: () => NOW })(req);
const post = (body: unknown, headers: Record<string, string> = bearer) =>
  new Request('https://app.test/api/audit/result', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const lintReport = { ok: true, errors: [], warnings: [{ rule: 'related-unknown', text: 'dropped x' }] };
async function insert(id: string, status = 'pending_audit') {
  await db.insert(stories).values({ json: story(id), status, lintReport });
}
const rowOf = async (id: string) => (await db.select().from(stories).where(eq(sql`${stories.json}->>'id'`, id)))[0]!;
const sideways = { storyId: 'b', slideIndex: 3, size: '360x640', kind: 'sideways', px: 24 };

describe('GET /api/audit/pending', () => {
  it('pending requires AUDIT_SECRET', async () => {
    expect((await pending(new Request('https://app.test/api/audit/pending'))).status).toBe(401);
    expect((await pending(new Request('https://app.test/api/audit/pending', { headers: { authorization: 'Bearer nope' } }))).status).toBe(401);
    // the owner cookie is not an audit credential
    const cookie = `pmds_owner=${createHmac('sha256', KEY).update('pmds-owner-v1').digest('hex')}`;
    vi.stubEnv('OWNER_KEY', KEY);
    expect((await pending(new Request('https://app.test/api/audit/pending', { headers: { cookie } }))).status).toBe(401);
    vi.stubEnv('AUDIT_SECRET', '');
    expect((await pending(new Request('https://app.test/api/audit/pending', { headers: bearer }))).status).toBe(500);
  });

  it('returns only pending_audit stories, optionally one by id', async () => {
    await insert('a');
    await insert('b');
    await insert('c', 'published');
    await insert('d', 'lint_failed');
    const res = await pending(new Request('https://app.test/api/audit/pending', { headers: bearer }));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const b = (await res.json()) as { stories: Story[] };
    expect(b.stories.map((s) => s.id).sort()).toEqual(['a', 'b']);
    const one = (await (await pending(new Request('https://app.test/api/audit/pending?id=b', { headers: bearer }))).json()) as { stories: Story[] };
    expect(one.stories.map((s) => s.id)).toEqual(['b']);
  });
});

describe('POST /api/audit/result', () => {
  it('result with no issues publishes', async () => {
    await insert('a');
    const res = await result(post({ id: 'a', issues: [] }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: 'a', status: 'published' });
    const r = await rowOf('a');
    expect(r.status).toBe('published');
    expect(r.publishedAt?.toISOString()).toBe(NOW.toISOString());
    // the lint report (with its warnings) is kept, with the audit recorded
    expect(r.lintReport).toMatchObject({ ...lintReport, audit: { at: NOW.toISOString(), issues: [] } });
    // and it is now in the owner's feed
    vi.stubEnv('OWNER_KEY', KEY);
    const cookie = `pmds_owner=${createHmac('sha256', KEY).update('pmds-owner-v1').digest('hex')}`;
    const feed = await makeFeed({ getDb: () => db, waitUntil: () => {} })(new Request('https://app.test/api/feed', { headers: { cookie } }));
    expect(((await feed.json()) as { stories: Story[] }).stories.map((s) => s.id)).toEqual(['a']);
  });

  it('result with sideways overflow marks audit_failed', async () => {
    await insert('b');
    const res = await result(post({ id: 'b', issues: [sideways] }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: 'b', status: 'audit_failed' });
    const r = await rowOf('b');
    expect(r.status).toBe('audit_failed');
    expect(r.publishedAt).toBeNull();
    expect(r.lintReport).toMatchObject({ ...lintReport, audit: { at: NOW.toISOString(), issues: [sideways] } });
  });

  it('requires AUDIT_SECRET', async () => {
    await insert('a');
    expect((await result(post({ id: 'a', issues: [] }, {}))).status).toBe(401);
    expect((await result(post({ id: 'a', issues: [] }, { authorization: 'Bearer wrong' }))).status).toBe(401);
    expect((await rowOf('a')).status).toBe('pending_audit');
  });

  it('rejects a malformed body with 400', async () => {
    await insert('a');
    const issue = { ...sideways, storyId: 'a' };
    for (const body of [
      {}, { id: 'a' }, { id: '', issues: [] }, { id: 'a', issues: [{ kind: 'sideways' }] }, { id: 'a', issues: 'none' },
      { id: 'a', issues: [{ ...issue, kind: 'no-stories' }] }, // kind is an enum
      { id: 'a', issues: [{ ...issue, storyId: 'other' }] }, // every issue belongs to the story
      { id: 'a', issues: Array.from({ length: MAX_AUDIT_ISSUES + 1 }, () => issue) }, // capped
      { id: 'a', error: '' }, { id: 'a', issues: [], error: 'x' }, // one shape or the other
    ])
      expect((await result(post(body))).status).toBe(400);
    expect(MAX_AUDIT_ISSUES).toBe(200);
    const bad = new Request('https://app.test/api/audit/result', { method: 'POST', headers: bearer, body: '{not json' });
    expect((await result(bad)).status).toBe(400);
    expect((await rowOf('a')).status).toBe('pending_audit');
    // exactly the cap is accepted
    expect((await result(post({ id: 'a', issues: Array.from({ length: MAX_AUDIT_ISSUES }, () => issue) }))).status).toBe(200);
  });

  it('only moves a pending_audit story: unknown or already-decided ids are 404', async () => {
    await insert('p', 'published');
    await insert('l', 'lint_failed');
    expect((await result(post({ id: 'nope', issues: [] }))).status).toBe(404);
    expect((await result(post({ id: 'l', issues: [] }))).status).toBe(404);
    expect((await rowOf('l')).status).toBe('lint_failed');
    expect((await result(post({ id: 'p', issues: [{ ...sideways, storyId: 'p' }] }))).status).toBe(404);
    expect((await result(post({ id: 'p', error: 'page error' }))).status).toBe(404);
    expect((await rowOf('p')).status).toBe('published');
  });
});

describe('POST /api/audit/result { id, error } (renderer errors)', () => {
  it('3 renderer errors end in audit_failed; before that the story stays pending', async () => {
    expect(MAX_AUDIT_ATTEMPTS).toBe(3);
    await insert('r');
    for (const n of [1, 2]) {
      const res = await result(post({ id: 'r', error: 'TypeError: x is undefined' }));
      expect(await res.json()).toEqual({ id: 'r', status: 'pending_audit', auditAttempts: n });
      expect((await rowOf('r')).lintReport).toEqual(lintReport);
    }
    const res = await result(post({ id: 'r', error: 'TypeError: x is undefined' }));
    expect(await res.json()).toEqual({ id: 'r', status: 'audit_failed', auditAttempts: 3 });
    const r = await rowOf('r');
    expect(r).toMatchObject({ status: 'audit_failed', auditAttempts: 3, publishedAt: null });
    expect(r.lintReport).toMatchObject({
      ...lintReport,
      audit: { at: NOW.toISOString(), issues: [{ storyId: 'r', kind: 'renderer-error', slideIndex: -1, px: 0, detail: 'TypeError: x is undefined' }] },
    });
    // capped: no longer pending, nothing more moves it
    expect((await result(post({ id: 'r', error: 'again' }))).status).toBe(404);
  });

  it('a later clean measurement still publishes a story with earlier renderer errors', async () => {
    await insert('r');
    await result(post({ id: 'r', error: 'flaky' }));
    expect(await (await result(post({ id: 'r', issues: [] }))).json()).toEqual({ id: 'r', status: 'published' });
  });
});

describe('dispatchAuditWorkflow', () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const fakeFetch = (status = 204) =>
    (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return new Response(null, { status });
    }) as typeof fetch;
  beforeEach(() => (calls.length = 0));

  it('skips (and logs) without GITHUB_TOKEN, never throwing', async () => {
    const log = vi.fn();
    expect(await dispatchAuditWorkflow({ fetcher: fakeFetch(), log, env: {} })).toBe('skipped');
    expect(calls).toHaveLength(0);
    expect(log.mock.calls[0]![0]).toMatch(/GITHUB_TOKEN/);
  });

  it('POSTs a workflow_dispatch for audit-worker.yml with the token', async () => {
    const log = vi.fn();
    expect(await dispatchAuditWorkflow({ fetcher: fakeFetch(), log, env: { GITHUB_TOKEN: 'ghp_x' } })).toBe('dispatched');
    expect(AUDIT_WORKFLOW_FILE).toBe('audit-worker.yml');
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe(`https://api.github.com/repos/${DEFAULT_GITHUB_REPO}/actions/workflows/audit-worker.yml/dispatches`);
    expect(calls[0]!.init.method).toBe('POST');
    const h = new Headers(calls[0]!.init.headers);
    expect(h.get('authorization')).toBe('Bearer ghp_x');
    expect(h.get('accept')).toBe('application/vnd.github+json');
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ ref: 'main' });
  });

  it('honours GITHUB_REPO and AUDIT_DISPATCH_REF', async () => {
    await dispatchAuditWorkflow({ fetcher: fakeFetch(), env: { GITHUB_TOKEN: 't', GITHUB_REPO: 'me/repo', AUDIT_DISPATCH_REF: 'build/v1' } });
    expect(calls[0]!.url).toBe('https://api.github.com/repos/me/repo/actions/workflows/audit-worker.yml/dispatches');
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ ref: 'build/v1' });
  });

  it('passes the deployed commit as inputs.sha when Vercel provides it', async () => {
    await dispatchAuditWorkflow({ fetcher: fakeFetch(), env: { GITHUB_TOKEN: 't', VERCEL_GIT_COMMIT_SHA: 'abc123' } });
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ ref: 'main', inputs: { sha: 'abc123' } });
  });

  it('a GitHub error or a network failure is logged, not thrown', async () => {
    const log = vi.fn();
    expect(await dispatchAuditWorkflow({ fetcher: fakeFetch(403), log, env: { GITHUB_TOKEN: 't' } })).toBe('failed');
    expect(log.mock.calls.at(-1)![0]).toMatch(/403/);
    const boom = (async () => {
      throw new Error('network down');
    }) as typeof fetch;
    expect(await dispatchAuditWorkflow({ fetcher: boom, log, env: { GITHUB_TOKEN: 't' } })).toBe('failed');
    expect(log.mock.calls.at(-1)![0]).toMatch(/network down/);
    // a throwing logger doesn't escape either
    expect(await dispatchAuditWorkflow({ fetcher: boom, log: () => { throw new Error('db gone'); }, env: { GITHUB_TOKEN: 't' } })).toBe('failed');
  });
});
