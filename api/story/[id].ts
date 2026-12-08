// GET /api/story/:id: one published story by its Story.id.
import { and, eq, sql } from 'drizzle-orm';
import { requireOwner } from '../../server/auth.js';
import { stories } from '../../server/db/schema.js';
import { error, json, withDeps, type Deps } from '../../server/http.js';

/** Vercel passes dynamic segments as ?id=; fall back to the last path segment. */
function storyId(req: Request): string {
  const url = new URL(req.url);
  return url.searchParams.get('id') ?? decodeURIComponent(url.pathname.split('/').filter(Boolean).pop() ?? '');
}

export function makeStory(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  return async function GET(req: Request): Promise<Response> {
    const auth = await requireOwner(req);
    if (auth instanceof Response) return auth;
    const id = storyId(req);
    if (!id) return error(400, 'missing story id');
    const [row] = await deps
      .getDb()
      .select({ json: stories.json })
      .from(stories)
      .where(and(eq(stories.status, 'published'), eq(sql`${stories.json}->>'id'`, id)))
      .limit(1);
    return row ? json(row.json) : error(404, 'story not found');
  };
}

export const GET = makeStory();
