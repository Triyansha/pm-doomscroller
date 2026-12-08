// robots.txt checks (RFC 9309) for extraction and the embed policy: fetched once per host per run.
import robotsParser from 'robots-parser';
import type { RunCtx } from '../run.js';
import { safeFetch, UnsafeUrlError } from '../http.js';
import { FEED_UA, ROBOTS_UA_TOKEN } from '../ua.js';

export { ROBOTS_UA_TOKEN };
/** RFC 9309 asks crawlers to parse at least 500 KiB; a larger file counts as unreachable. */
const ROBOTS_MAX_BYTES = 512 * 1024;

/** What a robots check needs of the run; Task 21 calls it at submission time with no run. */
export type RobotsCtx = Pick<RunCtx, 'runId' | 'fetcher' | 'lookup' | 'log'>;

type Robots = { allows: (url: string) => boolean };
const ALLOW_ALL: Robots = { allows: () => true };
const DISALLOW_ALL: Robots = { allows: () => false };

/** robots.txt per origin, for the current run only (fetched once per host per run). */
let robotsCache: { runId: string; byOrigin: Map<string, Promise<Robots>> } | null = null;

async function loadRobots(ctx: RobotsCtx, origin: string): Promise<Robots> {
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
export async function robotsAllows(ctx: RobotsCtx, url: string): Promise<boolean> {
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
