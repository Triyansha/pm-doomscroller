// tools/audit-worker.mjs against the real handlers (pglite), with audit.mjs stubbed.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { auditPageUrl, runWorker, verdictOf, type AuditRun } from '../../tools/audit-worker.mjs';
import { makeAuditPending } from '../../api/audit/pending';
import { makeAuditResult } from '../../api/audit/result';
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
const statusOf = async (id: string) => (await db.select().from(stories).where(eq(sql`${stories.json}->>'id'`, id)))[0]!.status;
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
    expect(verdictOf({ code: 1, stdout: '[]' }).error).toMatch(/no issues/);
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
    expect(r).toEqual({ published: ['clean'], failed: ['wide'], errors: ['broken'] });
    expect(await statusOf('clean')).toBe('published');
    expect(await statusOf('wide')).toBe('audit_failed');
    expect(await statusOf('broken')).toBe('pending_audit');
    expect(urls.every((u) => u.startsWith('http://localhost:4173/?audit=') && u.includes(`token=${SECRET}`))).toBe(true);
  });

  it('a wrong secret stops the run before any audit', async () => {
    await insert('a');
    const audit = vi.fn();
    await expect(runWorker({ appUrl: 'https://app.test', secret: 'wrong', localUrl: 'http://localhost:4173/', fetcher: appFetch, audit, log: () => {} })).rejects.toThrow(/401/);
    expect(audit).not.toHaveBeenCalled();
  });
});
