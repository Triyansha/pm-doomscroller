// Repairs stories that were already discarded as lint_failed (owner-approved 2026-12-09).
// For each lint_failed story that still has its slides: the free autoFix first; if it still fails
// and every error sits on a slide, one repair request (server/pipeline/repair.ts) in a single
// Message Batch. Passing stories go to pending_audit and the audit worker is dispatched.
//
//   npx tsx --env-file=.env.local tools/repair-failed.ts --dry-run          estimate only
//   npx tsx --env-file=.env.local tools/repair-failed.ts --yes [--max-usd 16]
//   npx tsx --env-file=.env.local tools/repair-failed.ts --yes --batch <id>   resume polling a batch
//
// Prints counts, ids and costs only; never story text or secrets.
import { pathToFileURL } from 'node:url';
import { eq, inArray } from 'drizzle-orm';
import { getDb, type Db } from '../server/db/client.js';
import { items, runs, stories } from '../server/db/schema.js';
import { anthropicLlm, type BatchEntry, type Llm, type LlmRequest } from '../server/llm.js';
import { recordUsage, type LedgerKind } from '../server/ledger.js';
import { dispatchAuditWorkflow } from '../server/audit-dispatch.js';
import { sharedGrounding, validateResult, validationCtx, rulesOf } from '../server/pipeline/collect.js';
import { buildStoryRequest, CHARS_PER_TOKEN, parseTriage, prefixChars, prepareGeneration } from '../server/pipeline/generate.js';
import { persistCandidate, writeStoryRow } from '../server/pipeline/publish.js';
import { applyFixes, buildRepairRequest, repairTargets } from '../server/pipeline/repair.js';
import { MODEL_SONNET, priceUsage } from '../shared/pricing.js';
import type { LintReport } from '../shared/lint.js';

export const REPAIR_ATTEMPT = 3;
const customId = (storyRowId: string) => `repair-${storyRowId}`;
const ZERO = { input_tokens: 0, output_tokens: 0 };

type Row = { id: string; itemId: string; runId: string; json: unknown; report: LintReport; gv: string; runKey: string };
export type RepairDeps = { db: Db; llm?: Llm; fetcher: typeof fetch; log: (s: string) => void; sleep?: (ms: number) => Promise<void> };
export type RepairOpts = { dryRun: boolean; maxUsd: number; batchId?: string };
export type RepairSummary = { candidates: number; freeFixed: number; sent: number; repaired: number; stillFailing: number; skipped: number; worstUsd: number; usd: number; batchId?: string };

async function failedRows(db: Db): Promise<Row[]> {
  const rows = await db
    .select({ id: stories.id, itemId: stories.itemId, runId: stories.runId, json: stories.json, report: stories.lintReport, gv: stories.generatorVersion, runKey: runs.runKey })
    .from(stories)
    .innerJoin(runs, eq(runs.id, stories.runId))
    .where(eq(stories.status, 'lint_failed'));
  return rows
    .filter((r) => !!r.itemId && !!r.runId && !!r.report)
    .map((r) => ({ ...r, itemId: r.itemId!, runId: r.runId!, json: r.json as unknown, report: r.report as LintReport, gv: r.gv ?? 'repair' }));
}

const kindFor = (runKey: string): LedgerKind => (runKey.startsWith('backfill-') ? 'backfill' : 'retry');

export async function repairFailed(d: RepairDeps, o: RepairOpts): Promise<RepairSummary> {
  const { db } = d;
  const sum: RepairSummary = { candidates: 0, freeFixed: 0, sent: 0, repaired: 0, stillFailing: 0, skipped: 0, worstUsd: 0, usd: 0 };
  const rows = await failedRows(db);
  const itemRows = new Map((rows.length ? await db.select().from(items).where(inArray(items.id, rows.map((r) => r.itemId))) : []).map((r) => [r.id, r]));
  const shared = await sharedGrounding(db);
  const prep = await prepareGeneration(db);
  const prefix = prefixChars(prep.system.text);
  const pass = async (r: Row, json: unknown) => {
    const item = itemRows.get(r.itemId)!;
    const v = validateResult({ result: { toolInput: json, stopReason: 'tool_use', usage: ZERO, webUrls: [], requestId: 'repair-local' } }, validationCtx(item, shared));
    return { item, v };
  };
  const publish = async (r: Row, item: typeof items.$inferSelect, story: Parameters<typeof persistCandidate>[2], report: LintReport) => {
    if (!o.dryRun) await persistCandidate(db, item, story, report, REPAIR_ATTEMPT, { runId: r.runId, generatorVersion: r.gv });
  };

  // 1. free fixes, and the repair requests for the rest
  const reqs: { customId: string; params: LlmRequest }[] = [];
  const byCustom = new Map<string, Row>();
  for (const r of rows) {
    const item = itemRows.get(r.itemId);
    if (!item) { sum.skipped++; continue; }
    const first = await pass(r, r.json);
    if (first.v.ok) {
      sum.candidates++;
      sum.freeFixed++;
      await publish(r, item, first.v.story, first.v.report);
      continue;
    }
    const json = first.v.json;
    const targets = repairTargets(json, first.v.report);
    const triage = parseTriage(item.triage);
    if (!targets || !triage) { sum.skipped++; continue; }
    sum.candidates++;
    const req = buildRepairRequest(await buildStoryRequest(db, prep, item, triage, MODEL_SONNET, 20_000), json, first.v.report, targets);
    const worst = priceUsage(MODEL_SONNET, {
      input_tokens: Math.ceil(req.user.length / CHARS_PER_TOKEN), cache_creation_input_tokens: Math.ceil(prefix / CHARS_PER_TOKEN), output_tokens: req.maxTokens,
    }, { batch: true });
    if (sum.worstUsd + worst > o.maxUsd) { sum.skipped++; continue; }
    sum.worstUsd += worst;
    reqs.push({ customId: customId(r.id), params: req });
    byCustom.set(customId(r.id), { ...r, json });
  }
  d.log(`repair: ${rows.length} lint_failed; ${sum.freeFixed} fixed for free; ${reqs.length} to repair (worst case $${sum.worstUsd.toFixed(2)}); ${sum.skipped} cannot be repaired slide by slide`);
  if (o.dryRun || (!reqs.length && !o.batchId)) return sum;
  if (!d.llm) throw new Error('repair: no LLM client');

  // 2. one batch, polled until it ends
  const batchId = o.batchId ?? (await d.llm.submitBatch(reqs));
  sum.batchId = batchId;
  sum.sent = reqs.length;
  d.log(`repair: batch ${batchId} with ${reqs.length} requests (resume with --batch ${batchId})`);
  const sleep = d.sleep ?? ((ms: number) => new Promise<void>((res) => setTimeout(res, ms)));
  while ((await d.llm.batchStatus(batchId)) !== 'ended') await sleep(30_000);
  const entries: BatchEntry[] = await d.llm.batchResults(batchId);

  // 3. apply, lint, publish or keep the new report
  for (const e of entries) {
    const r = byCustom.get(e.customId);
    if (!r) continue;
    const item = itemRows.get(r.itemId)!;
    if (e.result) sum.usd += await recordUsage(db, { runId: r.runId, model: MODEL_SONNET, kind: kindFor(r.runKey), batch: true, usage: e.result.usage, requestId: e.result.requestId });
    const patched = e.result?.toolInput !== undefined && e.result.stopReason !== 'max_tokens' ? applyFixes(r.json, e.result.toolInput) : r.json;
    const { v } = await pass(r, patched);
    if (v.ok) {
      sum.repaired++;
      await publish(r, item, v.story, v.report);
    } else {
      sum.stillFailing++;
      await writeStoryRow(db, r.itemId, v.json, { status: 'lint_failed', report: v.report, attempts: REPAIR_ATTEMPT, runId: r.runId, generatorVersion: r.gv });
      d.log(`repair: still failing ${r.id}: ${rulesOf(v.report)}`);
    }
  }
  if (sum.freeFixed + sum.repaired > 0) await dispatchAuditWorkflow({ fetcher: d.fetcher, log: d.log });
  d.log(`repair: ${sum.repaired} repaired, ${sum.stillFailing} still failing, $${sum.usd.toFixed(2)} spent`);
  return sum;
}

async function main(argv: string[]): Promise<number> {
  const dryRun = argv.includes('--dry-run');
  if (!dryRun && !argv.includes('--yes')) {
    console.error('Refusing to run for real without --yes (calls the Anthropic API). Run with --dry-run first.');
    return 2;
  }
  const mi = argv.indexOf('--max-usd');
  const maxUsd = mi >= 0 ? Number(argv[mi + 1]) : 16;
  if (!Number.isFinite(maxUsd) || maxUsd <= 0) throw new Error('--max-usd must be a positive number');
  const bi = argv.indexOf('--batch');
  const key = process.env.ANTHROPIC_API_KEY;
  if (!dryRun && !key) throw new Error('ANTHROPIC_API_KEY is not set');
  const res = await repairFailed(
    { db: getDb(), llm: key ? anthropicLlm(key) : undefined, fetcher: fetch, log: (s) => console.log(`${new Date().toISOString()} ${s}`) },
    { dryRun, maxUsd, batchId: bi >= 0 ? argv[bi + 1] : undefined },
  );
  console.log(JSON.stringify(res));
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(e); process.exit(1); });
}
