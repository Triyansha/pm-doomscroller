// Short versions (owner, 2026-12-16 and 2026-12-17): every story gets a standalone retelling in at most
// 10 slides, stored as story.json.short; the full story is the deep dive. New stories get theirs from
// shortTick (cron ticks and app opens, like collectIfEnded): published stories without one go into a
// single Message Batch; a later tick applies the answers that pass lint. tools/write-short.ts does the
// same for older stories by hand.
import { and, asc, eq, gte, isNull, lt, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import type { Db } from './db/client.js';
import { shortJobs, stories } from './db/schema.js';
import type { BatchEntry, Llm, LlmRequest } from './llm.js';
import { monthToDate, recordUsage } from './ledger.js';
import { MONTHLY_CAP } from './budget.js';
import { buildSystemPrompt, STORYTIME_SHORT, STORYTIME_TAG } from './pipeline/prompt.js';
import { autoFix } from './pipeline/repair.js';
import { retireAnswered } from './ask/job.js';
import { lintStory } from '../shared/lint.js';
import { SlideSchema, type Slide, type Story } from '../shared/schema.js';
import { MODEL_SONNET, priceUsage } from '../shared/pricing.js';

const CHARS_PER_TOKEN = 3.5;
export const SHORT_TOOL = 'emit_short_version';
export const SHORT_MAX = 10;
export const SHORT_MAX_TOKENS = 9_000;
const ShortSchema = z.object({ slides: z.array(SlideSchema) }).strict();

export const SHORT_RULES = [
  'Write the SHORT VERSION of the story below: a standalone retelling in 8 to 10 slides for a reader who will read only these slides.',
  'Same slide schema and the same writing rules as a full story. Structure:',
  '- Slide 1: a text slide with the central idea (heading, hook, icon, a paragraph of at most 40 words).',
  '- Slide 2: the core-idea mindmap with 5 to 7 branches; every branch `target` is the id of a later slide in THIS short version.',
  '- The middle: the decision, what it rests on (the strongest evidence or number), the trade-off or the alternative not taken, and exactly one `callit` quiz slide.',
  '- The last slide: the opinion slide (stance, why, what would change my mind, 3 or 4 debate prompts). Its stance must add a new insight, never restate slide 1.',
  'Slide ids are short, unique and start with "s-". A hook never repeats its heading.',
  "Use only facts, numbers, quotes and cited URLs that appear in the full story; keep each slide's `basis` and `cite` true to the slide it comes from. Add nothing new.",
  'Write fresh connecting prose so each slide makes sense without the slides that were cut. Do not copy a slide whole when it leans on earlier slides.',
  `Answer only by calling ${SHORT_TOOL} with { "slides": [...] }.`,
].join('\n');

export const shortInputSchema = () => zodToJsonSchema(ShortSchema, { $refStrategy: 'none', target: 'jsonSchema7' }) as object;

/** A story written in the storytime trial: its generator_version carries STORYTIME_TAG. */
export const isStorytime = (generatorVersion: string | null | undefined) => !!generatorVersion?.endsWith(STORYTIME_TAG);

export function shortRequest(system: string, story: Story, arc?: 'storytime'): LlmRequest {
  const full = { id: story.id, subjects: story.subjects, competencies: story.competencies, source: story.source, slides: story.slides };
  const rules = arc ? `${SHORT_RULES}\n\n${STORYTIME_SHORT}` : SHORT_RULES;
  return {
    model: MODEL_SONNET,
    system: [{ text: system, cache: true }],
    user: `${rules}\n\n<full_story>\n${JSON.stringify(full)}\n</full_story>`,
    maxTokens: SHORT_MAX_TOKENS,
    tool: { name: SHORT_TOOL, inputSchema: shortInputSchema() },
  };
}

/** Worst-case batch cost of one short-version request. */
export function shortWorstUsd(req: LlmRequest): number {
  const sys = req.system.reduce((n, x) => n + x.text.length, 0);
  return priceUsage(MODEL_SONNET, {
    input_tokens: Math.ceil(req.user.length / CHARS_PER_TOKEN), cache_creation_input_tokens: Math.ceil(sys / CHARS_PER_TOKEN), output_tokens: req.maxTokens,
  }, { batch: true });
}

/** Parse, fix and lint a short version against its story. Returns the slides or the failing rules. */
export function checkShort(story: Story, raw: unknown): { ok: true; slides: Slide[] } | { ok: false; why: string } {
  const p = ShortSchema.safeParse(autoFix(raw));
  if (!p.success) return { ok: false, why: `shape: ${p.error.issues.slice(0, 3).map((i) => i.path.join('.')).join(', ')}` };
  const slides = p.data.slides;
  if (slides.length > SHORT_MAX) return { ok: false, why: `${slides.length} slides` };
  if (slides.some((s) => !s.id.startsWith('s-'))) return { ok: false, why: 'ids must start with s-' };
  const urls = new Set<string>([story.source.url, ...(JSON.stringify(story.slides).match(/https?:\/\/[^"\s]+/g) ?? [])]);
  const report = lintStory({ ...story, slides, related: undefined }, { allowedUrls: urls });
  if (!report.ok) return { ok: false, why: [...new Set(report.errors.map((e) => e.rule))].join(', ') };
  return { ok: true, slides };
}

export const shortCustomId = (storyRowId: string) => `short-${storyRowId}`;

/** Applies one batch's answers: lint each, store the passing ones. Returns counts and the USD recorded. */
export async function applyShortResults(db: Db, entries: BatchEntry[], log: (s: string) => void = () => {}) {
  let written = 0;
  let failed = 0;
  let usd = 0;
  for (const e of entries) {
    if (!e.customId.startsWith('short-')) continue;
    const id = e.customId.slice('short-'.length);
    if (e.result) usd += await recordUsage(db, { model: MODEL_SONNET, kind: 'story', batch: true, usage: e.result.usage, requestId: e.result.requestId });
    const [row] = await db.select({ json: stories.json }).from(stories).where(eq(stories.id, id));
    if (!row) continue;
    if (!e.result || e.result.toolInput === undefined || e.result.stopReason === 'max_tokens') {
      failed++;
      log(`short: no answer for ${id} (${e.error ?? e.result?.stopReason})`);
      continue;
    }
    const c = checkShort(row.json, e.result.toolInput);
    if (!c.ok) {
      failed++;
      log(`short: lint failed ${id}: ${c.why}`);
      continue;
    }
    // jsonb_set keeps the rest of the row as it is now
    await db.update(stories).set({ json: sql`jsonb_set(${stories.json}, '{short}', ${JSON.stringify(c.slides)}::jsonb)` }).where(eq(stories.id, id));
    written++;
  }
  return { written, failed, usd };
}

/** Stories published from here on get a short version automatically; older ones only by hand. */
export const SHORT_SINCE = new Date('2026-12-17T00:00:00Z');
/** A story whose short version failed this many batches is left with its deep dive only. */
export const SHORT_MAX_ATTEMPTS = 2;
export const SHORT_PER_BATCH = 20;
/** Wait this long after the newest publish, so the stories of one run go in one batch. */
export const SHORT_SETTLE_MS = 5 * 60_000;
export const SHORT_GIVE_UP_MS = 24 * 3_600_000;
const LEASE_MS = 4 * 60_000;
export const SHORT_LOCK_KEY = 0x706d7368; // "pmsh"

/**
 * One tick: apply any ended short-version batch, then (when none is waiting) submit the stories that
 * still need one. Errors are logged, never thrown. Cheap when there is nothing to do.
 */
export async function shortTick(o: { db: Db; getLlm: () => Llm; now: Date; log?: (s: string) => void }): Promise<void> {
  const log = o.log ?? ((s: string) => console.log(s));
  try {
    await collectShort(o.db, o.getLlm, o.now, log);
    await submitShort(o.db, o.getLlm, o.now, log);
    // a quick "ask by voice" story gives way to the full public story from the same article
    await retireAnswered(o.db);
  } catch (e) {
    console.error('short: tick failed', e instanceof Error ? e.message : e);
  }
}

async function collectShort(db: Db, getLlm: () => Llm, now: Date, log: (s: string) => void) {
  const leaseFree = or(isNull(shortJobs.leaseUntil), lt(shortJobs.leaseUntil, now));
  const claimed = await db
    .update(shortJobs)
    .set({ leaseUntil: new Date(now.getTime() + LEASE_MS) })
    .where(and(eq(shortJobs.status, 'submitted'), leaseFree))
    .returning();
  if (!claimed.length) return;
  const llm = getLlm();
  for (const j of claimed) {
    const own = and(eq(shortJobs.id, j.id), eq(shortJobs.leaseUntil, j.leaseUntil!));
    let state: string;
    try {
      state = await llm.batchStatus(j.batchId);
    } catch {
      state = 'error';
      log(`short: batchStatus(${j.batchId}) failed, will retry`);
    }
    if (state !== 'ended') {
      const late = now.getTime() - j.createdAt.getTime() >= SHORT_GIVE_UP_MS;
      await db.update(shortJobs).set(late ? { status: 'failed', leaseUntil: null, finishedAt: now } : { leaseUntil: null }).where(own);
      continue;
    }
    const r = await applyShortResults(db, await llm.batchResults(j.batchId), log);
    await db.update(shortJobs).set({ status: 'done', leaseUntil: null, finishedAt: now, written: r.written, failed: r.failed }).where(own);
    log(`short: batch ${j.batchId}: ${r.written} written, ${r.failed} failed, $${r.usd.toFixed(2)}`);
  }
}

async function submitShort(db: Db, getLlm: () => Llm, now: Date, log: (s: string) => void) {
  const cands = await db
    .select({ id: stories.id, json: stories.json, publishedAt: stories.publishedAt, gv: stories.generatorVersion })
    .from(stories)
    .where(and(
      eq(stories.status, 'published'),
      gte(stories.publishedAt, SHORT_SINCE),
      sql`${stories.json}->'short' is null`,
      sql`coalesce((${stories.json}->>'private')::boolean, false) = false`,
    ))
    .orderBy(asc(stories.publishedAt))
    .limit(SHORT_PER_BATCH * 3);
  if (!cands.length) return;
  const newest = Math.max(...cands.map((c) => c.publishedAt?.getTime() ?? 0));
  if (now.getTime() - newest < SHORT_SETTLE_MS) return;
  await db.transaction(async (tx) => {
    const res = (await tx.execute(sql`select pg_try_advisory_xact_lock(${SHORT_LOCK_KEY}) as locked`)) as unknown as { rows: { locked: boolean }[] };
    if (!res.rows[0]?.locked) return;
    const [waiting] = await tx.select({ id: shortJobs.id }).from(shortJobs).where(eq(shortJobs.status, 'submitted')).limit(1);
    if (waiting) return; // one batch at a time
    const tries = new Map<string, number>();
    const past = await tx.select({ ids: shortJobs.storyIds }).from(shortJobs).where(gte(shortJobs.createdAt, SHORT_SINCE));
    for (const p of past) for (const id of p.ids) tries.set(id, (tries.get(id) ?? 0) + 1);
    const todo = cands.filter((c) => (tries.get(c.id) ?? 0) < SHORT_MAX_ATTEMPTS).slice(0, SHORT_PER_BATCH);
    if (!todo.length) return;
    const system = buildSystemPrompt('.').text;
    const reqs = todo.map((c) => ({ customId: shortCustomId(c.id), params: shortRequest(system, c.json, isStorytime(c.gv) ? 'storytime' : undefined) }));
    const worst = reqs.reduce((n, r) => n + shortWorstUsd(r.params), 0);
    const mtd = await monthToDate(tx as unknown as Db, now);
    if (mtd + worst > MONTHLY_CAP) {
      log(`short: skipped ${reqs.length}: month-to-date $${mtd.toFixed(2)} + $${worst.toFixed(2)} would pass $${MONTHLY_CAP}`);
      return;
    }
    const batchId = await getLlm().submitBatch(reqs);
    await tx.insert(shortJobs).values({ batchId, storyIds: todo.map((c) => c.id), createdAt: now });
    log(`short: batch ${batchId} with ${reqs.length} stories (worst case $${worst.toFixed(2)})`);
  });
}
