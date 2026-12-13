// tools/business-model.ts (plan 2026-12-12, Task 6): one web-search request per company, validated with
// BusinessModelSchema, written to library/business/<slug>.json. Fake LLM and pglite only: never the real API.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { BUSINESS_TOOL, buildBusinessRequest, businessToolSchema, checkModel, generateBusinessModels, MAX_SEARCHES, publishedStories, RULES, worstUsd } from '../../tools/business-model';
import { costLedger, stories } from '../../server/db/schema';
import type { Db } from '../../server/db/client';
import type { LlmResult } from '../../server/llm';
import { makeTestDb } from '../helpers/db';
import { fakeLlm } from '../helpers/fake-llm';
import VALID from '../fixtures/stories/valid.json';
import type { Story } from '../../shared/schema';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const amazon = JSON.parse(readFileSync(join(repo, 'tests/fixtures/business/amazon.json'), 'utf8'));
const exa = JSON.parse(readFileSync(join(repo, 'tests/fixtures/business/exa.json'), 'utf8'));

let db: Db;
let root: string;
const logs: string[] = [];
const deps = (llm?: ReturnType<typeof fakeLlm>) => ({ db, llm, root, log: (s: string) => logs.push(s) });
const result = (toolInput: unknown, stopReason = 'tool_use'): LlmResult => ({ toolInput, stopReason, usage: { input_tokens: 40_000, output_tokens: 6_000, web_search_requests: 5 }, requestId: 'req_1', webUrls: [] });
const story = (id: string, subjects: string[], status = 'published') =>
  db.insert(stories).values({ json: { ...(structuredClone(VALID) as Story), id, subjects }, subjects, status });

beforeEach(async () => {
  db = await makeTestDb();
  logs.length = 0;
  root = mkdtempSync(join(tmpdir(), 'bm-'));
  mkdirSync(join(root, 'library/business'), { recursive: true });
  cpSync(join(repo, 'library/companies'), join(root, 'library/companies'), { recursive: true });
  writeFileSync(join(root, 'library/business/amazon.json'), JSON.stringify(amazon));
});

describe('the request', () => {
  it('carries the rules, the Amazon example, the company page and its stories, with web search and the tool', () => {
    const req = buildBusinessRequest({ slug: 'exa', name: 'Exa', companyMd: '# Exa\nSearch for AI.', stories: [{ id: 'exa-pricing', title: 'Same index, two prices', date: '2026-05-01' }], example: JSON.stringify(amazon), today: '2026-12-12' });
    expect(req.system[0]!.text).toContain(RULES);
    expect(req.system[0]!.text).toContain('Online stores');
    expect(req.system[0]!.cache).toBe(true);
    expect(req.user).toContain('exa-pricing | 2026-05-01 | Same index, two prices');
    expect(req.user).toContain('Search for AI.');
    expect(req.webSearch).toEqual({ maxUses: MAX_SEARCHES });
    expect(req.tool!.name).toBe(BUSINESS_TOOL);
    expect(req.model).toBe('claude-sonnet-5-5');
    expect(RULES).toContain('not published');
    expect(RULES).toContain('why');
  });

  it('derives the tool schema from BusinessModelSchema', () => {
    const s = businessToolSchema() as { type: string; required: string[]; properties: Record<string, unknown> };
    expect(s.type).toBe('object');
    expect(s.required).toEqual(expect.arrayContaining(['slug', 'kind', 'explainer', 'rows', 'quarter', 'sources']));
    expect(s.properties).toHaveProperty('numbers');
  });

  it('prices the worst case: tokens, searches and all output', () => {
    const req = buildBusinessRequest({ slug: 'exa', name: 'Exa', companyMd: 'x', stories: [], example: JSON.stringify(amazon), today: '2026-12-12' });
    const usd = worstUsd(req);
    expect(usd).toBeGreaterThan(MAX_SEARCHES * 0.01 + 0.16); // searches + 16k output tokens at $10/M
    expect(usd).toBeLessThan(1.5);
  });
});

describe('checkModel', () => {
  it('accepts a valid answer and drops story ids the company does not have', () => {
    const input = { ...exa, rows: exa.rows.map((r: { storyIds: string[] }, i: number) => (i === 0 ? { ...r, storyIds: ['exa-pricing', 'made-up'] } : r)) };
    const c = checkModel(input, 'exa', new Set(['exa-pricing']));
    expect(c.ok).toBe(true);
    if (c.ok) {
      expect(c.model.rows[0]!.storyIds).toEqual(['exa-pricing']);
      expect(c.droppedStoryIds).toBe(1);
    }
  });
  it('rejects an unsourced figure, a bet with no reason, and the wrong company', () => {
    const noSrc = structuredClone(amazon);
    noSrc.quarter.items[0].src = [];
    expect(checkModel(noSrc, 'amazon', new Set())).toMatchObject({ ok: false, reason: expect.stringContaining('quarter.items.0.src') });
    const noWhy = structuredClone(amazon);
    noWhy.bets.items[0].why = '';
    expect(checkModel(noWhy, 'amazon', new Set()).ok).toBe(false);
    expect(checkModel(amazon, 'exa', new Set())).toMatchObject({ ok: false, reason: 'slug is amazon, not exa' });
  });
});

describe('generateBusinessModels', () => {
  it('lists only the company’s published stories', async () => {
    await story('exa-a', ['exa']);
    await story('exa-draft', ['exa'], 'draft');
    await story('nf-a', ['netflix']);
    expect((await publishedStories(db, 'exa')).map((s) => s.id)).toEqual(['exa-a']);
  });

  it('dry run: estimates, never calls the model, writes nothing', async () => {
    const llm = fakeLlm({});
    const sum = await generateBusinessModels(deps(llm), { dryRun: true, maxUsd: 100, slugs: ['exa', 'figma'], today: '2026-12-12' });
    expect(sum).toMatchObject({ candidates: 2, sent: 0, written: [] });
    expect(sum.worstUsd).toBeGreaterThan(0);
    expect(llm.calls).toHaveLength(0);
    expect(existsSync(join(root, 'library/business/exa.json'))).toBe(false);
    expect(await db.select().from(costLedger)).toHaveLength(0);
  });

  it('--max-usd stops before the request that would pass it', async () => {
    const one = await generateBusinessModels(deps(), { dryRun: true, maxUsd: 100, slugs: ['exa'], today: '2026-12-12' });
    const sum = await generateBusinessModels(deps(), { dryRun: true, maxUsd: one.worstUsd * 1.5, slugs: ['exa', 'figma', 'netflix'], today: '2026-12-12' });
    expect(sum.candidates).toBe(1);
    expect(logs.join('\n')).toContain('stopping before figma');
  });

  it('refuses a slug with no library page', async () => {
    await expect(generateBusinessModels(deps(), { dryRun: true, maxUsd: 5, slugs: ['nope'], today: '2026-12-12' })).rejects.toThrow('no library page for: nope');
  });

  it('writes a valid model, records the usage as backfill, and leaves out an invalid one', async () => {
    await story('exa-pricing', ['exa']);
    const md = (slug: string) => readFileSync(join(root, 'library/companies', `${slug}.md`), 'utf8');
    const userFor = async (slug: string, name: string) =>
      buildBusinessRequest({ slug, name, companyMd: md(slug), stories: await publishedStories(db, slug), example: JSON.stringify(amazon), today: '2026-12-12' }).user;
    const badFigma = { ...structuredClone(exa), slug: 'figma', name: 'Figma' };
    badFigma.rows[0].src = [];
    writeFileSync(join(root, 'library/business/figma.json'), '{"keep":"the old file"}');
    const llm = fakeLlm({
      [await userFor('exa', 'Exa')]: result(exa),
      [await userFor('figma', 'Figma')]: result(badFigma),
      [await userFor('netflix', 'Netflix')]: result(undefined, 'max_tokens'),
    });
    const sum = await generateBusinessModels(deps(llm), { dryRun: false, maxUsd: 100, slugs: ['exa', 'figma', 'netflix'], today: '2026-12-12' });
    expect(sum.written).toEqual(['exa']);
    expect(sum.rejected).toEqual(['figma', 'netflix']);
    const first = llm.calls.filter((c) => c.effort !== 'low');
    expect(first.every((c) => c.webSearch?.maxUses === MAX_SEARCHES)).toBe(true);
    // figma's invalid answer gets one fix request, without web search; here the fake has no answer for it
    expect(llm.calls.filter((c) => c.effort === 'low').map((c) => c.webSearch)).toEqual([undefined]);
    const written = JSON.parse(readFileSync(join(root, 'library/business/exa.json'), 'utf8'));
    expect(written.rows[0].storyIds).toEqual(['exa-pricing']); // exa-a16z is not in this database
    expect(readFileSync(join(root, 'library/business/figma.json'), 'utf8')).toBe('{"keep":"the old file"}');
    const ledger = await db.select().from(costLedger);
    expect(ledger).toHaveLength(3);
    expect(ledger.every((r) => r.kind === 'backfill' && r.batch === false)).toBe(true);
    expect(sum.usd).toBeGreaterThan(0.15); // three calls, five searches each
    expect(logs.join('\n')).toContain('figma invalid (rows.0.src');
    expect(logs.join('\n')).toContain('figma left out, invalid: rows.0.src');
    expect(logs.join('\n')).not.toContain('Exa is a search engine'); // never model text
  });

  it('unpacks nested objects sent as JSON text, and a fix request repairs what is left', async () => {
    const { buildFixRequest, checkModel, unstring } = await import('../../tools/business-model');
    const md = (slug: string) => readFileSync(join(root, 'library/companies', `${slug}.md`), 'utf8');
    const req = buildBusinessRequest({ slug: 'exa', name: 'Exa', companyMd: md('exa'), stories: await publishedStories(db, 'exa'), example: JSON.stringify(amazon), today: '2026-12-12' });
    const stringy = { ...structuredClone(exa), numbers: JSON.stringify(exa.numbers) };
    expect(checkModel(stringy, 'exa', new Set()).ok).toBe(true);
    const bad = structuredClone(exa);
    bad.rows[0].src = [];
    const c = checkModel(bad, 'exa', new Set());
    expect(c.ok).toBe(false);
    const fixUser = buildFixRequest(req, unstring(bad), (c as { reason: string }).reason).user;
    const llm = fakeLlm({ [req.user]: result(bad), [fixUser]: result(exa) });
    const sum = await generateBusinessModels(deps(llm), { dryRun: false, maxUsd: 100, slugs: ['exa'], today: '2026-12-12' });
    expect(sum.written).toEqual(['exa']);
    expect(await db.select().from(costLedger)).toHaveLength(2);
  });

  it('a second fix round repairs what the first one left, and tells the model to drop a figure it cannot source', async () => {
    const { buildFixRequest, checkModel, unstring } = await import('../../tools/business-model');
    const md = (slug: string) => readFileSync(join(root, 'library/companies', `${slug}.md`), 'utf8');
    const req = buildBusinessRequest({ slug: 'exa', name: 'Exa', companyMd: md('exa'), stories: await publishedStories(db, 'exa'), example: JSON.stringify(amazon), today: '2026-12-12' });
    const bad1 = structuredClone(exa);
    bad1.rows[0].src = [];
    const bad2 = structuredClone(exa);
    bad2.rows[1].src = [];
    const reason = (m: unknown) => (checkModel(m, 'exa', new Set()) as { reason: string }).reason;
    const fix1 = buildFixRequest(req, unstring(bad1), reason(bad1));
    expect(fix1.user).toContain('rewrite the text without the number');
    expect(fix1.user).toContain('Never invent a source');
    const fix2 = buildFixRequest(req, unstring(bad2), reason(bad2)).user;
    const llm = fakeLlm({ [req.user]: result(bad1), [fix1.user]: result(bad2), [fix2]: result(exa) });
    const sum = await generateBusinessModels(deps(llm), { dryRun: false, maxUsd: 100, slugs: ['exa'], today: '2026-12-12' });
    expect(sum.written).toEqual(['exa']);
    expect(llm.calls.filter((c) => c.effort === 'low')).toHaveLength(2);
    expect(await db.select().from(costLedger)).toHaveLength(3);
  });
});
