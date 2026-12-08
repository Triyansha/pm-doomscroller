// Response helpers and the dependency pattern shared by every route handler.
//
// Handler pattern (later tasks copy this): each server/routes/<route>.ts exports a factory
// `makeX(deps: Partial<Deps> = {})` that returns the Web-standard handler, plus
// `export const GET = makeX()` (or POST), and is listed in ROUTES in server/router.ts (the one
// Vercel function, api/router.ts, dispatches to it; never add files under api/). Tests call `makeX({ getDb: () => testDb })`
// with a `new Request(...)`; production uses the defaults below. Secrets come from process.env
// (tests use vi.stubEnv).
import { lookup as dnsLookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { waitUntil } from '@vercel/functions';
import { getDb, type Db } from './db/client.js';
import type { Llm } from './llm.js';
import { readCappedBytes } from './pipeline/fetch.js';

export interface Deps {
  getDb: () => Db;
  sleep: (ms: number) => Promise<void>;
  now: () => Date;
  /** Called only by handlers that need the model; throws when ANTHROPIC_API_KEY is missing. */
  getLlm: () => Llm;
  fetcher: typeof fetch;
  /** Keeps background work alive after the response is sent (Vercel); tests capture the promise. */
  waitUntil: (p: Promise<unknown>) => void;
}

let llm: Llm | undefined;
/**
 * The real model. The key is checked at once (callers rely on the throw), but the Anthropic SDK
 * is imported only on the first call, so routes that never use the model never load it.
 */
function getLlm(): Llm {
  if (llm) return llm;
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('ANTHROPIC_API_KEY is not set');
  let real: Promise<Llm> | undefined;
  const load = () => (real ??= import('./llm.js').then((m) => m.anthropicLlm(key)));
  return (llm = {
    create: async (p) => (await load()).create(p),
    submitBatch: async (r) => (await load()).submitBatch(r),
    batchStatus: async (id) => (await load()).batchStatus(id),
    batchResults: async (id) => (await load()).batchResults(id),
  });
}

export const defaultDeps: Deps = {
  getDb,
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  now: () => new Date(),
  getLlm,
  fetcher: (...a) => fetch(...a),
  waitUntil,
};

export const withDeps = (d: Partial<Deps> = {}): Deps => ({ ...defaultDeps, ...d });

export function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  if (!headers.has('content-type')) headers.set('content-type', 'application/json; charset=utf-8');
  if (!headers.has('cache-control')) headers.set('cache-control', 'no-store');
  return new Response(JSON.stringify(data), { ...init, headers });
}

export function error(status: number, message: string): Response {
  return json({ error: message }, { status });
}

// ---------------------------------------------------------------------------------------------
// safeFetch: server-side fetch of untrusted URLs (TD §13, SSRF). Used for article pages and
// robots.txt in extraction (Task 14), pasted URLs (Task 21) and the reader (Task 26).
//
//  - http(s) only; any other scheme, or an unparseable URL, is refused.
//  - The host is resolved with dns.lookup({ all: true }) (injectable as `lookup`) and the request
//    is refused if ANY resolved address is blocked (isBlockedAddress). IP literals skip DNS; the
//    WHATWG URL parser has already normalised forms like `http://2130706433/` and `0x7f.1`.
//  - Redirects are followed by hand (`redirect: 'manual'`), at most 5, and every hop is
//    re-validated (scheme and addresses) before it is requested. Credentials are dropped when a
//    redirect leaves the origin; 303 (and 301/302 after a POST) become GET without a body.
//  - One 10 s deadline covers every hop and the body; the body is capped at 5 MB
//    (readCappedBytes from the fetch step) and returned buffered in a new Response whose `url` is
//    the final URL.
//
// Known limit (DNS rebinding / TOCTOU): we resolve the name, then hand the URL to fetch, which
// resolves it again. A hostile DNS server with a zero TTL can answer the check with a public
// address and the connection with a private one. Pinning (connect to the checked IP and send the
// original Host/SNI) needs a custom undici dispatcher; Node's global fetch only takes one from
// the undici copy it bundles, which differs between the local and CI Node versions, and the
// injected `fetcher` (tests, RunCtx) would bypass it anyway. So the check is not pinned. The
// exposure is limited: responses go only to the owner, the body is capped, and Vercel functions
// have no cloud metadata endpoint or private network to reach.

export type LookupFn = (hostname: string) => Promise<{ address: string; family: number }[]>;
export type SafeFetchInit = RequestInit & {
  /** Defaults to the global fetch. */
  fetcher?: typeof fetch;
  /** DNS resolver; defaults to dns.lookup(host, { all: true }). Tests inject a fake. */
  lookup?: LookupFn;
  timeoutMs?: number;
  maxBytes?: number;
};

export const SAFE_FETCH_TIMEOUT_MS = 10_000;
export const SAFE_FETCH_MAX_BYTES = 5 * 1024 * 1024;
export const SAFE_FETCH_MAX_REDIRECTS = 5;

/** A URL safeFetch will not request (scheme, blocked address, too many redirects). */
export class UnsafeUrlError extends Error {
  override name = 'UnsafeUrlError';
}

const defaultLookup: LookupFn = (host) => dnsLookup(host, { all: true, verbatim: true });

const v4 = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8], // "this network", includes the unspecified 0.0.0.0
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // CGNAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local (cloud metadata)
  ['172.16.0.0', 12], // private
  ['192.0.0.0', 24], // IETF protocol assignments
  ['192.0.2.0', 24], // TEST-NET-1
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // TEST-NET-2
  ['203.0.113.0', 24], // TEST-NET-3
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved, includes broadcast 255.255.255.255
] as const) {
  v4.addSubnet(net, bits, 'ipv4');
}
// IPv6 ranges only: a BlockList that also holds ::ffff:0:0/96 matches every IPv4 address, so
// IPv4-mapped addresses are caught separately below.
const v6 = new BlockList();
for (const [net, bits] of [
  ['::', 96], // unspecified ::, loopback ::1, deprecated IPv4-compatible ::a.b.c.d
  ['64:ff9b::', 96], // NAT64 (can reach any IPv4, private included)
  ['64:ff9b:1::', 48], // local-use NAT64
  ['100::', 64], // discard
  ['2001::', 32], // Teredo
  ['2001:db8::', 32], // documentation
  ['2002::', 16], // 6to4 (embeds any IPv4)
  ['fc00::', 7], // unique local (ULA)
  ['fe80::', 10], // link-local
  ['fec0::', 10], // deprecated site-local
  ['ff00::', 8], // multicast
] as const) {
  v6.addSubnet(net, bits, 'ipv6');
}

/**
 * True when `ip` must not be fetched: private, loopback, link-local, CGNAT, unspecified,
 * multicast, reserved or documentation ranges, IPv6 ULA / link-local / NAT64 / 6to4 / Teredo, and
 * every IPv4-mapped IPv6 address (::ffff:0:0/96). Anything that isn't an IP is blocked too.
 */
export function isBlockedAddress(ip: string): boolean {
  const bare = ip.replace(/^\[|\]$/g, '').replace(/%.*$/, ''); // brackets, IPv6 zone id
  const fam = isIP(bare);
  if (fam === 4) return v4.check(bare, 'ipv4');
  if (fam !== 6) return true;
  // Canonical form via the URL parser: ::ffff:127.0.0.1 → ::ffff:7f00:1.
  const canon = new URL(`http://[${bare}]/`).hostname.slice(1, -1).toLowerCase();
  if (/^::ffff:[0-9a-f]{1,4}:[0-9a-f]{1,4}$/.test(canon)) return true;
  return v6.check(canon, 'ipv6');
}

/** Throws UnsafeUrlError unless `u` is http(s) and every address its host resolves to is public. */
async function assertSafeTarget(u: URL, lookup: LookupFn): Promise<void> {
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new UnsafeUrlError(`http(s) only: ${u.protocol}`);
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const addrs = isIP(host) ? [host] : (await lookup(host)).map((a) => a.address);
  if (!addrs.length) throw new UnsafeUrlError(`${host} did not resolve`);
  const bad = addrs.find(isBlockedAddress);
  if (bad) throw new UnsafeUrlError(`blocked address ${bad} for ${host}`);
}

const REDIRECTS = new Set([301, 302, 303, 307, 308]);

/** Fetches an untrusted URL under the SSRF rules above. Throws UnsafeUrlError, a timeout or a size error. */
export async function safeFetch(url: string, init: SafeFetchInit = {}): Promise<Response> {
  const {
    fetcher = (...a) => fetch(...a),
    lookup = defaultLookup,
    timeoutMs = SAFE_FETCH_TIMEOUT_MS,
    maxBytes = SAFE_FETCH_MAX_BYTES,
    signal: outer,
    ...req
  } = init;
  let current: URL;
  try {
    current = new URL(url);
  } catch {
    throw new UnsafeUrlError(`invalid URL: ${url.slice(0, 200)}`);
  }
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(new Error(`timed out after ${timeoutMs} ms`)), timeoutMs);
  const onOuter = () => ac.abort(outer?.reason);
  outer?.addEventListener('abort', onOuter, { once: true });
  const deadline = new Promise<never>((_, reject) =>
    ac.signal.addEventListener('abort', () => reject(ac.signal.reason), { once: true }),
  );
  deadline.catch(() => {}); // only observed through the races below
  const race = <T>(p: Promise<T>) => Promise.race([p, deadline]);

  try {
    let method = (req.method ?? 'GET').toUpperCase();
    let body = req.body;
    let headers = new Headers(req.headers);
    for (let hop = 0; ; hop++) {
      await race(assertSafeTarget(current, lookup));
      const res = await race(fetcher(current.href, { ...req, method, body, headers, redirect: 'manual', signal: ac.signal }));
      const location = res.headers.get('location');
      if (REDIRECTS.has(res.status) && location) {
        await res.body?.cancel().catch(() => {});
        if (hop >= SAFE_FETCH_MAX_REDIRECTS) throw new UnsafeUrlError(`too many redirects (> ${SAFE_FETCH_MAX_REDIRECTS})`);
        let next: URL;
        try {
          next = new URL(location, current);
        } catch {
          throw new UnsafeUrlError(`invalid redirect location: ${location.slice(0, 200)}`);
        }
        if (res.status === 303 || ((res.status === 301 || res.status === 302) && method === 'POST')) {
          if (method !== 'HEAD') method = 'GET';
          body = undefined;
          headers.delete('content-type');
        }
        if (next.origin !== current.origin) {
          headers = new Headers(headers);
          for (const h of ['authorization', 'cookie', 'proxy-authorization']) headers.delete(h);
        }
        current = next;
        continue;
      }
      const bytes = await race(readCappedBytes(res, maxBytes));
      const out = new Response(res.status === 204 || res.status === 304 || method === 'HEAD' ? null : bytes, {
        status: res.status,
        statusText: res.statusText,
        headers: res.headers,
      });
      Object.defineProperty(out, 'url', { value: current.href });
      return out;
    }
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener('abort', onOuter);
  }
}
