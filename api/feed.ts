// GET /api/feed?since=<iso>: published stories (the owner's private ones included), newest first.
import { and, desc, eq, gt, sql } from 'drizzle-orm';
import { requireOwner } from '../server/auth.js';
import { stories } from '../server/db/schema.js';
import { error, json, withDeps, type Deps } from '../server/http.js';
import { staleBanner } from '../server/health.js';
import { collectIfEnded } from '../server/run.js';
import { nextRunAt } from '../shared/schedule.js';
import type { Story } from '../shared/schema.js';

export interface FeedResponse {
  stories: Story[];
  nextRun: string;
  stale?: string; // staleBanner (server/health.ts), absent when the latest slot published
}

export function makeFeed(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  return async function GET(req: Request): Promise<Response> {
    const auth = await requireOwner(req);
    if (auth instanceof Response) return auth;
    const sinceRaw = new URL(req.url).searchParams.get('since');
    const since = sinceRaw ? new Date(sinceRaw) : null;
    if (sinceRaw && Number.isNaN(since!.getTime())) return error(400, 'since must be an ISO date');
    // TD §3.3: opening the app collects an ended batch, in the background after the response.
    deps.waitUntil(
      collectIfEnded({ db: deps.getDb(), getLlm: deps.getLlm, fetcher: deps.fetcher, now: deps.now(), waitUntil: deps.waitUntil }).catch((e: unknown) =>
        console.error('feed: collectIfEnded failed', e),
      ),
    );
    const rows = await deps
      .getDb()
      .select({ json: stories.json })
      .from(stories)
      .where(and(eq(stories.status, 'published'), since ? gt(stories.publishedAt, since) : undefined))
      .orderBy(sql`${stories.publishedAt} DESC NULLS LAST`, desc(stories.id));
    const stale = await staleBanner(deps.getDb(), deps.now()).catch((e: unknown) => {
      console.error('feed: staleBanner failed', e);
      return undefined;
    });
    const body: FeedResponse = { stories: rows.map((r) => r.json), nextRun: nextRunAt(deps.now()), ...(stale ? { stale } : {}) };
    return json(body);
  };
}

export const GET = makeFeed();
