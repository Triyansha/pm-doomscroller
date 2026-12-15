// Queues the owner's picked research papers (2026-12-15) for the next run, under one
// "Research papers" source so their stories land in the Research lane (server/routes/feed.ts) and are
// written as plain-language explainers (server/pipeline/prompt.ts RESEARCH_BLOCK).
//
//  1. Upserts the source: slug research-papers, kind publication, category research-papers,
//     origin user, inactive, no feed (nothing is polled; only the queued links become items).
//  2. Queues each URL as an article submission carrying that source's id. The run's fetch step
//     (server/pipeline/fetch.ts takeSubmissions) turns it into an item under that source, triage keeps
//     it whatever it scores, and select always takes submissions.
//
// Idempotent: a URL that is already an item or a live (queued or ingested) submission is skipped.
// The papers were found on alphasignal.ai's list; the links are each paper's own primary page.
//
// CLI: npx tsx --env-file=.env.tmp tools/add-research-papers.ts [--dry-run]   (needs DATABASE_URL)
import { pathToFileURL } from 'node:url';
import { and, eq, inArray } from 'drizzle-orm';
import { getDb, type Db } from '../server/db/client.js';
import { items, sources, submissions } from '../server/db/schema.js';
import { RESEARCH_CATEGORY } from '../shared/research.js';
import { normalizeUrl } from '../shared/url.js';

export const RESEARCH_SOURCE = {
  slug: 'research-papers',
  name: 'Research papers',
  kind: 'publication',
  category: RESEARCH_CATEGORY,
  origin: 'user',
  active: false,
  feedUrl: null,
} as const;

export const PAPERS: { url: string; note: string }[] = [
  {
    url: 'https://arxiv.org/html/2612.15804',
    note: 'LBNL: Module Map-Assisted Double Metric Learning for graph construction in GNN particle tracking (HL-LHC), ~7.6x faster',
  },
  { url: 'https://arxiv.org/html/2612.15734', note: 'NVIDIA: HealDA v2, AI data assimilation that beats ERA5 starts by ~3 h of lead time' },
  {
    url: 'https://arxiv.org/html/2612.15914',
    note: 'AstraZeneca + EPFL: human-AI coding agent, 13th of 100 in the OpenADMET PXR potency challenge',
  },
  { url: 'https://ai100.stanford.edu/reports/2026-report', note: 'Stanford AI100 third report (2026): AI Goes Mainstream' },
];

export type AddResult = { sourceId: string; queued: string[]; skipped: { url: string; why: string }[] };

export async function addResearchPapers(db: Db, papers = PAPERS, o: { dryRun?: boolean } = {}): Promise<AddResult> {
  let sourceId: string;
  if (o.dryRun) {
    const [s] = await db.select({ id: sources.id }).from(sources).where(eq(sources.slug, RESEARCH_SOURCE.slug));
    sourceId = s?.id ?? '(would be created)';
  } else {
    const [s] = await db
      .insert(sources)
      .values({ ...RESEARCH_SOURCE })
      .onConflictDoUpdate({
        target: sources.slug,
        set: { name: RESEARCH_SOURCE.name, kind: RESEARCH_SOURCE.kind, category: RESEARCH_SOURCE.category, active: false },
      })
      .returning({ id: sources.id });
    sourceId = s!.id;
  }

  const out: AddResult = { sourceId, queued: [], skipped: [] };
  for (const p of papers) {
    const norm = normalizeUrl(p.url);
    if (!norm) {
      out.skipped.push({ url: p.url, why: 'not an http(s) URL' });
      continue;
    }
    const [item] = await db.select({ id: items.id }).from(items).where(eq(items.normalizedUrl, norm));
    if (item) {
      out.skipped.push({ url: p.url, why: 'already an item' });
      continue;
    }
    const [live] = await db
      .select({ id: submissions.id })
      .from(submissions)
      .where(and(eq(submissions.normalizedUrl, norm), inArray(submissions.status, ['queued', 'ingested'])));
    if (live) {
      out.skipped.push({ url: p.url, why: 'already queued' });
      continue;
    }
    if (!o.dryRun) {
      const got = await db
        .insert(submissions)
        .values({ rawUrl: p.url, normalizedUrl: norm, kind: 'article', status: 'queued', reason: 'Queued for the next run.', sourceId })
        .onConflictDoNothing()
        .returning({ id: submissions.id });
      if (!got.length) {
        out.skipped.push({ url: p.url, why: 'already queued' });
        continue;
      }
    }
    out.queued.push(p.url);
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dryRun = process.argv.includes('--dry-run');
  addResearchPapers(getDb(), PAPERS, { dryRun })
    .then((r) => {
      console.log(`${dryRun ? '[dry run] ' : ''}source research-papers: ${r.sourceId}`);
      for (const u of r.queued) console.log(`${dryRun ? 'would queue' : 'queued'}: ${u}`);
      for (const s of r.skipped) console.log(`skipped (${s.why}): ${s.url}`);
      process.exit(0);
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
