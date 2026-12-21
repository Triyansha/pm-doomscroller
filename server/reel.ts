// Reels (owner, 2026-12-20): "from now on every new story gets this reel format too". A reel is a ~60 s
// narrated script (shared/reel.ts) where every sentence names a beat; the app's template engine plays it
// (prototype/src/reel), the voice worker adds the audio (tools/reel-voice.py, .github/workflows/reel-voice.yml).
// This file writes the scripts: reelTick runs on cron ticks and app opens (like shortTick, server/short.ts),
// sends the new published stories without a reel as one Message Batch, and a later tick stores the scripts
// that pass checkReel, with the template (world, cast, voice, brand) chosen by server/reel-template.ts.
// tools/write-reels.ts does the same by hand for older stories.
import { and, asc, count, eq, gte, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';
import { zodToJsonSchema } from 'zod-to-json-schema';
import type { Db } from './db/client.js';
import { shortJobs, stories } from './db/schema.js';
import type { BatchEntry, Llm, LlmRequest } from './llm.js';
import { monthToDate, recordUsage } from './ledger.js';
import { MONTHLY_CAP } from './budget.js';
import { bannedRegex, normalizeText, wordCount } from '../shared/lint.js';
import BANNED from '../shared/banned-phrases.json' with { type: 'json' };
import { REEL_VERSION, ReelScriptSchema, reelNumbers, type Reel, type ReelScript } from '../shared/reel.js';
import type { Story } from '../shared/schema.js';
import { MODEL_SONNET, priceUsage } from '../shared/pricing.js';
import { chooseTemplate, resolveBrand, type BrandSource } from './reel-template.js';

const CHARS_PER_TOKEN = 3.5;
export const REEL_TOOL = 'emit_reel_script';
export const REEL_MAX_TOKENS = 4_000;
// 160 words ≈ 60 s at Kokoro's pace (2026-12-21: 195-word reels ran 65–86 s)
export const REEL_WORDS = { min: 100, max: 160, perLine: 22 } as const;
export const REEL_MIN_VISUAL_BEATS = 5;

export const REEL_RULES = [
  'Write a REEL of the story below: a narrated vertical video of about 60 seconds for a reader who will only watch it.',
  'It plays in a cartoon 3D world with a hero character and a sidekick. The camera never moves: every sentence is one still shot, so every sentence must say what the screen shows by naming a beat in `show`.',
  '',
  'Beats (pick the one that best pictures the sentence):',
  '- hero {pose: idle|happy|sad|think|shock}: close on the two characters reacting.',
  '- wide: the whole world, for scene-setting.',
  '- left / right {open?: true, block?: true}: the landmark of one side of the story (named in `sides`). open = its door glows; block = a barrier slams across it.',
  '- big {value, label?}: one big number or word on a sign (value at most 14 characters).',
  '- bars {items: [[label, value text, height 0..1], ...]} (1 to 3 bars): a comparison that rises out of the ground.',
  '- list {items: [...]} (2 to 4 items, at most 28 characters each): signs that appear one by one as the sentence names them.',
  '- date {top, body}: a calendar (top = month and day or a period, body = what happened, at most 20 characters).',
  '- meter {to, prefix?, label?}: a counter counting up to a number (to = the plain number, e.g. 1500000, prefix "$").',
  '- chart {shape: up|down|flat|spike, label?}: a line chart drawing itself.',
  '- twin {a, b}: two things side by side (labels at most 24 characters).',
  '- swarm: many little copies of the hero, for "hundreds of", "everyone", "a million".',
  '- end: the last sentence only, a question to the viewer.',
  '',
  'Writing rules:',
  `- ${REEL_WORDS.min} to ${REEL_WORDS.max} words in total, 10 to 20 sentences, each at most ${REEL_WORDS.perLine} words. Spoken English: short, concrete, present tense, no jargon left unexplained.`,
  '- Open with a hook in the first sentence: the most surprising fact or move. No intro, no outro, no moral.',
  '- At least five sentences use a beat other than hero. Put numbers on screen with big, bars, meter, date or list.',
  '- Use ONLY facts, numbers and names that appear in the story. Every number you write, in text or on a prop, must appear in the story. Never invent a quote. Interpretation must be marked as such ("our read", "the story argues").',
  '- `sides` are the two sides of the story (rivals, before and after, old and new way), at most 18 characters each. `brand` gives their brand colours as #rrggbb only when they are well-known companies, else leave it out.',
  '- The last line uses the end beat and is a question ending with "?". `sticker` is that question in at most 48 characters; `poll` gives two short answers to it.',
  '- `title` is a punchy title for the reel, at most 60 characters.',
  `Answer only by calling ${REEL_TOOL}.`,
].join('\n');

/**
 * The reel writer's own system prompt (owner, 2026-12-21: cost). The story pipeline's system prompt is about
 * 33K tokens of story-writing rules the reel does not need, and in a batch every request paid to cache it,
 * which tripled the cost. The reel's rules travel in the user turn (REEL_RULES).
 */
export const REEL_SYSTEM = [
  'You write narration scripts for PM Doomscroller reels: 60-second narrated cartoon explainers of product and business stories,',
  'for viewers with no background in the field. You are accurate first: you only restate what the story says, in plain spoken English.',
  'Avoid hype words (revolutionary, game-changing, unlock, leverage, delve, seamless) and em-dashes. Answer by calling the tool.',
].join(' ');

export const reelInputSchema = () => zodToJsonSchema(ReelScriptSchema, { $refStrategy: 'none', target: 'jsonSchema7' }) as object;

export function reelRequest(system: string, story: Story): LlmRequest {
  const slides = story.short?.length ? story.short : story.slides;
  const input = { id: story.id, subjects: story.subjects, competencies: story.competencies, source: story.source, slides };
  return {
    model: MODEL_SONNET,
    system: [{ text: system, cache: true }],
    user: `${REEL_RULES}\n\n<story>\n${JSON.stringify(input)}\n</story>`,
    maxTokens: REEL_MAX_TOKENS,
    tool: { name: REEL_TOOL, inputSchema: reelInputSchema() },
  };
}

/** Worst-case batch cost of one reel request. */
export function reelWorstUsd(req: LlmRequest): number {
  const sys = req.system.reduce((n, x) => n + x.text.length, 0);
  return priceUsage(MODEL_SONNET, {
    input_tokens: Math.ceil(req.user.length / CHARS_PER_TOKEN), cache_creation_input_tokens: Math.ceil(sys / CHARS_PER_TOKEN), output_tokens: req.maxTokens,
  }, { batch: true });
}

const BANNED_RES = (BANNED.phrases as Parameters<typeof bannedRegex>[0][]).map((e) => ({ re: bannedRegex(e), text: e.text }));
const numKey = (s: string) => String(Number(s));

/** Every number the story states, plus thousand / million / billion multiples ("$1.5 million" allows 1500000). */
export function storyNumbers(story: Story): Set<string> {
  const { reel: _r, ...rest } = story;
  const text = JSON.stringify(rest).replace(/(\d),(?=\d{3})/g, '$1');
  const out = new Set<string>();
  for (const m of text.matchAll(/\d+(?:\.\d+)?/g)) {
    const n = Number(m[0]);
    if (!Number.isFinite(n)) continue;
    for (const k of [1, 1e3, 1e6, 1e9, 1e12]) out.add(String(Number((n * k).toPrecision(12))));
  }
  return out;
}

/** Parse and check a reel script against its story. Returns the script or the failing rules. */
export function checkReel(story: Story, raw: unknown): { ok: true; script: ReelScript } | { ok: false; why: string } {
  const p = ReelScriptSchema.safeParse(raw);
  if (!p.success) return { ok: false, why: `shape: ${p.error.issues.slice(0, 3).map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}` };
  const s = p.data;
  const why: string[] = [];
  const words = s.lines.reduce((n, l) => n + wordCount(l.text), 0);
  if (words < REEL_WORDS.min || words > REEL_WORDS.max) why.push(`${words} words`);
  const long = s.lines.findIndex((l) => wordCount(l.text) > REEL_WORDS.perLine);
  if (long >= 0) why.push(`line ${long + 1} too long`);
  const last = s.lines[s.lines.length - 1]!;
  if (last.show.beat !== 'end' || !last.text.trim().endsWith('?')) why.push('last line must be the end beat and a question');
  if (s.lines.slice(0, -1).some((l) => l.show.beat === 'end')) why.push('end beat before the last line');
  if (s.lines.filter((l) => l.show.beat !== 'hero' && l.show.beat !== 'end').length < REEL_MIN_VISUAL_BEATS) why.push('too few visual beats');
  const known = storyNumbers(story);
  const unknown = reelNumbers(s).filter((n) => !known.has(numKey(n)));
  for (const l of s.lines) if (l.show.beat === 'meter' && !known.has(numKey(String(l.show.to)))) unknown.push(String(l.show.to));
  if (unknown.length) why.push(`numbers not in the story: ${[...new Set(unknown)].slice(0, 5).join(', ')}`);
  const all = normalizeText([s.title, s.sticker, ...s.lines.map((l) => l.text)].join(' '));
  const hit = BANNED_RES.find((b) => b.re.test(all));
  if (hit) why.push(`banned: ${hit.text}`);
  return why.length ? { ok: false, why: why.join('; ') } : { ok: true, script: s };
}

/** The stored reel: the script plus the template for this story. */
export function makeReel(story: Story, script: ReelScript, reelCount: number, companies: BrandSource[] = []): Reel {
  const t = chooseTemplate(story, reelCount);
  const brand = resolveBrand(script, companies);
  const { brand: _b, ...rest } = script;
  return { v: REEL_VERSION, ...rest, ...(brand ? { brand } : {}), world: t.world, cast: t.cast, voice: t.voice };
}

export const reelCustomId = (storyRowId: string) => `reel-${storyRowId}`;

/** How many stories already have a reel: drives the cast and voice rotation. */
export async function reelCount(db: Db): Promise<number> {
  const [r] = await db.select({ n: count() }).from(stories).where(sql`${stories.json}->'reel' is not null`);
  return Number(r?.n ?? 0);
}

/** Applies one batch's answers: check each, store the passing ones. Returns counts and the USD recorded. */
export async function applyReelResults(db: Db, entries: BatchEntry[], log: (s: string) => void = () => {}) {
  let written = 0;
  let failed = 0;
  let usd = 0;
  let n = await reelCount(db);
  for (const e of entries) {
    if (!e.customId.startsWith('reel-')) continue;
    const id = e.customId.slice('reel-'.length);
    if (e.result) usd += await recordUsage(db, { model: MODEL_SONNET, kind: 'story', batch: true, usage: e.result.usage, requestId: e.result.requestId });
    const [row] = await db.select({ json: stories.json }).from(stories).where(eq(stories.id, id));
    if (!row) continue;
    if (!e.result || e.result.toolInput === undefined || e.result.stopReason === 'max_tokens') {
      failed++;
      log(`reel: no answer for ${id} (${e.error ?? e.result?.stopReason})`);
      continue;
    }
    const c = checkReel(row.json, e.result.toolInput);
    if (!c.ok) {
      failed++;
      log(`reel: check failed ${id}: ${c.why}`);
      continue;
    }
    const reel = makeReel(row.json, c.script, n++);
    // jsonb_set keeps the rest of the row as it is now
    await db.update(stories).set({ json: sql`jsonb_set(${stories.json}, '{reel}', ${JSON.stringify(reel)}::jsonb)` }).where(eq(stories.id, id));
    written++;
  }
  return { written, failed, usd };
}

/** Stories published from here on get a reel automatically; older ones only by hand (tools/write-reels.ts). */
export const REEL_SINCE = new Date('2026-12-21T00:00:00Z');
/** A story whose reel failed this many batches is left without one. */
export const REEL_MAX_ATTEMPTS = 2;
export const REEL_PER_BATCH = 20;
/** Wait this long after the newest publish, so the stories of one run go in one batch. */
export const REEL_SETTLE_MS = 5 * 60_000;
export const REEL_GIVE_UP_MS = 24 * 3_600_000;
const LEASE_MS = 4 * 60_000;
export const REEL_LOCK_KEY = 0x706d726c; // "pmrl"

/**
 * One tick: apply any ended reel batch, then (when none is waiting) submit the stories that still need
 * one. Errors are logged, never thrown. Cheap when there is nothing to do.
 */
export async function reelTick(o: { db: Db; getLlm: () => Llm; now: Date; log?: (s: string) => void }): Promise<void> {
  const log = o.log ?? ((s: string) => console.log(s));
  try {
    await collectReels(o.db, o.getLlm, o.now, log);
    await submitReels(o.db, o.getLlm, o.now, log);
  } catch (e) {
    console.error('reel: tick failed', e instanceof Error ? e.message : e);
  }
}

const isReel = eq(shortJobs.kind, 'reel');

async function collectReels(db: Db, getLlm: () => Llm, now: Date, log: (s: string) => void) {
  const leaseFree = or(isNull(shortJobs.leaseUntil), lt(shortJobs.leaseUntil, now));
  const claimed = await db
    .update(shortJobs)
    .set({ leaseUntil: new Date(now.getTime() + LEASE_MS) })
    .where(and(isReel, eq(shortJobs.status, 'submitted'), leaseFree))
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
      log(`reel: batchStatus(${j.batchId}) failed, will retry`);
    }
    if (state !== 'ended') {
      const late = now.getTime() - j.createdAt.getTime() >= REEL_GIVE_UP_MS;
      await db.update(shortJobs).set(late ? { status: 'failed', leaseUntil: null, finishedAt: now } : { leaseUntil: null }).where(own);
      continue;
    }
    const r = await applyReelResults(db, await llm.batchResults(j.batchId), log);
    await db.update(shortJobs).set({ status: 'done', leaseUntil: null, finishedAt: now, written: r.written, failed: r.failed }).where(own);
    log(`reel: batch ${j.batchId}: ${r.written} written, ${r.failed} failed, $${r.usd.toFixed(2)}`);
  }
}

async function submitReels(db: Db, getLlm: () => Llm, now: Date, log: (s: string) => void) {
  const cands = await db
    .select({ id: stories.id, json: stories.json, publishedAt: stories.publishedAt })
    .from(stories)
    .where(and(
      eq(stories.status, 'published'),
      isNotNull(stories.publishedAt),
      gte(stories.publishedAt, REEL_SINCE),
      sql`${stories.json}->'reel' is null`,
      sql`coalesce((${stories.json}->>'private')::boolean, false) = false`,
    ))
    .orderBy(asc(stories.publishedAt))
    .limit(REEL_PER_BATCH * 3);
  if (!cands.length) return;
  const newest = Math.max(...cands.map((c) => c.publishedAt?.getTime() ?? 0));
  if (now.getTime() - newest < REEL_SETTLE_MS) return;
  await db.transaction(async (tx) => {
    const res = (await tx.execute(sql`select pg_try_advisory_xact_lock(${REEL_LOCK_KEY}) as locked`)) as unknown as { rows: { locked: boolean }[] };
    if (!res.rows[0]?.locked) return;
    const [waiting] = await tx.select({ id: shortJobs.id }).from(shortJobs).where(and(isReel, eq(shortJobs.status, 'submitted'))).limit(1);
    if (waiting) return; // one batch at a time
    const tries = new Map<string, number>();
    const past = await tx.select({ ids: shortJobs.storyIds }).from(shortJobs).where(and(isReel, gte(shortJobs.createdAt, REEL_SINCE)));
    for (const p of past) for (const id of p.ids) tries.set(id, (tries.get(id) ?? 0) + 1);
    const todo = cands.filter((c) => (tries.get(c.id) ?? 0) < REEL_MAX_ATTEMPTS).slice(0, REEL_PER_BATCH);
    if (!todo.length) return;
    const system = REEL_SYSTEM;
    const reqs = todo.map((c) => ({ customId: reelCustomId(c.id), params: reelRequest(system, c.json) }));
    const worst = reqs.reduce((n, r) => n + reelWorstUsd(r.params), 0);
    const mtd = await monthToDate(tx as unknown as Db, now);
    if (mtd + worst > MONTHLY_CAP) {
      log(`reel: skipped ${reqs.length}: month-to-date $${mtd.toFixed(2)} + $${worst.toFixed(2)} would pass $${MONTHLY_CAP}`);
      return;
    }
    const batchId = await getLlm().submitBatch(reqs);
    await tx.insert(shortJobs).values({ kind: 'reel', batchId, storyIds: todo.map((c) => c.id), createdAt: now });
    log(`reel: batch ${batchId} with ${reqs.length} stories (worst case $${worst.toFixed(2)})`);
  });
}

/* ---------------- audio storage (private Vercel Blob, like the PDFs) ---------------- */

export const REEL_AUDIO_MAX_BYTES = 3 * 1024 * 1024;
export const reelBlobPath = (storyRowId: string, tag: string) => `reel/${storyRowId}-${tag}.mp3`;

/** The two Blob calls reel audio needs; production uses vercelReelBlob(), tests an in-memory fake. */
export interface ReelBlob {
  put(pathname: string, body: Uint8Array): Promise<void>;
  get(pathname: string): Promise<{ stream: ReadableStream<Uint8Array>; size: number } | null>;
}

/** Vercel Blob, private access, audio/mpeg. The token is BLOB_READ_WRITE_TOKEN (read by @vercel/blob). */
export function vercelReelBlob(): ReelBlob {
  const lib = () => import('@vercel/blob');
  return {
    async put(pathname, body) {
      const { put } = await lib();
      await put(pathname, Buffer.from(body), { access: 'private', contentType: 'audio/mpeg', addRandomSuffix: false, allowOverwrite: true });
    },
    async get(pathname) {
      const { get } = await lib();
      const r = await get(pathname, { access: 'private', useCache: false });
      if (!r || r.statusCode !== 200) return null;
      return { stream: r.stream, size: r.blob.size };
    },
  };
}
