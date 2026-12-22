import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { items, runs, sources, submissions } from '../../server/db/schema';
import type { Db } from '../../server/db/client';
import { makeRunCtx, startRun } from '../../server/run';
import { fetchFeeds } from '../../server/pipeline/fetch';
import { triageItems, triageUser, type Triage } from '../../server/pipeline/triage';
import { buildUserMessage, RESEARCH_BLOCK } from '../../server/pipeline/prompt';
import type { LlmResult } from '../../server/llm';
import type { LookupFn } from '../../server/http';
import { addResearchPapers, PAPERS } from '../../tools/add-research-papers';
import { makeTestDb } from '../helpers/db';
import { fakeLlm } from '../helpers/fake-llm';

const NOW = new Date('2027-07-01T15:10:00Z');
let db: Db;
beforeEach(async () => {
  db = await makeTestDb();
});

const lookup: LookupFn = async () => [{ address: '93.184.216.34', family: 4 }];

describe('tools/add-research-papers', () => {
  it('upserts the research-papers source and queues every paper once, idempotently', async () => {
    const a = await addResearchPapers(db);
    expect(a.queued).toEqual(PAPERS.map((p) => p.url));
    const b = await addResearchPapers(db);
    expect(b.sourceId).toBe(a.sourceId);
    expect(b.queued).toEqual([]);
    expect(b.skipped.map((s) => s.why)).toEqual(PAPERS.map(() => 'already queued'));
    const [src] = await db.select().from(sources).where(eq(sources.slug, 'research-papers'));
    expect(src).toMatchObject({ name: 'Research papers', kind: 'publication', category: 'research-papers', origin: 'user', active: false, feedUrl: null });
    const subs = await db.select().from(submissions);
    expect(subs).toHaveLength(PAPERS.length);
    for (const s of subs) expect(s).toMatchObject({ kind: 'article', status: 'queued', sourceId: src!.id });
  });

  it('a dry run writes nothing', async () => {
    const r = await addResearchPapers(db, PAPERS, { dryRun: true });
    expect(r.queued).toHaveLength(PAPERS.length);
    expect(await db.select().from(sources)).toHaveLength(0);
    expect(await db.select().from(submissions)).toHaveLength(0);
  });

  it('the run turns a queued paper into an item under the research-papers source', async () => {
    const { sourceId } = await addResearchPapers(db, [PAPERS[0]!]);
    const { runId } = (await startRun(db, 'cron', NOW))!;
    const ctx = makeRunCtx({ db, llm: fakeLlm({}), fetcher: (async () => new Response('', { status: 404 })) as typeof fetch, runId, now: NOW, lookup });
    await fetchFeeds(ctx, new Date('2027-06-24T15:10:00Z'));
    const [sub] = await db.select().from(submissions);
    expect(sub!.status).toBe('ingested');
    const [it] = await db.select().from(items).where(eq(items.id, sub!.itemId!));
    expect(it!.sourceId).toBe(sourceId);
  });
});

describe('research papers in triage and the generator prompt', () => {
  const tri = (scores: number[]): Triage => ({
    scores: { decision: scores[0]!, evidence: scores[1]!, alternative: scores[2]!, mechanism: scores[3]!, transferability: scores[4]!, recency: scores[5]! },
    decision: '', subjects: [], mentions: [], competencies: ['technical'], length: 25, reason: 'a paper, no company decision',
  });
  const ok = (t: unknown): LlmResult => ({ toolInput: t, stopReason: 'tool_use', requestId: 'r', webUrls: [], usage: { input_tokens: 10, output_tokens: 10 } });

  it('triage keeps a paper with no PM decision, and still skips the same scores from another source', async () => {
    const [research] = await db.insert(sources).values({ slug: 'research-papers', name: 'Research papers', kind: 'publication', category: 'research-papers' }).returning();
    const [blog] = await db.insert(sources).values({ slug: 'blog', name: 'Blog', kind: 'publication' }).returning();
    const add = async (sourceId: string, n: number) =>
      (await db.insert(items).values({ sourceId, kind: 'article', url: `https://x.test/${n}`, normalizedUrl: `https://x.test/${n}`, title: `P${n}`, text: `body ${n}`, extractMode: 'page' }).returning())[0]!;
    const paper = await add(research!.id, 1);
    const post = await add(blog!.id, 2);
    const [r] = await db.insert(runs).values({ runKey: 't', trigger: 'manual', status: 'triaging', startedAt: NOW }).returning();
    const llm = fakeLlm({
      [triageUser(paper, 'Research papers')]: ok(tri([0, 2, 0, 3, 2, 3])),
      [triageUser(post, 'Blog')]: ok(tri([0, 2, 0, 3, 2, 3])),
    });
    await triageItems(makeRunCtx({ db, llm, fetcher: fetch, runId: r!.id, now: NOW }), [paper, post]);
    const status = async (id: string) => (await db.select().from(items).where(eq(items.id, id)))[0]!;
    expect(await status(paper.id)).toMatchObject({ status: 'triaged', triage: { length: 50 } });
    expect((await status(post.id)).status).toBe('skipped');
  });

  it('triage never skips a link the owner pasted, whatever it scores (every link becomes a story)', async () => {
    const [blog] = await db.insert(sources).values({ slug: 'blog', name: 'Blog', kind: 'publication' }).returning();
    const add = async (n: number) =>
      (await db.insert(items).values({ sourceId: blog!.id, kind: 'article', url: `https://x.test/${n}`, normalizedUrl: `https://x.test/${n}`, title: `P${n}`, text: `body ${n}`, extractMode: 'page' }).returning())[0]!;
    const pasted = await add(1);
    const feedPost = await add(2);
    await db.insert(submissions).values({ rawUrl: pasted.url, normalizedUrl: pasted.normalizedUrl, kind: 'article', status: 'ingested', itemId: pasted.id });
    const [r] = await db.insert(runs).values({ runKey: 't', trigger: 'manual', status: 'triaging', startedAt: NOW }).returning();
    const llm = fakeLlm({
      [triageUser(pasted, 'Blog')]: ok(tri([0, 2, 0, 3, 2, 3])),
      [triageUser(feedPost, 'Blog')]: ok(tri([0, 2, 0, 3, 2, 3])),
    });
    await triageItems(makeRunCtx({ db, llm, fetcher: fetch, runId: r!.id, now: NOW }), [pasted, feedPost]);
    const status = async (id: string) => (await db.select().from(items).where(eq(items.id, id)))[0]!;
    expect(await status(pasted.id)).toMatchObject({ status: 'triaged', triage: { length: 50 } });
    expect((await status(feedPost.id)).status).toBe('skipped');
  });

  it('the user message carries the explainer block only for a research paper', () => {
    const item = { title: 'T', publisher: 'Research papers', text: 'abstract', url: 'https://arxiv.org/abs/1' };
    const t = { length: 50 as const, competencies: ['technical' as const] };
    expect(buildUserMessage({ ...item, research: true }, t, [])).toContain(RESEARCH_BLOCK);
    expect(buildUserMessage(item, t, [])).not.toContain('THIS SOURCE IS A RESEARCH PAPER');
    expect(RESEARCH_BLOCK).toMatch(/Define every technical term/);
    expect(RESEARCH_BLOCK).toMatch(/`flow`/);
  });
});
