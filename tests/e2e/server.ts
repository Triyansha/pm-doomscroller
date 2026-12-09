// Local stand-in for the deployed app, for the PDF e2e (tests/e2e/pdf.spec.ts, Task 25).
//
// Why not `vercel dev`: it needs a Vercel login and a linked project, which CI does not have.
// This server runs the SAME request path instead: server/router.ts's makeRouter (path matching,
// params, 404/405) over the real handler factories, with the production deps swapped for test
// ones:
//   - pglite (in-memory Postgres with every migration) for the database;
//   - the in-memory Blob store (tests/helpers/blob.ts) for Vercel Blob;
//   - LLM_FAKE=1, so the PDF job writes server/pdf/fake-story.json (no network, no cost);
//   - CRON_SECRET, so a step re-triggers the next one over HTTP on this server (kickStep), with
//     sleeps capped so the 20 s batch poll takes a moment.
// The browser cannot reach Vercel Blob, so the one thing it does differently is the file upload:
// the e2e bundle (built with PMDS_E2E=1) calls window.__pmdsUpload, which the spec points at
// PUT /__e2e/blob/<pathname> here, writing to the same in-memory store the handlers read.
// The upload TOKEN request still goes through the real POST /api/pdf handshake (handleUpload).
//
// It also serves the built app (prototype/dist-e2e) with an index.html fallback.
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { makeRouter, ROUTES, type Route } from '../../server/router';
import { makeFeed } from '../../server/routes/feed';
import { makeUnlock } from '../../server/routes/unlock';
import { makeState } from '../../server/routes/state';
import { makeEvents } from '../../server/routes/events';
import { makeSubmissions } from '../../server/routes/submissions';
import { makeStory } from '../../server/routes/story';
import { makePdf, makePdfList } from '../../server/routes/pdf/index';
import { makePdfDelete, makePdfHead } from '../../server/routes/pdf/hash';
import { makePdfRetry } from '../../server/routes/pdf/retry';
import { makePdfStep } from '../../server/routes/pdf/step';
import type { PdfDeps } from '../../server/pdf/deps';
import type { Llm } from '../../server/llm';
import { makeTestDb } from '../helpers/db';
import { memoryBlobStore } from '../helpers/blob';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain',
};

/** The handler factories this test overrides, by route pattern. Every pattern must exist in ROUTES. */
function overrides(deps: PdfDeps): Record<string, Route['load']> {
  return {
    '/api/feed': async () => ({ GET: makeFeed(deps) }),
    '/api/unlock': async () => ({ GET: makeUnlock(deps) }),
    '/api/state': async () => ({ GET: makeState(deps) }),
    '/api/events': async () => ({ POST: makeEvents(deps) }),
    '/api/submissions': async () => ({ GET: makeSubmissions(deps) }),
    '/api/story/:id': async () => ({ GET: makeStory(deps) }),
    '/api/pdf': async () => ({ GET: makePdfList(deps), POST: makePdf(deps) }),
    '/api/pdf/:hash': async () => ({ HEAD: makePdfHead(deps), DELETE: makePdfDelete(deps) }),
    '/api/pdf/:hash/retry': async () => ({ POST: makePdfRetry(deps) }),
    '/api/pdf/jobs/:id/step': async () => ({ POST: makePdfStep(deps) }),
  };
}

function toRequest(req: IncomingMessage, origin: string): Request {
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (Array.isArray(v)) v.forEach((x) => headers.append(k, x));
    else if (v !== undefined) headers.set(k, v);
  }
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  return new Request(new URL(req.url ?? '/', origin), {
    method: req.method,
    headers,
    ...(hasBody ? { body: Readable.toWeb(req) as ReadableStream, duplex: 'half' } : {}),
  } as RequestInit);
}

async function readBody(req: IncomingMessage): Promise<Uint8Array> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return new Uint8Array(Buffer.concat(chunks));
}

export interface E2eServer {
  url: string;
  blob: ReturnType<typeof memoryBlobStore>;
  close: () => Promise<void>;
}

export async function startServer(o: { dist: string; port?: number }): Promise<E2eServer> {
  const db = await makeTestDb();
  const blob = memoryBlobStore();
  const pending = new Set<Promise<unknown>>();
  const deps: PdfDeps = {
    getDb: () => db,
    blob,
    log: () => {},
    now: () => new Date(),
    sleep: (ms) => new Promise((r) => setTimeout(r, Math.min(ms, 250))),
    getLlm: (): Llm => {
      throw new Error('no real model in the e2e (LLM_FAKE=1 is the PDF job model)');
    },
    fetcher: (...a) => fetch(...a),
    waitUntil: (p) => {
      const q = p.catch((e: unknown) => console.error('e2e waitUntil:', e)).finally(() => pending.delete(q));
      pending.add(q);
    },
  };
  const table = overrides(deps);
  for (const pattern of Object.keys(table)) {
    if (!ROUTES.some((r) => r.pattern === pattern)) throw new Error(`e2e server overrides ${pattern}, which server/router.ts no longer routes`);
  }
  const route = makeRouter(ROUTES.map((r) => (table[r.pattern] ? { ...r, load: table[r.pattern]! } : r)));
  const dist = resolve(o.dist);

  let origin = '';
  const server: Server = createServer(async (req, res) => {
    try {
      const path = new URL(req.url ?? '/', origin).pathname;
      if (path.startsWith('/__e2e/blob/') && req.method === 'PUT') {
        const pathname = decodeURIComponent(path.slice('/__e2e/blob/'.length));
        const r = await blob.put(pathname, await readBody(req));
        res.writeHead(r.existed ? 409 : 200, { 'content-type': 'application/json' }).end(JSON.stringify({ pathname }));
        return;
      }
      if (path.startsWith('/api/')) {
        const out = await route(toRequest(req, origin));
        const headers: Record<string, string | string[]> = {};
        out.headers.forEach((v, k) => { if (k !== 'set-cookie') headers[k] = v; });
        const cookies = out.headers.getSetCookie();
        if (cookies.length) headers['set-cookie'] = cookies;
        res.writeHead(out.status, headers);
        res.end(req.method === 'HEAD' ? undefined : Buffer.from(await out.arrayBuffer()));
        return;
      }
      let file = normalize(join(dist, decodeURIComponent(path)));
      if (!file.startsWith(dist)) return void res.writeHead(403).end();
      const st = await stat(file).catch(() => null);
      if (!st || st.isDirectory()) file = join(dist, 'index.html');
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
      res.end(await readFile(file));
    } catch (e) {
      console.error('e2e server:', e);
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'e2e server error' }));
    }
  });
  await new Promise<void>((r) => server.listen(o.port ?? 0, r));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  // localhost (not 127.0.0.1): Chrome treats it as a secure context, so the owner cookie's Secure flag holds.
  origin = `http://localhost:${port}`;
  return {
    url: origin,
    blob,
    close: async () => {
      await Promise.allSettled([...pending]);
      server.closeAllConnections();
      await new Promise<void>((r) => server.close(() => r()));
    },
  };
}
