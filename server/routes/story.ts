// GET /api/story/:id: one published story by its Story.id.
import { and, eq, sql } from 'drizzle-orm';
import { requireUser } from '../auth.js';
import { publicOnly } from './feed.js';
import { stories } from '../db/schema.js';
import { error, json, withDeps, type Deps } from '../http.js';

/** The router (server/router.ts) passes path params as ?id=; fall back to the last path segment. */
function storyId(req: Request): string {
  const url = new URL(req.url);
  return url.searchParams.get('id') ?? decodeURIComponent(url.pathname.split('/').filter(Boolean).pop() ?? '');
}

export function makeStory(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  return async function GET(req: Request): Promise<Response> {
    const auth = await requireUser(req, deps.getDb, deps.now());
    if (auth instanceof Response) return auth;
    const id = storyId(req);
    if (!id) return error(400, 'missing story id');
    const [row] = await deps
      .getDb()
      .select({ json: stories.json })
      .from(stories)
      .where(and(eq(stories.status, 'published'), eq(sql`${stories.json}->>'id'`, id), auth.role === 'tester' ? publicOnly : undefined))
      .limit(1);
    return row ? json(row.json) : error(404, 'story not found');
  };
}

export const GET = makeStory();
