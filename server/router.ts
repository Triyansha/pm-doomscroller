// The one API router behind the single Vercel function api/router.ts (Task 24b: Hobby allows at
// most 12 functions per deployment, so every /api path is served by one).
//
// vercel.json rewrites /api/(.*) to /api/router?__path=$1. The router takes the public path from
// req.url when it is already the original /api/... path, else from `__path` (both cases are
// handled, so it does not matter which one Vercel hands the function). It then matches ROUTES,
// rebuilds the request with the original path and query (minus `__path`) and the path params set
// as query params (?id=, ?hash=, as Vercel's file routes passed them; the param from the path
// wins), and calls the handler module's exported method. Handler modules are imported lazily, so
// a cold start loads only what the request needs.
//
// Unknown path → 404 { error: 'not found' }; known path, other method → 405 with Allow.
import { error } from './http.js';

export const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
export type Method = (typeof METHODS)[number];
type Handler = (req: Request) => Promise<Response> | Response;
type HandlerModule = Partial<Record<Method, Handler>>;

export interface Route {
  /** Public path; `:name` matches one segment and becomes ?name= for the handler. */
  pattern: string;
  methods: readonly Method[];
  load: () => Promise<HandlerModule>;
}

// Literal import paths, so Vercel's file tracing bundles every handler into the function.
export const ROUTES: Route[] = [
  { pattern: '/api/feed', methods: ['GET'], load: () => import('./routes/feed.js') },
  { pattern: '/api/story/:id', methods: ['GET'], load: () => import('./routes/story.js') },
  { pattern: '/api/company/:slug/timeline', methods: ['GET'], load: () => import('./routes/company/timeline.js') },
  { pattern: '/api/state', methods: ['GET'], load: () => import('./routes/state.js') },
  { pattern: '/api/metrics', methods: ['GET'], load: () => import('./routes/metrics.js') },
  { pattern: '/api/cost', methods: ['GET'], load: () => import('./routes/cost.js') },
  { pattern: '/api/events', methods: ['POST'], load: () => import('./routes/events.js') },
  { pattern: '/api/export', methods: ['GET'], load: () => import('./routes/export.js') },
  { pattern: '/api/unlock', methods: ['GET'], load: () => import('./routes/unlock.js') },
  { pattern: '/api/join', methods: ['GET'], load: () => import('./routes/join.js') },
  { pattern: '/api/testers', methods: ['GET', 'POST', 'DELETE'], load: () => import('./routes/testers.js') },
  { pattern: '/api/testers/:id', methods: ['GET', 'POST', 'DELETE'], load: () => import('./routes/testers.js') },
  { pattern: '/api/reader', methods: ['GET'], load: () => import('./routes/reader.js') },
  { pattern: '/api/run', methods: ['GET'], load: () => import('./routes/run.js') },
  { pattern: '/api/runs/:id', methods: ['GET'], load: () => import('./routes/runs.js') },
  { pattern: '/api/submit', methods: ['POST'], load: () => import('./routes/submit.js') },
  { pattern: '/api/feedback', methods: ['GET', 'POST'], load: () => import('./routes/feedback.js') },
  { pattern: '/api/submissions', methods: ['GET'], load: () => import('./routes/submissions.js') },
  { pattern: '/api/audit/pending', methods: ['GET'], load: () => import('./routes/audit/pending.js') },
  { pattern: '/api/audit/result', methods: ['POST'], load: () => import('./routes/audit/result.js') },
  { pattern: '/api/reel/pending', methods: ['GET'], load: () => import('./routes/reel/pending.js') },
  { pattern: '/api/reel/audio', methods: ['POST'], load: () => import('./routes/reel/upload.js') },
  { pattern: '/api/reel/:id/audio', methods: ['GET'], load: () => import('./routes/reel/audio.js') },
  { pattern: '/api/pdf', methods: ['GET', 'POST'], load: () => import('./routes/pdf/index.js') },
  { pattern: '/api/pdf/:hash', methods: ['HEAD', 'DELETE'], load: () => import('./routes/pdf/hash.js') },
  { pattern: '/api/pdf/:hash/file', methods: ['GET'], load: () => import('./routes/pdf/file.js') },
  { pattern: '/api/pdf/:hash/retry', methods: ['POST'], load: () => import('./routes/pdf/retry.js') },
  { pattern: '/api/pdf/jobs/:id/step', methods: ['POST'], load: () => import('./routes/pdf/step.js') },
];

/** The rewrite's query param carrying the original path after /api/. */
export const PATH_PARAM = '__path';

/** The public /api/... path of a request reached directly or through the vercel.json rewrite. */
export function publicPath(url: URL): string | null {
  if (url.pathname.startsWith('/api/') && url.pathname !== '/api/router') return url.pathname;
  const p = url.searchParams.get(PATH_PARAM);
  return p === null ? null : `/api/${p.replace(/^\/+/, '')}`;
}

/** Params when `path` matches `pattern`, else null. A trailing slash is ignored. */
export function matchPath(pattern: string, path: string): Record<string, string> | null {
  const want = pattern.split('/').filter(Boolean);
  const got = path.split('/').filter(Boolean);
  if (want.length !== got.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < want.length; i++) {
    const w = want[i]!;
    const g = got[i]!;
    if (w.startsWith(':')) {
      try {
        params[w.slice(1)] = decodeURIComponent(g);
      } catch {
        return null; // a malformed escape matches nothing
      }
    } else if (w !== g) return null;
  }
  return params;
}

export function makeRouter(routes: Route[] = ROUTES) {
  return async function route(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const path = publicPath(url);
    if (path === null) return error(404, 'not found');
    let hit: { route: Route; params: Record<string, string> } | undefined;
    for (const r of routes) {
      const params = matchPath(r.pattern, path);
      if (params) {
        hit = { route: r, params };
        break;
      }
    }
    if (!hit) return error(404, 'not found');
    const method = req.method.toUpperCase() as Method;
    if (!hit.route.methods.includes(method)) {
      const res = error(405, 'method not allowed');
      res.headers.set('allow', hit.route.methods.join(', '));
      return res;
    }
    const handler = (await hit.route.load())[method];
    if (!handler) return error(500, `no ${method} handler for ${hit.route.pattern}`);

    const out = new URL(url.origin);
    out.pathname = path;
    out.search = url.search;
    out.searchParams.delete(PATH_PARAM);
    for (const [k, v] of Object.entries(hit.params)) out.searchParams.set(k, v);
    const hasBody = method !== 'GET' && method !== 'HEAD';
    const init: RequestInit & { duplex?: 'half' } = {
      method: req.method,
      headers: req.headers,
      body: hasBody ? req.body : null,
      redirect: req.redirect,
      signal: req.signal,
      ...(hasBody && req.body ? { duplex: 'half' } : {}),
    };
    return handler(new Request(out, init));
  };
}
