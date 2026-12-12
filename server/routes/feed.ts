// GET /api/feed?since=<iso>: published stories, newest first. The owner's private (PDF) stories are
// included for the owner only; a beta tester never sees them. `viewer` tells the app who is signed in.
import { and, desc, eq, gt, sql } from 'drizzle-orm';
import { requireUser } from '../auth.js';
import { items, sources, stories } from '../db/schema.js';
import { error, json, withDeps, type Deps } from '../http.js';
import { staleBanner } from '../health.js';
import { collectIfEnded } from '../run.js';
import { nextRunAt } from '../../shared/schedule.js';
import type { Story } from '../../shared/schema.js';

/** Not an owner's private story (json.private): what a beta tester may see. */
export const publicOnly = sql`coalesce((${stories.json}->>'private')::boolean, false) = false`;

/**
 * Which feed filter a story belongs to (owner, 2026-12-12): 'company' when its source is a company's
 * own blog, newsroom or engineering blog; 'blog' for newsletters, essays, VC and strategy writing.
 */
export type Lane = 'company' | 'blog';
const laneSql = sql<Lane>`case when ${sources.kind} = 'company' or ${sources.category} = 'company-engineering-and-product-blogs' then 'company' else 'blog' end`;

export interface FeedResponse {
  stories: Story[];
  /** story id -> Lane; stories without a source row (bundled, PDFs) are 'blog'. */
  lanes: Record<string, Lane>;
  nextRun: string;
  stale?: string; // staleBanner (server/health.ts), absent when the latest slot published
  viewer: { role: 'owner' | 'tester'; name?: string };
}

export function makeFeed(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  return async function GET(req: Request): Promise<Response> {
    const auth = await requireUser(req, deps.getDb, deps.now());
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
      .select({ json: stories.json, lane: laneSql })
      .from(stories)
      .leftJoin(items, eq(items.id, stories.itemId))
      .leftJoin(sources, eq(sources.id, items.sourceId))
      .where(and(eq(stories.status, 'published'), since ? gt(stories.publishedAt, since) : undefined, auth.role === 'tester' ? publicOnly : undefined))
      .orderBy(sql`${stories.publishedAt} DESC NULLS LAST`, desc(stories.id));
    const stale = await staleBanner(deps.getDb(), deps.now()).catch((e: unknown) => {
      console.error('feed: staleBanner failed', e);
      return undefined;
    });
    const viewer = auth.role === 'tester' ? { role: 'tester' as const, name: auth.name } : { role: 'owner' as const };
    const lanes: Record<string, Lane> = {};
    for (const r of rows) lanes[r.json.id] = r.lane ?? 'blog';
    const body: FeedResponse = { stories: rows.map((r) => r.json), lanes, nextRun: nextRunAt(deps.now()), viewer, ...(stale ? { stale } : {}) };
    return json(body);
  };
}

export const GET = makeFeed();
