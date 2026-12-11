// GET /api/company/:slug/timeline: everything the library holds on one company (PRD-v2 C2, TD §4.10),
// oldest first, undated last: published stories (subject, mention or publisher; a private PDF story
// only when the company is its subject), plus items (decision, coverage, article) whose company_slugs
// hold it. Duplicates, near-duplicates and skipped (rejected) items are left out. Deduped by
// normalised URL: a story replaces the item node of its own source.
import { and, eq, notInArray, or, sql } from 'drizzle-orm';
import { requireUser } from '../../auth.js';
import { items, sources, stories } from '../../db/schema.js';
import { error, json, withDeps, type Deps } from '../../http.js';
import { normalizeUrl } from '../../../shared/url.js';
import type { TimelineNode } from '../../../shared/timeline.js';

export type { TimelineNode };

const HIDDEN = ['duplicate', 'near_duplicate', 'skipped', 'rejected'];
const day = (d: Date | string | null | undefined) => {
  if (!d) return null;
  const t = new Date(d);
  return Number.isNaN(t.getTime()) ? null : t.toISOString().slice(0, 10);
};

/** The router passes the path param as ?slug=; fall back to the segment before /timeline. */
function slugOf(req: Request): string {
  const url = new URL(req.url);
  const parts = url.pathname.split('/').filter(Boolean);
  return url.searchParams.get('slug') ?? decodeURIComponent(parts[parts.length - 2] ?? '');
}

export function makeTimeline(d: Partial<Deps> = {}) {
  const deps = withDeps(d);
  return async function GET(req: Request): Promise<Response> {
    const auth = await requireUser(req, deps.getDb, deps.now());
    if (auth instanceof Response) return auth;
    const slug = slugOf(req);
    if (!slug) return error(400, 'missing company slug');
    const db = deps.getDb();
    const has = (path: string) => sql`${stories.json}->${sql.raw(`'${path}'`)} @> ${JSON.stringify([slug])}::jsonb`;
    const storyRows = await db
      .select({ json: stories.json })
      .from(stories)
      .where(and(eq(stories.status, 'published'), or(has('subjects'), has('mentions'), sql`${stories.json}->'source'->>'publisherSlug' = ${slug}`)));
    const itemRows = await db
      .select({
        kind: items.kind, url: items.url, normalizedUrl: items.normalizedUrl, title: items.title, publishedAt: items.publishedAt,
        sourceName: sources.name, embedPolicy: sources.embedPolicy,
      })
      .from(items)
      .innerJoin(sources, eq(items.sourceId, sources.id))
      .where(and(sql`${items.companySlugs} @> ARRAY[${slug}]::text[]`, notInArray(items.status, HIDDEN), notInArray(items.kind, ['pdf']), notInArray(items.origin, ['pdf'])));

    const seen = new Set<string>();
    const nodes: TimelineNode[] = [];
    for (const { json: st } of storyRows) {
      // a private PDF story is the owner's own and shows only under its subject
      // (and a beta tester never sees it)
      if (st.private && (auth.role === 'tester' || !st.subjects.includes(slug))) continue;
      seen.add(normalizeUrl(st.source.url) ?? st.source.url);
      nodes.push({ date: day(st.source.date), title: st.slides[0]?.h ?? st.source.title, publisher: st.source.publisher, kind: 'story', url: st.source.url, storyId: st.id });
    }
    for (const r of itemRows) {
      const key = r.normalizedUrl || r.url;
      if (seen.has(key)) continue;
      seen.add(key);
      nodes.push({
        date: day(r.publishedAt), title: r.title, publisher: r.sourceName,
        kind: r.kind as TimelineNode['kind'], url: r.url, embedPolicy: r.embedPolicy as TimelineNode['embedPolicy'],
      });
    }
    nodes.sort((a, b) => (a.date === b.date ? a.title.localeCompare(b.title) : a.date === null ? 1 : b.date === null ? -1 : a.date.localeCompare(b.date)));
    return json(nodes);
  };
}

export const GET = makeTimeline();
