// GET /api/reel/pending: reels waiting for their voice (owner, 2026-12-20). Bearer AUDIT_SECRET only (the
// reel voice worker, .github/workflows/reel-voice.yml and tools/reel-voice.py). Published, non-private
// stories whose json.reel has no audio yet, oldest publish first. Returns { reels: [{ id, reel }] }.
import { and, asc, eq, sql } from 'drizzle-orm';
import { requireAudit } from '../../auth.js';
import { stories } from '../../db/schema.js';
import { json, withDeps, type Deps } from '../../http.js';
import { publicOnly } from '../feed.js';
import type { Reel } from '../../../shared/reel.js';

export interface ReelPendingResponse {
  reels: { id: string; reel: Reel }[];
}

export const REEL_PENDING_LIMIT = 40;

export function makeReelPending(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  return async function GET(req: Request): Promise<Response> {
    const auth = requireAudit(req);
    if (auth !== true) return auth;
    const rows = await deps
      .getDb()
      .select({ json: stories.json })
      .from(stories)
      .where(and(
        eq(stories.status, 'published'),
        publicOnly,
        sql`${stories.json}->'reel' is not null`,
        sql`${stories.json}->'reel'->'audio' is null`,
      ))
      .orderBy(asc(stories.publishedAt), asc(stories.id))
      .limit(REEL_PENDING_LIMIT);
    const body: ReelPendingResponse = { reels: rows.map((r) => ({ id: r.json.id, reel: r.json.reel! })) };
    return json(body);
  };
}

export const GET = makeReelPending();
