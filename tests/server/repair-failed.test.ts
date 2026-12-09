import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { costLedger, items, runs, sources, stories } from '../../server/db/schema';
import type { Db } from '../../server/db/client';
import { writeStoryRow } from '../../server/pipeline/publish';
import type { LlmResult } from '../../server/llm';
import { MODEL_SONNET, type Usage } from '../../shared/pricing';
import type { Story } from '../../shared/schema';
import { makeTestDb } from '../helpers/db';
import { fakeLlm, type FakeLlm } from '../helpers/fake-llm';
import { repairFailed } from '../../tools/repair-failed';
import VALID from '../fixtures/stories/valid.json';

const USAGE: Usage = { input_tokens: 9000, output_tokens: 1500 };
const valid = (): Story => structuredClone(VALID) as Story;
const res = (toolInput: unknown): LlmResult => ({ toolInput, stopReason: 'tool_use', usage: USAGE, requestId: 'r', webUrls: [] });
const tri = { scores: { decision: 3, evidence: 3, alternative: 3, mechanism: 3, transferability: 2, recency: 2 }, decision: 'd', subjects: ['acme'], mentions: [], competencies: ['pricing'], length: 50, reason: 'r', total: 16 };
const report = (rule: string, slideId?: string) => ({ ok: false, errors: [{ rule, slideId, text: 'x' }], warnings: [] });

let db: Db;
let llm: FakeLlm;
let script: Record<string, LlmResult | Error>;
let runId: string;
let sourceId: string;
let n = 0;
const log: string[] = [];
const ghCalls: string[] = [];
const fetcher = (async (u: string | URL | Request) => { ghCalls.push(String(u)); return new Response(null, { status: 204 }); }) as typeof fetch;

async function failedStory(json: unknown, rep = report('emoji', 'hook'), runKey?: string): Promise<{ itemId: string; rowId: string }> {
  n++;
  let rid = runId;
  if (runKey) [{ id: rid }] = (await db.insert(runs).values({ runKey, trigger: 'manual', status: 'done', startedAt: new Date() }).returning({ id: runs.id })) as [{ id: string }];
  const [it] = await db.insert(items).values({ sourceId, kind: 'article', url: VALID.source.url + `?n=${n}`, normalizedUrl: `https://acme.example/${n}`, title: 't', text: JSON.stringify(VALID), status: 'skipped', triage: tri }).returning();
  const rowId = await writeStoryRow(db, it!.id, json, { status: 'lint_failed', report: rep, attempts: 2, runId: rid, generatorVersion: 'gv' });
  return { itemId: it!.id, rowId };
}
const row = async (id: string) => (await db.select().from(stories).where(eq(stories.id, id)))[0]!;

beforeEach(async () => {
  db = await makeTestDb();
  const [s] = await db.insert(sources).values({ slug: 'acme', name: 'Acme', kind: 'company', companySlug: 'acme' }).returning();
  sourceId = s!.id;
  [{ id: runId }] = (await db.insert(runs).values({ runKey: `r-${++n}`, trigger: 'manual', status: 'done', startedAt: new Date() }).returning({ id: runs.id })) as [{ id: string }];
  script = {};
  llm = fakeLlm(script);
  log.length = 0;
  ghCalls.length = 0;
  process.env.GITHUB_TOKEN = 'ghp_test';
});

describe('repairFailed', () => {
  it('publishes a story that now passes for free, repairs one by slide, keeps one that still fails, skips one without slides', async () => {
    const free = await failedStory(valid(), report('schema'));
    const bad = valid();
    (bad.slides[0] as { h: string }).h += ' 🚀';
    const fixable = await failedStory(bad, report('emoji', 'hook'), 'backfill-2026-03');
    const stuck = await failedStory(structuredClone(bad));
    const empty = await failedStory({}, report('retry-cap'));
    const first = valid().slides[0]!;
    script[`repair-${fixable.rowId}`] = res({ fixes: [{ slideId: first.id, slide: first }] });
    script[`repair-${stuck.rowId}`] = res({ fixes: [{ slideId: first.id, slide: (bad.slides[0]) }] });
    const sum = await repairFailed({ db, llm, fetcher, log: (s) => log.push(s), sleep: async () => {} }, { dryRun: false, maxUsd: 16 });
    expect(sum).toMatchObject({ freeFixed: 1, sent: 2, repaired: 1, stillFailing: 1, skipped: 1 });
    expect((await row(free.rowId)).status).toBe('pending_audit');
    expect((await row(fixable.rowId)).status).toBe('pending_audit');
    expect((await row(fixable.rowId)).attempts).toBe(3);
    expect((await db.select().from(items).where(eq(items.id, fixable.itemId)))[0]!.status).toBe('storied');
    expect((await row(stuck.rowId)).status).toBe('lint_failed');
    expect((await row(empty.rowId)).status).toBe('lint_failed');
    const ledger = await db.select().from(costLedger);
    expect(ledger.map((l) => l.kind).sort()).toEqual(['backfill', 'retry']);
    expect(ledger.every((l) => l.batch && l.model === MODEL_SONNET)).toBe(true);
    expect(ghCalls).toHaveLength(1); // audit worker dispatched once
  });
  it('a dry run sends nothing and writes nothing', async () => {
    const bad = valid();
    (bad.slides[0] as { h: string }).h += ' 🚀';
    const a = await failedStory(bad);
    const free = await failedStory(valid(), report('schema'));
    const sum = await repairFailed({ db, fetcher, log: (s) => log.push(s) }, { dryRun: true, maxUsd: 16 });
    expect(sum).toMatchObject({ candidates: 2, freeFixed: 1, sent: 0 });
    expect(sum.worstUsd).toBeGreaterThan(0);
    expect(Object.keys(llm.batches)).toHaveLength(0);
    expect((await row(a.rowId)).status).toBe('lint_failed');
    expect((await row(free.rowId)).status).toBe('lint_failed');
    expect(await db.select().from(costLedger)).toHaveLength(0);
  });
  it('stops adding requests at the spending limit', async () => {
    const bad = valid();
    (bad.slides[0] as { h: string }).h += ' 🚀';
    for (let i = 0; i < 3; i++) await failedStory(structuredClone(bad));
    const one = await repairFailed({ db, fetcher, log: () => {} }, { dryRun: true, maxUsd: 1e6 });
    const per = one.worstUsd / 3;
    const capped = await repairFailed({ db, fetcher, log: () => {} }, { dryRun: true, maxUsd: per * 2.5 });
    expect(capped.worstUsd).toBeLessThanOrEqual(per * 2.5);
    expect(capped.skipped).toBe(1);
  });
});
