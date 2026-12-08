// Which publishing platform an item lives on, and robots.txt checks. Shared by extraction
// (extract.ts) and the embed policy (embed-policy.ts); research/embedding-permissions.md §2.
import robotsParser from 'robots-parser';
import type { sources } from '../db/schema.js';
import type { RunCtx } from '../run.js';
import { safeFetch, UnsafeUrlError } from '../http.js';
import { registrableDomain } from '../../shared/url.js';
import { FEED_UA } from './fetch.js';

export type Platform = 'substack' | 'medium' | 'stratechery' | 'company';
type Source = typeof sources.$inferSelect;
export type SourceHosts = Pick<Source, 'feedUrl' | 'domain' | 'homepageUrl'>;

/** Medium-hosted publications on their own domain that the URL shape alone may not reveal (library, 2026-12). */
export const KNOWN_MEDIUM_HOSTS = new Set(['netflixtechblog.com', 'booking.ai', 'eng.lyft.com']);

const hostOf = (u: string | null | undefined): string | null => {
  if (!u) return null;
  try {
    return new URL(u.includes('://') ? u : `https://${u}`).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
};
const pathOf = (u: string | null | undefined): string | null => {
  if (!u) return null;
  try {
    return new URL(u).pathname;
  } catch {
    return null;
  }
};

/**
 * The platform whose terms govern an item (TD §4.3, EP §2). Checked in this order, on the item
 * URL's host and the source's feed, homepage and domain hosts:
 *  1. `stratechery`: registrable domain stratechery.com.
 *  2. `substack`: registrable domain substack.com (e.g. andrewchen.substack.com).
 *  3. `medium`: registrable domain medium.com, or a host in KNOWN_MEDIUM_HOSTS (netflixtechblog.com,
 *     booking.ai, eng.lyft.com).
 *  4. `substack` on a custom domain (lennysnewsletter.com): the post path is `/p/<slug>` (Substack's
 *     only post URL shape) and the source's feed is Substack's `/feed` (no trailing slash; WordPress
 *     uses `/feed/`) or the source has no feed (a pasted link).
 *  5. `medium` on a custom domain: feed at `/feed` and the post path ends in Medium's 12-hex post id
 *     (`/some-title-1a2b3c4d5e6f`).
 *  6. otherwise `company` (company blogs, newsrooms, independent sites).
 * The feed's `<generator>` element isn't stored, so it isn't used. When a guess is wrong it errs
 * towards substack/medium, which only means fewer requests (RSS-only), never more.
 */
export function platformOf(source: SourceHosts, url: string): Platform {
  const hosts = [hostOf(url), hostOf(source.feedUrl), hostOf(source.homepageUrl), hostOf(source.domain)].filter(
    (h): h is string => !!h,
  );
  const regs = new Set(hosts.map((h) => registrableDomain(`https://${h}`)));
  if (regs.has('stratechery.com')) return 'stratechery';
  if (regs.has('substack.com')) return 'substack';
  if (regs.has('medium.com') || hosts.some((h) => KNOWN_MEDIUM_HOSTS.has(h))) return 'medium';
  const feedPath = pathOf(source.feedUrl);
  const path = pathOf(url) ?? '';
  if (/^\/p\/[^/]+\/?$/.test(path) && (feedPath === null || feedPath === '/feed')) return 'substack';
  if (feedPath === '/feed' && /-[0-9a-f]{12}\/?$/.test(path)) return 'medium';
  return 'company';
}

/** Our product token in robots.txt groups (the UA is FEED_UA). `*` groups apply when no group names it. */
export const ROBOTS_UA_TOKEN = 'PMDoomscroller';
/** RFC 9309 asks crawlers to parse at least 500 KiB; a larger file counts as unreachable. */
const ROBOTS_MAX_BYTES = 512 * 1024;

type Robots = { allows: (url: string) => boolean };
const ALLOW_ALL: Robots = { allows: () => true };
const DISALLOW_ALL: Robots = { allows: () => false };

/** robots.txt per origin, for the current run only (fetched once per host per run). */
let robotsCache: { runId: string; byOrigin: Map<string, Promise<Robots>> } | null = null;

async function loadRobots(ctx: RunCtx, origin: string): Promise<Robots> {
  const url = `${origin}/robots.txt`;
  try {
    const res = await safeFetch(url, {
      fetcher: ctx.fetcher,
      lookup: ctx.lookup,
      maxBytes: ROBOTS_MAX_BYTES,
      headers: { 'user-agent': FEED_UA, accept: 'text/plain, */*;q=0.5' },
    });
    // RFC 9309 §2.3.1: 4xx means no restrictions; 5xx or unreachable means disallow everything.
    if (res.status >= 400 && res.status < 500) return ALLOW_ALL;
    if (!res.ok) return DISALLOW_ALL;
    const robot = robotsParser(url, await res.text());
    return { allows: (u) => robot.isAllowed(u, ROBOTS_UA_TOKEN) === true };
  } catch (e) {
    if (!(e instanceof UnsafeUrlError)) await ctx.log(`robots.txt ${origin}: ${e instanceof Error ? e.message : String(e)}`);
    return DISALLOW_ALL;
  }
}

/**
 * True when robots.txt on the URL's origin lets ROBOTS_UA_TOKEN (or `*`) fetch the URL. Fetched
 * through safeFetch with the honest UA, cached in memory for the run; concurrent callers share
 * one request.
 */
export async function robotsAllows(ctx: RunCtx, url: string): Promise<boolean> {
  let origin: string;
  try {
    origin = new URL(url).origin;
  } catch {
    return false;
  }
  if (robotsCache?.runId !== ctx.runId) robotsCache = { runId: ctx.runId, byOrigin: new Map() };
  let p = robotsCache.byOrigin.get(origin);
  if (!p) {
    p = loadRobots(ctx, origin);
    robotsCache.byOrigin.set(origin, p);
  }
  return (await p).allows(url);
}
