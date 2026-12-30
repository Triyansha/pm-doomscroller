// The single Vercel function (api/router.ts → server/router.ts): every public /api path and method
// reaches the right handler with its params, the original URL and query; unknown paths are 404,
// wrong methods 405 with Allow; the `__path` rewrite param is stripped.
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as entry from '../../api/router';
import { METHODS, ROUTES, makeRouter, type Route } from '../../server/router';

const ORIGIN = 'https://app.test';
const HASH = 'a'.repeat(64);
const JOB = '0b6b6c3e-4e0f-4d43-9f5a-1f2a3b4c5d6e';

type Seen = { pattern: string; method: string; url: string; body: string };

/** The real table with every loader swapped for a module whose methods echo what they received. */
function echoRoutes(): Route[] {
  return ROUTES.map((r) => ({
    ...r,
    load: async () =>
      Object.fromEntries(
        r.methods.map((m) => [
          m,
          async (req: Request) => {
            const seen: Seen = { pattern: r.pattern, method: m, url: req.url, body: m === 'GET' || m === 'HEAD' ? '' : await req.text() };
            return new Response(JSON.stringify(seen), { status: 299 });
          },
        ]),
      ),
  }));
}

const router = makeRouter(echoRoutes());
const call = async (method: string, path: string, init: RequestInit = {}) => {
  const res = await router(new Request(`${ORIGIN}${path}`, { method, ...init }));
  return { res, seen: res.status === 299 ? ((await res.json()) as Seen) : null };
};

// [method, public path, pattern, params the handler must see]
const TABLE: [string, string, string, Record<string, string>][] = [
  ['GET', '/api/feed', '/api/feed', {}],
  ['GET', '/api/story/exa-pricing', '/api/story/:id', { id: 'exa-pricing' }],
  ['GET', '/api/company/netflix/timeline', '/api/company/:slug/timeline', { slug: 'netflix' }],
  ['GET', '/api/state', '/api/state', {}],
  ['GET', '/api/metrics', '/api/metrics', {}],
  ['GET', '/api/cost', '/api/cost', {}],
  ['POST', '/api/events', '/api/events', {}],
  ['GET', '/api/export', '/api/export', {}],
  ['GET', '/api/unlock', '/api/unlock', {}],
  ['GET', '/api/join', '/api/join', {}],
  ['GET', '/api/testers', '/api/testers', {}],
  ['POST', '/api/testers', '/api/testers', {}],
  ['DELETE', '/api/testers', '/api/testers', {}],
  ['GET', `/api/testers/${JOB}`, '/api/testers/:id', { id: JOB }],
  ['POST', `/api/testers/${JOB}`, '/api/testers/:id', { id: JOB }],
  ['DELETE', `/api/testers/${JOB}`, '/api/testers/:id', { id: JOB }],
  ['GET', '/api/run', '/api/run', {}],
  ['GET', '/api/reader', '/api/reader', {}],
  ['GET', `/api/runs/${JOB}`, '/api/runs/:id', { id: JOB }],
  ['POST', '/api/submit', '/api/submit', {}],
  ['GET', '/api/feedback', '/api/feedback', {}],
  ['POST', '/api/feedback', '/api/feedback', {}],
  ['GET', '/api/submissions', '/api/submissions', {}],
  ['GET', '/api/audit/pending', '/api/audit/pending', {}],
  ['POST', '/api/audit/result', '/api/audit/result', {}],
  ['GET', '/api/pdf', '/api/pdf', {}],
  ['POST', '/api/pdf', '/api/pdf', {}],
  ['HEAD', `/api/pdf/${HASH}`, '/api/pdf/:hash', { hash: HASH }],
  ['DELETE', `/api/pdf/${HASH}`, '/api/pdf/:hash', { hash: HASH }],
  ['GET', `/api/pdf/${HASH}/file`, '/api/pdf/:hash/file', { hash: HASH }],
  ['POST', `/api/pdf/${HASH}/retry`, '/api/pdf/:hash/retry', { hash: HASH }],
  ['POST', `/api/pdf/jobs/${JOB}/step`, '/api/pdf/jobs/:id/step', { id: JOB }],
];

describe('router table', () => {
  it.each(TABLE)('%s %s → %s', async (method, path, pattern, params) => {
    const { res, seen } = await call(method, path);
    expect(res.status).toBe(299);
    expect(seen!.pattern).toBe(pattern);
    expect(seen!.method).toBe(method);
    const u = new URL(seen!.url);
    expect(u.origin).toBe(ORIGIN);
    expect(u.pathname).toBe(path); // handlers that read path segments still find them
    for (const [k, v] of Object.entries(params)) expect(u.searchParams.get(k)).toBe(v); // and ?id= / ?hash= as Vercel passed them
    expect(u.searchParams.has('__path')).toBe(false);
  });

  it('covers every route in the table exactly', () => {
    const tested = new Set(TABLE.map(([m, , p]) => `${m} ${p}`));
    const declared = new Set(ROUTES.flatMap((r) => r.methods.map((m) => `${m} ${r.pattern}`)));
    expect([...tested].sort()).toEqual([...declared].sort());
  });

  it("each route's methods are exactly the handler module's exported methods", async () => {
    for (const r of ROUTES) {
      const mod = (await r.load()) as Record<string, unknown>;
      const exported = METHODS.filter((m) => typeof mod[m] === 'function');
      expect([...exported].sort(), r.pattern).toEqual([...r.methods].sort());
    }
  });
});

describe('router URL handling', () => {
  it('keeps the original query string', async () => {
    const { seen } = await call('GET', '/api/feed?since=2026-12-01T00:00:00.000Z&x=1');
    const u = new URL(seen!.url);
    expect(u.searchParams.get('since')).toBe('2026-12-01T00:00:00.000Z');
    expect(u.searchParams.get('x')).toBe('1');
  });

  it('strips __path when the original path is in req.url', async () => {
    const { seen } = await call('GET', '/api/audit/pending?id=s1&__path=audit/pending');
    const u = new URL(seen!.url);
    expect(seen!.pattern).toBe('/api/audit/pending');
    expect(u.pathname).toBe('/api/audit/pending');
    expect(u.searchParams.get('id')).toBe('s1');
    expect(u.search).not.toContain('__path');
  });

  it('falls back to __path when req.url is the rewritten /api/router', async () => {
    const { res, seen } = await call('GET', `/api/router?__path=pdf/${HASH}/file&dl=1`);
    expect(res.status).toBe(299);
    expect(seen!.pattern).toBe('/api/pdf/:hash/file');
    const u = new URL(seen!.url);
    expect(u.pathname).toBe(`/api/pdf/${HASH}/file`);
    expect(u.searchParams.get('hash')).toBe(HASH);
    expect(u.searchParams.get('dl')).toBe('1');
    expect(u.searchParams.has('__path')).toBe(false);
  });

  it('the path param wins over a conflicting query param', async () => {
    const { seen } = await call('GET', '/api/story/real?id=other');
    expect(new URL(seen!.url).searchParams.get('id')).toBe('real');
  });

  it('decodes a percent-encoded param', async () => {
    const { seen } = await call('GET', '/api/story/a%20b');
    expect(new URL(seen!.url).searchParams.get('id')).toBe('a b');
  });

  it('accepts a trailing slash', async () => {
    const { seen } = await call('GET', '/api/feed/');
    expect(seen!.pattern).toBe('/api/feed');
  });

  it('passes the body, headers and method through', async () => {
    const { seen } = await call('POST', '/api/events', { body: '{"events":[]}', headers: { cookie: 'a=b', 'content-type': 'application/json' } });
    expect(seen!.body).toBe('{"events":[]}');
    const echo = makeRouter([
      { pattern: '/api/x', methods: ['POST'], load: async () => ({ POST: async (r: Request) => new Response(`${r.headers.get('cookie')}|${r.headers.get('authorization')}`) }) },
    ]);
    const res = await echo(new Request(`${ORIGIN}/api/x`, { method: 'POST', body: 'x', headers: { cookie: 'c=1', authorization: 'Bearer s' } }));
    expect(await res.text()).toBe('c=1|Bearer s');
  });

  it('unknown path → 404 JSON', async () => {
    for (const p of ['/api/nope', '/api/stories', '/api/router', '/api/feed/extra', '/api/pdf/x/y/z']) {
      const { res } = await call('GET', p);
      expect(res.status, p).toBe(404);
      expect(res.headers.get('content-type')).toContain('application/json');
      expect(await res.json()).toEqual({ error: 'not found' });
    }
  });

  it('known path, wrong method → 405 with Allow', async () => {
    const { res } = await call('POST', '/api/feed');
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toBe('GET');
    expect(await res.json()).toEqual({ error: 'method not allowed' });
    const pdf = await call('PUT', `/api/pdf/${HASH}`);
    expect(pdf.res.status).toBe(405);
    expect(pdf.res.headers.get('allow')).toBe('HEAD, DELETE');
    const head = await call('HEAD', `/api/pdf/${HASH}/file`);
    expect(head.res.status).toBe(405);
    expect(head.res.headers.get('allow')).toBe('GET');
  });

  it('405 and 404 never load a handler module', async () => {
    const load = vi.fn(async () => ({ GET: async () => new Response('x') }));
    const r = makeRouter([{ pattern: '/api/a', methods: ['GET'], load }]);
    expect((await r(new Request(`${ORIGIN}/api/a`, { method: 'POST' }))).status).toBe(405);
    expect((await r(new Request(`${ORIGIN}/api/b`))).status).toBe(404);
    expect(load).not.toHaveBeenCalled();
  });
});

describe('api/router.ts (the one Vercel function)', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('exports every HTTP method', () => {
    for (const m of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'] as const) expect(typeof entry[m]).toBe('function');
  });

  it('dispatches to the real handler (feed without the owner cookie → 401)', async () => {
    vi.stubEnv('OWNER_KEY', 'k');
    const res = await entry.GET(new Request(`${ORIGIN}/api/router?__path=feed`));
    expect(res.status).toBe(401);
  });

  it('dispatches HEAD to the real PDF handler (no cookie → 401, no body)', async () => {
    vi.stubEnv('OWNER_KEY', 'k');
    const res = await entry.HEAD(new Request(`${ORIGIN}/api/pdf/${HASH}`, { method: 'HEAD' }));
    expect(res.status).toBe(401);
  });
});

describe('vercel.json security headers', () => {
  it('every path gets SAMEORIGIN framing, nosniff, same-origin referrer and frame-ancestors self, matching the PDF file route', async () => {
    const { readFileSync } = await import('node:fs');
    const cfg = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')) as {
      headers?: { source: string; headers: { key: string; value: string }[] }[];
    };
    const all = cfg.headers?.find((h) => h.source === '/(.*)');
    expect(Object.fromEntries((all?.headers ?? []).map((h) => [h.key, h.value]))).toEqual({
      'X-Frame-Options': 'SAMEORIGIN',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': "frame-ancestors 'self'",
    });
  });
});

describe('vercel.json run crons', () => {
  it('calls /api/run once in every UTC hour, so a run whose batch ends between slots is collected within the hour', async () => {
    const { readFileSync } = await import('node:fs');
    const cfg = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')) as {
      crons?: { path: string; schedule: string }[];
    };
    const crons = cfg.crons ?? [];
    expect(crons.every((c) => c.path === '/api/run')).toBe(true);
    // Hobby allows only once-a-day expressions, so one entry per hour, never `0 * * * *`.
    const hours = crons.map((c) => {
      const m = /^0 (\d{1,2}) \* \* \*$/.exec(c.schedule);
      expect(m, c.schedule).not.toBeNull();
      return Number(m![1]);
    });
    expect([...hours].sort((a, b) => a - b)).toEqual(Array.from({ length: 24 }, (_, h) => h));
  });
});
