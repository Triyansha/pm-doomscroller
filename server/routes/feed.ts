// GET /api/feed: published stories, newest first. The owner's private (PDF) stories are included for
// the owner only; a beta tester never sees them. `viewer` tells the app who is signed in.
//
// Shapes (owner, 2026-12-15: the full feed was ~10.5 MB per open and used up the database's
// monthly transfer, so the app now caches stories on the device and fetches only what changed):
//   /api/feed                 every story, plus `index`
//   /api/feed?index=1         no stories: only `index`, one {id, lane, v} per story, newest first.
//                             `v` is a short hash of the story JSON (computed in the database), so an
//                             edited story (requiz, a deleted PDF's source note) is re-fetched and a
//                             retired one dropped from the device cache.
//   /api/feed?ids=a,b,c       just those stories (the ones the device lacks or holds an old copy of)
//   /api/feed?since=<iso>     stories published after `since` (the app's 15 s poll)
import { and, desc, eq, gt, inArray, sql } from 'drizzle-orm';
import { requireUser } from '../auth.js';
import { items, sources, stories } from '../db/schema.js';
import { error, json, withDeps, type Deps } from '../http.js';
import { staleBanner } from '../health.js';
import { collectIfEnded } from '../run.js';
import { nextRunAt } from '../../shared/schedule.js';
import type { Story } from '../../shared/schema.js';
import { RESEARCH_CATEGORY } from '../../shared/research.js';
import { shortTick } from '../short.js';
import { reelTick } from '../reel.js';

/** Not an owner's private story (json.private): what a beta tester may see. */
export const publicOnly = sql`coalesce((${stories.json}->>'private')::boolean, false) = false`;

/**
 * Which feed filter a story belongs to (owner, 2026-12-12): 'company' when its source is a company's
 * own blog, newsroom or engineering blog; 'research' when its source is the research-papers source
 * (owner, 2026-12-15); 'blog' for newsletters, essays, VC and strategy writing.
 */
export type Lane = 'company' | 'blog' | 'research';
const laneSql = sql<Lane>`case when ${sources.category} = ${RESEARCH_CATEGORY} then 'research' when ${sources.kind} = 'company' or ${sources.category} = 'company-engineering-and-product-blogs' then 'company' else 'blog' end`;
/** A short fingerprint of the story JSON. */
const versionSql = sql<string>`left(md5(${stories.json}::text), 12)`;

/** Most ids one ?ids= request may name. */
export const MAX_IDS = 100;

export interface FeedIndexEntry {
  id: string;
  lane: Lane;
  v: string;
}

export interface FeedResponse {
  stories: Story[];
  /** story id -> Lane; stories without a source row (bundled, PDFs) are 'blog'. */
  lanes: Record<string, Lane>;
  /** Every visible story, newest first (the full feed and ?index=1 only). */
  index?: FeedIndexEntry[];
  nextRun: string;
  stale?: string; // staleBanner (server/health.ts), absent when the latest slot published
  viewer: { role: 'owner' | 'tester'; name?: string };
}

export function makeFeed(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  return async function GET(req: Request): Promise<Response> {
    const auth = await requireUser(req, deps.getDb, deps.now());
    if (auth instanceof Response) return auth;
    const params = new URL(req.url).searchParams;
    const sinceRaw = params.get('since');
    const since = sinceRaw ? new Date(sinceRaw) : null;
    if (sinceRaw && Number.isNaN(since!.getTime())) return error(400, 'since must be an ISO date');
    const indexOnly = params.get('index') === '1';
    const idsRaw = params.get('ids');
    const ids = idsRaw === null ? null : [...new Set(idsRaw.split(',').map((s) => s.trim()).filter(Boolean))];
    if (ids && (!ids.length || ids.length > MAX_IDS)) return error(400, `ids must name 1 to ${MAX_IDS} stories`);
    // TD §3.3: opening the app collects an ended batch, in the background after the response.
    deps.waitUntil(
      collectIfEnded({ db: deps.getDb(), getLlm: deps.getLlm, fetcher: deps.fetcher, now: deps.now(), waitUntil: deps.waitUntil }).catch((e: unknown) =>
        console.error('feed: collectIfEnded failed', e),
      )
        .then(() => shortTick({ db: deps.getDb(), getLlm: deps.getLlm, now: deps.now() }))
        .then(() => reelTick({ db: deps.getDb(), getLlm: deps.getLlm, now: deps.now() })),
    );
    const where = and(
      eq(stories.status, 'published'),
      since ? gt(stories.publishedAt, since) : undefined,
      ids ? inArray(sql<string>`${stories.json}->>'id'`, ids) : undefined,
      auth.role === 'tester' ? publicOnly : undefined,
    );
    const withIndex = indexOnly || (!since && !ids);
    const index: FeedIndexEntry[] | undefined = withIndex
      ? (
          await deps
            .getDb()
            .select({ id: sql<string>`${stories.json}->>'id'`, lane: laneSql, v: versionSql })
            .from(stories)
            .leftJoin(items, eq(items.id, stories.itemId))
            .leftJoin(sources, eq(sources.id, items.sourceId))
            .where(where)
            .orderBy(sql`${stories.publishedAt} DESC NULLS LAST`, desc(stories.id))
        ).map((r) => ({ id: r.id, lane: r.lane ?? 'blog', v: r.v }))
      : undefined;
    const rows = indexOnly
      ? []
      : await deps
          .getDb()
          .select({ json: stories.json, lane: laneSql })
          .from(stories)
          .leftJoin(items, eq(items.id, stories.itemId))
          .leftJoin(sources, eq(sources.id, items.sourceId))
          .where(where)
          .orderBy(sql`${stories.publishedAt} DESC NULLS LAST`, desc(stories.id));
    const stale = await staleBanner(deps.getDb(), deps.now()).catch((e: unknown) => {
      console.error('feed: staleBanner failed', e);
      return undefined;
    });
    const viewer = auth.role === 'tester' ? { role: 'tester' as const, name: auth.name } : { role: 'owner' as const };
    const lanes: Record<string, Lane> = {};
    for (const r of rows) lanes[r.json.id] = r.lane ?? 'blog';
    if (index) for (const e of index) lanes[e.id] = e.lane;
    const body: FeedResponse = {
      stories: rows.map((r) => r.json),
      lanes,
      ...(index ? { index } : {}),
      nextRun: nextRunAt(deps.now()),
      viewer,
      ...(stale ? { stale } : {}),
    };
    return json(body);
  };
}

export const GET = makeFeed();
