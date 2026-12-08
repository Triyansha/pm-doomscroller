// GET /api/feed?since=<iso>: published stories (the owner's private ones included), newest first.
import { and, desc, eq, gt, sql } from 'drizzle-orm';
import { requireOwner } from '../server/auth.js';
import { stories } from '../server/db/schema.js';
import { error, json, withDeps, type Deps } from '../server/http.js';
import { collectIfEnded } from '../server/run.js';
import { nextRunAt } from '../shared/schedule.js';
import type { Story } from '../shared/schema.js';

export interface FeedResponse {
  stories: Story[];
  nextRun: string;
  stale?: string; // Task 20
}

/** How long the feed waits on an opportunistic batch collect before answering anyway. */
export const COLLECT_CAP_MS = 2_000;

export function makeFeed(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  return async function GET(req: Request): Promise<Response> {
    const auth = await requireOwner(req);
    if (auth instanceof Response) return auth;
    const sinceRaw = new URL(req.url).searchParams.get('since');
    const since = sinceRaw ? new Date(sinceRaw) : null;
    if (sinceRaw && Number.isNaN(since!.getTime())) return error(400, 'since must be an ISO date');
    // TD §3.3: opening the app collects an ended batch. Capped so the feed never waits long; the
    // collect keeps going in the background (see report: move to waitUntil on Vercel).
    const collect = collectIfEnded({ db: deps.getDb(), getLlm: deps.getLlm, fetcher: deps.fetcher, now: deps.now() }).catch(
      (e: unknown) => console.error('feed: collectIfEnded failed', e),
    );
    await Promise.race([collect, deps.sleep(COLLECT_CAP_MS)]);
    const rows = await deps
      .getDb()
      .select({ json: stories.json })
      .from(stories)
      .where(and(eq(stories.status, 'published'), since ? gt(stories.publishedAt, since) : undefined))
      .orderBy(sql`${stories.publishedAt} DESC NULLS LAST`, desc(stories.id));
    const body: FeedResponse = { stories: rows.map((r) => r.json), nextRun: nextRunAt(deps.now()) };
    return json(body);
  };
}

export const GET = makeFeed();
