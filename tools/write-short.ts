// Writes the short version of the newest stories (owner, 2026-12-16: "the first version is everything
// explained in 10 slides max", for the latest 50 stories only). One Sonnet request per story in a
// single Message Batch; each answer is linted like a story (slide 1 text, slide 2 core-idea map, last
// slide the opinion, word limits, banned phrases) and stored as story.json.short. Answers that fail
// lint are left out; running again retries only the stories still without a short version.
//
//   npx tsx --env-file=.env.tmp tools/write-short.ts --dry-run [--latest 50]
//   npx tsx --env-file=.env.tmp tools/write-short.ts --yes [--latest 50] [--max-usd 8] [--batch <id>]
//
// Prints counts, ids and costs only; never story text or secrets.
import { pathToFileURL } from 'node:url';
import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { getDb, type Db } from '../server/db/client.js';
import { stories } from '../server/db/schema.js';
import { anthropicLlm, type BatchEntry, type Llm, type LlmRequest } from '../server/llm.js';
import { recordUsage } from '../server/ledger.js';
import { buildSystemPrompt } from '../server/pipeline/prompt.js';
import { autoFix } from '../server/pipeline/repair.js';
import { CHARS_PER_TOKEN } from '../server/pipeline/generate.js';
import { lintStory } from '../shared/lint.js';
import { SlideSchema, type Slide, type Story } from '../shared/schema.js';
import { MODEL_SONNET, priceUsage } from '../shared/pricing.js';

export const SHORT_TOOL = 'emit_short_version';
export const SHORT_MAX = 10;
const MAX_TOKENS = 9_000;
const ShortSchema = z.object({ slides: z.array(SlideSchema) }).strict();

export const SHORT_RULES = [
  'Write the SHORT VERSION of the story below: a standalone retelling in 8 to 10 slides for a reader who will read only these slides.',
  'Same slide schema and the same writing rules as a full story. Structure:',
  '- Slide 1: a text slide with the central idea (heading, hook, icon, a paragraph of at most 40 words).',
  '- Slide 2: the core-idea mindmap with 5 to 7 branches; every branch `target` is the id of a later slide in THIS short version.',
  '- The middle: the decision, what it rests on (the strongest evidence or number), the trade-off or the alternative not taken, and exactly one `callit` quiz slide.',
  '- The last slide: the opinion slide (stance, why, what would change my mind, 3 or 4 debate prompts). Its stance must add a new insight, never restate slide 1.',
  'Slide ids are short, unique and start with "s-". A hook never repeats its heading.',
  'Use only facts, numbers, quotes and cited URLs that appear in the full story; keep each slide\'s `basis` and `cite` true to the slide it comes from. Add nothing new.',
  'Write fresh connecting prose so each slide makes sense without the slides that were cut. Do not copy a slide whole when it leans on earlier slides.',
  `Answer only by calling ${SHORT_TOOL} with { "slides": [...] }.`,
].join('\n');

export const shortInputSchema = () => zodToJsonSchema(ShortSchema, { $refStrategy: 'none', target: 'jsonSchema7' }) as object;

export function shortRequest(system: string, story: Story): LlmRequest {
  const full = { id: story.id, subjects: story.subjects, competencies: story.competencies, source: story.source, slides: story.slides };
  return {
    model: MODEL_SONNET,
    system: [{ text: system, cache: true }],
    user: `${SHORT_RULES}\n\n<full_story>\n${JSON.stringify(full)}\n</full_story>`,
    maxTokens: MAX_TOKENS,
    tool: { name: SHORT_TOOL, inputSchema: shortInputSchema() },
  };
}

/** Parse, fix and lint a short version against its story. Returns the slides or the failing rules. */
export function checkShort(story: Story, raw: unknown): { ok: true; slides: Slide[] } | { ok: false; why: string } {
  const p = ShortSchema.safeParse(autoFix(raw));
  if (!p.success) return { ok: false, why: `shape: ${p.error.issues.slice(0, 3).map((i) => i.path.join('.')).join(', ')}` };
  const slides = p.data.slides;
  if (slides.length > SHORT_MAX) return { ok: false, why: `${slides.length} slides` };
  if (slides.some((s) => !s.id.startsWith('s-'))) return { ok: false, why: 'ids must start with s-' };
  const urls = new Set<string>([story.source.url, ...JSON.stringify(story.slides).match(/https?:\/\/[^"\s]+/g) ?? []]);
  const report = lintStory({ ...story, slides, related: undefined }, { allowedUrls: urls });
  if (!report.ok) return { ok: false, why: [...new Set(report.errors.map((e) => e.rule))].join(', ') };
  return { ok: true, slides };
}

type Row = { id: string; story: Story };

async function latest(db: Db, n: number): Promise<Row[]> {
  const rows = await db
    .select({ id: stories.id, json: stories.json })
    .from(stories)
    .where(and(eq(stories.status, 'published'), sql`coalesce((${stories.json}->>'private')::boolean, false) = false`))
    .orderBy(desc(sql`${stories.json}->'source'->>'date'`), desc(stories.publishedAt))
    .limit(n);
  return rows.map((r) => ({ id: r.id, story: r.json }));
}

export type ShortDeps = { db: Db; llm?: Llm; log: (s: string) => void; sleep?: (ms: number) => Promise<void> };
export type ShortOpts = { dryRun: boolean; latest: number; maxUsd: number; batchId?: string };

export async function writeShort(d: ShortDeps, o: ShortOpts) {
  const sum = { considered: 0, already: 0, sent: 0, written: 0, failed: 0, skipped: 0, worstUsd: 0, usd: 0, batchId: undefined as string | undefined };
  const rows = await latest(d.db, o.latest);
  sum.considered = rows.length;
  const system = buildSystemPrompt('.').text;
  const reqs: { customId: string; params: LlmRequest }[] = [];
  const byId = new Map<string, Row>();
  for (const r of rows) {
    if (r.story.short?.length) { sum.already++; continue; }
    const params = shortRequest(system, r.story);
    const worst = priceUsage(MODEL_SONNET, {
      input_tokens: Math.ceil(params.user.length / CHARS_PER_TOKEN), cache_creation_input_tokens: Math.ceil(system.length / CHARS_PER_TOKEN), output_tokens: MAX_TOKENS,
    }, { batch: true });
    if (sum.worstUsd + worst > o.maxUsd) { sum.skipped++; continue; }
    sum.worstUsd += worst;
    reqs.push({ customId: `short-${r.id}`, params });
    byId.set(`short-${r.id}`, r);
  }
  d.log(`short: ${rows.length} newest stories; ${sum.already} already have one; ${reqs.length} to write (worst case $${sum.worstUsd.toFixed(2)}); ${sum.skipped} over the cap`);
  if (o.dryRun || (!reqs.length && !o.batchId)) return sum;
  if (!d.llm) throw new Error('short: no LLM client');

  const batchId = o.batchId ?? (await d.llm.submitBatch(reqs));
  sum.batchId = batchId;
  sum.sent = reqs.length;
  d.log(`short: batch ${batchId} with ${reqs.length} requests (resume with --batch ${batchId})`);
  const sleep = d.sleep ?? ((ms: number) => new Promise<void>((res) => setTimeout(res, ms)));
  while ((await d.llm.batchStatus(batchId)) !== 'ended') await sleep(30_000);
  const entries: BatchEntry[] = await d.llm.batchResults(batchId);

  for (const e of entries) {
    const r = byId.get(e.customId);
    if (!r) continue;
    if (e.result) sum.usd += await recordUsage(d.db, { model: MODEL_SONNET, kind: 'story', batch: true, usage: e.result.usage, requestId: e.result.requestId });
    if (!e.result || e.result.toolInput === undefined || e.result.stopReason === 'max_tokens') {
      sum.failed++;
      d.log(`short: no answer for ${r.id} (${e.error ?? e.result?.stopReason})`);
      continue;
    }
    const c = checkShort(r.story, e.result.toolInput);
    if (!c.ok) {
      sum.failed++;
      d.log(`short: lint failed ${r.id}: ${c.why}`);
      continue;
    }
    // jsonb_set keeps the rest of the row as it is now
    await d.db.update(stories).set({ json: sql`jsonb_set(${stories.json}, '{short}', ${JSON.stringify(c.slides)}::jsonb)` }).where(eq(stories.id, r.id));
    sum.written++;
  }
  d.log(`short: ${sum.written} written, ${sum.failed} failed, $${sum.usd.toFixed(2)} spent`);
  return sum;
}

async function main(argv: string[]): Promise<number> {
  const dryRun = argv.includes('--dry-run');
  if (!dryRun && !argv.includes('--yes')) {
    console.error('Refusing to run for real without --yes (calls the Anthropic API). Run with --dry-run first.');
    return 2;
  }
  const arg = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const latestN = Number(arg('--latest') ?? 50);
  const maxUsd = Number(arg('--max-usd') ?? 8);
  if (!(latestN > 0) || !(maxUsd > 0)) throw new Error('--latest and --max-usd must be positive');
  const key = process.env.ANTHROPIC_API_KEY;
  if (!dryRun && !key) throw new Error('ANTHROPIC_API_KEY is not set');
  const res = await writeShort(
    { db: getDb(), llm: key ? anthropicLlm(key) : undefined, log: (s) => console.log(`${new Date().toISOString()} ${s}`) },
    { dryRun, latest: latestN, maxUsd, batchId: arg('--batch') },
  );
  console.log(JSON.stringify(res));
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(e); process.exit(1); });
}
