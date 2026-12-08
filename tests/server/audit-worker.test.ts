// tools/audit-worker.mjs against the real handlers (pglite), with audit.mjs stubbed.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { auditPageUrl, exitCodeOf, runWorker, verdictOf, type AuditRun } from '../../tools/audit-worker.mjs';
import { makeAuditPending } from '../../server/routes/audit/pending';
import { makeAuditResult } from '../../server/routes/audit/result';
import { stories } from '../../server/db/schema';
import { makeTestDb } from '../helpers/db';
import VALID from '../fixtures/stories/valid.json';
import type { Db } from '../../server/db/client';
import type { Story } from '../../shared/schema';

const SECRET = 'audit-secret-0123456789';
let db: Db;
beforeEach(async () => {
  vi.stubEnv('AUDIT_SECRET', SECRET);
  db = await makeTestDb();
});
afterEach(() => vi.unstubAllEnvs());

/** Routes the worker's calls to APP_URL into the handlers. */
const appFetch = (async (url: string | URL | Request, init?: RequestInit) => {
  const req = new Request(String(url), init);
  const p = new URL(req.url).pathname;
  if (p === '/api/audit/pending') return makeAuditPending({ getDb: () => db })(req);
  if (p === '/api/audit/result') return makeAuditResult({ getDb: () => db })(req);
  return new Response('not found', { status: 404 });
}) as typeof fetch;
const insert = (id: string) => db.insert(stories).values({ json: { ...(structuredClone(VALID) as Story), id }, status: 'pending_audit', lintReport: { ok: true, errors: [], warnings: [] } });
const rowOf = async (id: string) => (await db.select().from(stories).where(eq(sql`${stories.json}->>'id'`, id)))[0]!;
const statusOf = async (id: string) => (await rowOf(id)).status;
const pageError: AuditRun = { code: 1, stdout: '[]\n', stderr: 'TypeError: boom' };
const work = (audit: (url: string, id: string) => Promise<AuditRun>, fetcher: typeof fetch = appFetch) =>
  runWorker({ appUrl: 'https://app.test', secret: SECRET, localUrl: 'http://localhost:4173/', fetcher, audit, log: () => {} });
const out = (issues: unknown[], code = issues.length ? 1 : 0): AuditRun => ({ code, stdout: `${JSON.stringify(issues)}\n` });

describe('audit-worker', () => {
  it('builds the audit page URL with the id and token', () => {
    expect(auditPageUrl('http://localhost:4173/', 'a b', 't+k')).toBe('http://localhost:4173/?audit=a+b&token=t%2Bk');
  });

  it('verdictOf: issues, a clean pass, and runs that could not judge', () => {
    expect(verdictOf(out([]))).toEqual({ issues: [] });
    expect(verdictOf(out([{ kind: 'sideways' }])).issues).toHaveLength(1);
    expect(verdictOf({ code: 1, stdout: '' }).error).toMatch(/without JSON/);
    expect(verdictOf(out([{ kind: 'no-stories', storyId: 'x' }])).error).toMatch(/did not render/);
    expect(verdictOf({ code: 1, stdout: '[]' }).renderError).toMatch(/page error/);
    expect(verdictOf(out([{ kind: 'mystery' }])).error).toMatch(/unknown issue kind/);
    expect(verdictOf(out(Array.from({ length: 250 }, () => ({ kind: 'overlap' })))).issues).toHaveLength(200);
  });

  it('publishes clean stories, fails overflowing ones, leaves unjudged ones pending', async () => {
    await insert('clean');
    await insert('wide');
    await insert('broken');
    const urls: string[] = [];
    const audit = async (url: string, id: string): Promise<AuditRun> => {
      urls.push(url);
      if (id === 'wide') return out([{ storyId: id, slideIndex: 2, size: '360x640', kind: 'sideways', px: 30 }]);
      if (id === 'broken') return { code: 1, stdout: '', stderr: 'chrome crashed' };
      return out([]);
    };
    const r = await runWorker({ appUrl: 'https://app.test', secret: SECRET, localUrl: 'http://localhost:4173/', fetcher: appFetch, audit, log: () => {} });
    expect(r).toEqual({ published: ['clean'], failed: ['wide'], retrying: [], errors: ['broken'] });
    expect(exitCodeOf(r)).toBe(1); // 'broken' printed no JSON: infrastructure
    expect(await statusOf('clean')).toBe('published');
    expect(await statusOf('wide')).toBe('audit_failed');
    expect(await statusOf('broken')).toBe('pending_audit');
    expect(urls.every((u) => u.startsWith('http://localhost:4173/?audit=') && u.includes(`token=${SECRET}`))).toBe(true);
  });

  it('a story-specific renderer error is counted; the 3rd ends in audit_failed and the worker exits 0', async () => {
    await insert('crashy');
    await insert('fine');
    const audit = async (_url: string, id: string) => (id === 'crashy' ? pageError : out([]));
    const first = await work(audit);
    expect(first).toEqual({ published: ['fine'], failed: [], retrying: ['crashy'], errors: [] });
    expect(exitCodeOf(first)).toBe(0);
    expect(await rowOf('crashy')).toMatchObject({ status: 'pending_audit', auditAttempts: 1 });
    // only the crashing story is left: a lone story's page error is still its own
    expect((await work(audit)).retrying).toEqual(['crashy']);
    const last = await work(audit);
    expect(last).toEqual({ published: [], failed: ['crashy'], retrying: [], errors: [] });
    expect(exitCodeOf(last)).toBe(0);
    expect(await rowOf('crashy')).toMatchObject({ status: 'audit_failed', auditAttempts: 3 });
    // nothing pending any more: a clean, idle run
    const idle = await work(audit);
    expect(idle).toEqual({ published: [], failed: [], retrying: [], errors: [] });
    expect(exitCodeOf(idle)).toBe(0);
  });

  it('infrastructure failures never count against a story', async () => {
    await insert('a');
    await insert('b');
    // every audited story hits a page error together: the build, not the stories
    const r = await work(async () => pageError);
    expect({ ...r, errors: [...r.errors].sort() }).toEqual({ published: [], failed: [], retrying: [], errors: ['a', 'b'] }); // pending order is by row uuid
    expect(exitCodeOf(r)).toBe(1);
    // no JSON (Chrome did not start) and a page that could not load its story
    await work(async (_u, id) => (id === 'a' ? { code: 1, stdout: '' } : out([{ kind: 'no-stories', storyId: id }])));
    // the preview proxy is down: stops before any audit
    const proxyDown = (async (url: string | URL | Request, init?: RequestInit) =>
      String(url).startsWith('http://localhost:4173/') ? new Response('bad gateway', { status: 502 }) : appFetch(url, init)) as typeof fetch;
    const audit = vi.fn();
    await expect(work(audit, proxyDown)).rejects.toThrow(/preview proxy/);
    expect(audit).not.toHaveBeenCalled();
    // /api/audit/pending unreachable
    await expect(work(audit, (async () => { throw new Error('ECONNREFUSED'); }) as typeof fetch)).rejects.toThrow(/ECONNREFUSED/);
    for (const id of ['a', 'b']) expect(await rowOf(id)).toMatchObject({ status: 'pending_audit', auditAttempts: 0 });
  });

  it('a wrong secret stops the run before any audit', async () => {
    await insert('a');
    const audit = vi.fn();
    await expect(runWorker({ appUrl: 'https://app.test', secret: 'wrong', localUrl: 'http://localhost:4173/', fetcher: appFetch, audit, log: () => {} })).rejects.toThrow(/401/);
    expect(audit).not.toHaveBeenCalled();
  });
});
