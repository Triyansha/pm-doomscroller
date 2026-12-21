// The ask job (owner-only "ask by voice", research/voice-ask-plan.md). startAsk matches the question
// to published stories first; with no match it creates an ask_jobs row, which the app's poll moves
// one state per stepAsk call:
//
//   finding → writing   one Sonnet call with web search (find.ts) picks up to 3 articles. None →
//                       failed. An article whose normalized URL is already a published story's
//                       source.url → ready with that story (no write).
//   writing → ready     read the current article (robots, safe fetch, extraction). Unreadable → the
//                       next candidate (stays writing; none left → failed). Readable → queue the full
//                       story like a pasted link (submitUrl), write an 8–10 slide storytime story
//                       (standard API, ASK_MAX_TOKENS), lint, and at most one slide repair in the
//                       same call; more than 10 slides is a failure too, fixed by one whole rewrite
//                       instead. No repair or rewrite once ASK_STEP_BUDGET_MS of the step have
//                       passed. Pass → a private published story (id `ask-<slug>`, generator_version
//                       ending '+ask'). Still failing → failed with the article kept, so the app can
//                       link to it. Before any fetch, a candidate on Substack, Medium or Stratechery,
//                       a paywalled host (submit.ts isPaywalled), or a known source with paywall
//                       'full' or tos_automation 'restricted' counts as unreadable; a known source
//                       gives the story its embed policy and paywall.
//
// Lease: the pdf job pattern (server/pdf/job.ts): claim lease_until (ASK_LEASE_SECONDS, longer than
// the function's maxDuration) with a compare-and-set on (status, lease free), write the result with
// a compare-and-set on (status, lease). Two concurrent calls advance once. Every claim adds one to
// `claims` (reset when the status moves on); a status claimed ASK_MAX_CLAIMS times already fails on
// the next claim without a model call, so a step that crashes, times out or cannot write its result
// is never re-billed without end. Every model call has a 120 s limit and no SDK retries (ASK_CALL).
// A failing finding step throws (500): the next poll retries it, bounded by the same count. An open
// job older than ASK_EXPIRE_MS fails without a model call.
//
// Ledger: every model call writes a cost_ledger row (kind 'ask') when it is made; the job's usd is
// the sum of its calls (the match before the job is not part of it).
//
// retireAnswered (called from shortTick): a quick story is retired once the full public story from
// the same article URL is published. It reads only the published quick stories, then the public
// stories at their URLs.
//
// Never log the question, the article or model text: ids, statuses, rule ids and USD only.
import { and, desc, eq, gte, inArray, isNull, like, notLike, or, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { askJobs, items, sources, stories } from '../db/schema.js';
import type { Llm, LlmRequest, LlmResult } from '../llm.js';
import type { LookupFn } from '../http.js';
import { monthToDate, recordUsage } from '../ledger.js';
import { MONTHLY_CAP } from '../budget.js';
import { isPaywalled, submitUrl } from '../submit.js';
import { safeErr } from '../pdf/safe-err.js';
import { readArticle } from '../pipeline/extract.js';
import { generatorVersion, PAYWALL, prepareGeneration, requestWorstCase, STORY_EFFORT } from '../pipeline/generate.js';
import { platformOf } from '../pipeline/platform.js';
import { buildUserMessage, STORY_TOOL } from '../pipeline/prompt.js';
import { rulesOf, sharedGrounding, validateResult, validationCtx, withReport, type Verdict } from '../pipeline/collect.js';
import { applyFixes, buildRepairRequest, repairTargets } from '../pipeline/repair.js';
import { themeFor } from '../pipeline/publish.js';
import { matchStories } from './match.js';
import { ASK_CALL, findArticles, type AskArticle } from './find.js';
import { MODEL_SONNET } from '../../shared/pricing.js';
import { normalizeUrl } from '../../shared/url-normalize.js';
import { registrableDomain } from '../../shared/url.js';
import type { EmbedPolicy, Story } from '../../shared/schema.js';

export const ASK_DAILY_LIMIT = 10;
export const ASK_WORST_USD = 0.50;
export const ASK_MAX_TOKENS = 9000;
export const ASK_MAX_QUESTION = 300;
/** A repeat of the same question within this window returns the open job instead of a new one. */
export const ASK_REUSE_MS = 10 * 60_000;
/** Marks quick stories in generator_version. */
export const ASK_TAG = '+ask';
/** The ask lease: longer than the step route's maxDuration (300 s), so a running step is never claimed twice. */
export const ASK_LEASE_SECONDS = 310;
/** Claims of one status before the next claim fails the job (a crash, a time-out or a lost write each use one). */
export const ASK_MAX_CLAIMS = 3;
/** No repair or rewrite once this much of the writing step has passed (each call may take 120 s). */
export const ASK_STEP_BUDGET_MS = 150_000;
/** An open job this old fails at its next step and is no longer picked up after a reload. */
export const ASK_EXPIRE_MS = 3_600_000;

export const ASK_REASONS = {
  notFound: "couldn't find a solid article on that",
  unreadable: "couldn't read an article on that",
  unwritten: "couldn't write it; here is the article",
  daily: `already ${ASK_DAILY_LIMIT} new topics in the last 24 hours; try again later`,
  monthly: `monthly budget reached ($${MONTHLY_CAP}); try next month`,
  empty: 'say or type a question',
  unfinished: "couldn't finish that; try again",
  expired: 'that request expired; ask again',
} as const;

export type AskStatus = 'finding' | 'writing' | 'ready' | 'failed';
const OPEN: AskStatus[] = ['finding', 'writing'];

export type AskCtx = {
  db: Db; llm: Llm; now: Date; fetcher: typeof fetch; lookup?: LookupFn;
  /** Milliseconds for the step's own time budget (ASK_STEP_BUDGET_MS); Date.now by default. */
  clock?: () => number;
};
export type AskJobView = { id: string; status: string; article?: AskArticle; storyId?: string; reason?: string };
type AskJob = typeof askJobs.$inferSelect;
type ItemRow = typeof items.$inferSelect;

export type StartResult =
  | { kind: 'match'; ids: string[] }
  | { kind: 'job'; job: AskJobView }
  | { kind: 'refused'; reason: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function viewOf(j: AskJob): AskJobView {
  return {
    id: j.id,
    status: j.status,
    ...(j.article ? { article: j.article } : {}),
    ...(j.storyId ? { storyId: j.storyId } : {}),
    ...(j.reason ? { reason: j.reason } : {}),
  };
}

async function jobRow(db: Db, id: string): Promise<AskJob | undefined> {
  if (!UUID_RE.test(id)) return undefined;
  return (await db.select().from(askJobs).where(eq(askJobs.id, id)))[0];
}

export async function getAsk(db: Db, id: string): Promise<AskJobView | null> {
  const j = await jobRow(db, id);
  return j ? viewOf(j) : null;
}

/** The newest job still finding or writing (and not expired), so the app can pick it up again after a reload. */
export async function latestOpenAsk(db: Db, now: Date = new Date()): Promise<AskJobView | null> {
  const [j] = await db
    .select()
    .from(askJobs)
    .where(and(inArray(askJobs.status, OPEN), gte(askJobs.createdAt, new Date(now.getTime() - ASK_EXPIRE_MS))))
    .orderBy(desc(askJobs.createdAt))
    .limit(1);
  return j ? viewOf(j) : null;
}

/** The open job for the same question (last 10 min, no model call); else match; else the limits; else a new job. */
export async function startAsk(d: AskCtx, question: string): Promise<StartResult> {
  const q = question.trim().slice(0, ASK_MAX_QUESTION);
  if (!q) return { kind: 'refused', reason: ASK_REASONS.empty };
  const { db, now } = d;

  const [open] = await db
    .select()
    .from(askJobs)
    .where(and(eq(askJobs.question, q), inArray(askJobs.status, OPEN), gte(askJobs.createdAt, new Date(now.getTime() - ASK_REUSE_MS))))
    .orderBy(desc(askJobs.createdAt))
    .limit(1);
  if (open) return { kind: 'job', job: viewOf(open) };

  const m = await matchStories(db, d.llm, q);
  if (m.ids.length) return { kind: 'match', ids: m.ids };

  const [day] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(askJobs)
    .where(gte(askJobs.createdAt, new Date(now.getTime() - 24 * 3_600_000)));
  if ((day?.n ?? 0) >= ASK_DAILY_LIMIT) return { kind: 'refused', reason: ASK_REASONS.daily };
  if ((await monthToDate(db, now)) + ASK_WORST_USD > MONTHLY_CAP) return { kind: 'refused', reason: ASK_REASONS.monthly };

  const [row] = await db.insert(askJobs).values({ question: q, createdAt: now }).returning();
  return { kind: 'job', job: viewOf(row!) };
}

// ---------------------------------------------------------------------------------------------
// Steps

type Outcome = {
  next: AskStatus;
  article?: AskArticle;
  candidates?: AskArticle[];
  storyId?: string;
  reason?: string;
  attempts?: number;
  publish?: { story: Story; report: Verdict['report']; attempts: number; generatorVersion: string };
};

const failed = (reason: string, article?: AskArticle): Outcome => ({ next: 'failed', reason, ...(article ? { article } : {}) });

/** The published story (json id) whose source URL is one of the articles, best article first. */
async function storyForArticles(db: Db, articles: AskArticle[]): Promise<string | null> {
  const rows = await db
    .select({ id: sql<string>`${stories.json}->>'id'`, url: sql<string | null>`${stories.json}->'source'->>'url'` })
    .from(stories)
    .where(eq(stories.status, 'published'));
  const byUrl = new Map<string, string>();
  for (const r of rows) {
    const n = r.url ? normalizeUrl(r.url) : null;
    if (n && r.id && !byUrl.has(n)) byUrl.set(n, r.id);
  }
  for (const a of articles) {
    const hit = byUrl.get(normalizeUrl(a.url) ?? '');
    if (hit) return hit;
  }
  return null;
}

async function findStep(d: AskCtx, job: AskJob, spend: (r: LlmResult) => Promise<void>): Promise<Outcome> {
  const r = await findArticles(d.llm, job.question, d.now);
  await spend({ usage: r.usage, requestId: r.requestId } as LlmResult);
  if (!r.articles.length) return failed(ASK_REASONS.notFound);
  const have = await storyForArticles(d.db, r.articles);
  if (have) return { next: 'ready', storyId: have, candidates: r.articles, article: r.articles[0] };
  return { next: 'writing', candidates: r.articles, article: r.articles[0] };
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'story';

/** `id`, or `id-2`, `id-3`, ... when a story row already uses it (any status). */
async function uniqueAskId(db: Db, id: string): Promise<string> {
  const taken = async (cand: string) =>
    (await db.select({ id: stories.id }).from(stories).where(sql`${stories.json}->>'id' = ${cand}`).limit(1)).length > 0;
  let cand = id;
  for (let i = 2; await taken(cand); i++) cand = `${id}-${i}`;
  return cand;
}

/** A quick version has at most this many slides (spec: 8–10; lint alone allows 8–60). */
export const QUICK_MAX_SLIDES = 10;
export const QUICK_LENGTH_RULE = 'quick-length';

/** Adds a quick-length error to a verdict whose story has more than QUICK_MAX_SLIDES slides. */
function quickLength(v: Verdict): Verdict {
  const slides = (v.ok ? v.story : (v.json as { slides?: unknown } | null))?.slides;
  const n = Array.isArray(slides) ? slides.length : 0;
  if (n <= QUICK_MAX_SLIDES) return v;
  const err = {
    rule: QUICK_LENGTH_RULE,
    text: `the quick version has ${n} slides; rewrite it in 8 to ${QUICK_MAX_SLIDES} slides (one storytime beat per slide or two), keeping slide 1, the mindmap and the closing opinion slide`,
  };
  return v.ok
    ? { ok: false, json: v.story, report: { ok: false, errors: [err], warnings: v.report.warnings } }
    : { ...v, report: { ...v.report, ok: false, errors: [...v.report.errors, err] } };
}

type SourceRow = Pick<typeof sources.$inferSelect, 'domain' | 'homepageUrl' | 'feedUrl' | 'paywall' | 'tosAutomation' | 'embedPolicy'>;

const hostOf = (u: string | null | undefined): string | null => {
  if (!u) return null;
  try {
    return new URL(u.includes('://') ? u : `https://${u}`).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
};

/** The known `sources` row for the article's host: same host first, else same registrable domain. */
async function knownSource(db: Db, url: string): Promise<SourceRow | undefined> {
  const host = hostOf(url);
  if (!host) return undefined;
  const reg = registrableDomain(url);
  const rows = await db
    .select({ domain: sources.domain, homepageUrl: sources.homepageUrl, feedUrl: sources.feedUrl, paywall: sources.paywall, tosAutomation: sources.tosAutomation, embedPolicy: sources.embedPolicy })
    .from(sources)
    .where(or(sql`${sources.domain} is not null`, sql`${sources.homepageUrl} is not null`));
  const hosts = (r: SourceRow) => [hostOf(r.domain), hostOf(r.homepageUrl)].filter((h): h is string => !!h);
  return rows.find((r) => hosts(r).includes(host)) ?? rows.find((r) => hosts(r).some((h) => registrableDomain(`https://${h}`) === reg));
}

/** Why the article may not be read (pasted-link rules), before any request to it; null when it may. */
async function refusal(db: Db, url: string, src: SourceRow | undefined): Promise<string | null> {
  const platform = platformOf(src ?? { feedUrl: null, domain: null, homepageUrl: null }, url);
  if (platform !== 'company') return platform;
  if (await isPaywalled(db, url)) return 'paywalled';
  if (src?.paywall === 'full') return 'paywalled';
  if (src?.tosAutomation === 'restricted') return 'restricted';
  return null;
}

async function writeStep(d: AskCtx, job: AskJob, spend: (r: LlmResult) => Promise<void>, started: number): Promise<Outcome> {
  const { db } = d;
  const clock = d.clock ?? Date.now;
  const candidates = job.candidates?.length ? job.candidates : job.article ? [job.article] : [];
  const article = job.article ?? candidates[0];
  if (!article) return failed(ASK_REASONS.unreadable);

  const unreadable = (why: string): Outcome => {
    const i = candidates.findIndex((c) => c.url === article.url);
    const next = candidates[i + 1];
    console.log(JSON.stringify({ evt: 'ask_job', id: job.id, unreadable: why, next: !!next }));
    return next ? { next: 'writing', article: next } : failed(ASK_REASONS.unreadable, article);
  };
  const src = await knownSource(db, article.url);
  const refused = await refusal(db, article.url, src);
  if (refused) return unreadable(refused);

  const read = await readArticle({ runId: `ask:${job.id}`, fetcher: d.fetcher, lookup: d.lookup, log: async () => {} }, article.url);
  const text = read.text?.trim();
  if (!text) return unreadable(read.reason ?? 'empty');
  const embedPolicy = (src?.embedPolicy ?? 'external') as EmbedPolicy;
  const paywall = src ? PAYWALL[src.paywall] ?? 'free' : 'free';

  // The full story follows at the next run, like a pasted link. Not an error for the job either way.
  try {
    const s = await submitUrl(db, { fetcher: d.fetcher, lookup: d.lookup, now: d.now }, article.url);
    if (s.status !== 'queued' && s.status !== 'duplicate') console.log(JSON.stringify({ evt: 'ask_job', id: job.id, submit: s.status }));
  } catch (e) {
    console.error(`ask job ${job.id}: queueing the full story failed: ${safeErr(e)}`);
  }

  const date = article.date ?? read.publishedAt?.slice(0, 10) ?? d.now.toISOString().slice(0, 10);
  const prep = await prepareGeneration(db);
  const user = buildUserMessage(
    { title: article.title, publisher: article.publisher, date, text, url: article.url, embedPolicy, paywall, arc: 'storytime', quick: true },
    { length: 10, competencies: [] },
    [],
  );
  const req: LlmRequest = {
    model: MODEL_SONNET, system: [{ text: prep.system.text, cache: true }], user, maxTokens: ASK_MAX_TOKENS,
    tool: { name: STORY_TOOL, inputSchema: prep.inputSchema }, effort: STORY_EFFORT, ...ASK_CALL,
  };
  if ((await monthToDate(db, d.now)) + requestWorstCase(req, { batch: false }) > MONTHLY_CAP) return failed(ASK_REASONS.monthly, article);

  // Grounding: the extracted article stands in for an items row (the story row's item_id stays null).
  const item = { url: article.url, text, title: article.title, excerpt: null, sourceId: '', publishedAt: null } as unknown as ItemRow;
  const base = validationCtx(item, await sharedGrounding(db));
  const vctx = {
    ...base,
    source: { url: article.url, publisher: article.publisher, date, title: article.title, embedPolicy },
    private: true,
  };

  const first = await d.llm.create(req);
  await spend(first);
  let v = quickLength(validateResult({ result: first }, vctx));
  let attempts = 1;
  if (!v.ok) {
    // Too many slides: a whole rewrite (emit_story again with the report), since cutting slides is not a
    // slide-level fix. Otherwise a slide repair when every error points at a slide (repair.ts).
    const rewrite = v.report.errors.some((e) => e.rule === QUICK_LENGTH_RULE);
    const targets = rewrite ? null : repairTargets(v.json, v.report);
    const late = clock() - started > ASK_STEP_BUDGET_MS;
    console.log(JSON.stringify({ evt: 'ask_job', id: job.id, lint: rulesOf(v.report), repair: late ? 'late' : rewrite ? 'rewrite' : targets ? 'slides' : 'none' }));
    if (late) {
      // no time left for a second call inside the function's 300 s
    } else if (rewrite) {
      attempts = 2;
      const again = await d.llm.create({ ...req, user: withReport(req.user, v.report) });
      await spend(again);
      v = quickLength(validateResult({ result: again }, vctx));
    } else if (targets) {
      attempts = 2;
      const fix = await d.llm.create(buildRepairRequest(req, v.json, v.report, targets));
      await spend(fix);
      const entry = fix.toolInput !== undefined && fix.stopReason !== 'max_tokens'
        ? { result: { ...fix, toolInput: applyFixes(v.json, fix.toolInput) } }
        : { result: fix };
      v = quickLength(validateResult(entry, vctx));
    }
  }
  if (!v.ok) {
    console.log(JSON.stringify({ evt: 'ask_job', id: job.id, failed: rulesOf(v.report) }));
    return { ...failed(ASK_REASONS.unwritten, article), attempts };
  }
  const gv = generatorVersion(MODEL_SONNET, prep.system.version, prep.guideV) + ASK_TAG;
  return { next: 'ready', article, attempts, publish: { story: v.story, report: v.report, attempts, generatorVersion: gv } };
}

// ---------------------------------------------------------------------------------------------
// Runner

const leaseFree = sql`(${askJobs.leaseUntil} is null or ${askJobs.leaseUntil} < now())`;
const leaseExpiry = sql`date_trunc('milliseconds', now() + interval '${sql.raw(String(ASK_LEASE_SECONDS))} seconds')`;

export class AskJobNotFound extends Error {
  override name = 'AskJobNotFound';
  constructor(id: string) {
    super(`ask job ${id} not found`);
  }
}

/** One step of the job (header comment). Returns its view afterwards; a finished or leased job is returned as it is. */
export async function stepAsk(d: AskCtx, id: string): Promise<AskJobView> {
  const { db } = d;
  const job0 = await jobRow(db, id);
  if (!job0) throw new AskJobNotFound(id);
  const from = job0.status as AskStatus;
  if (!OPEN.includes(from)) return viewOf(job0);
  const started = (d.clock ?? Date.now)();
  const [claimed] = await db
    .update(askJobs)
    .set({ leaseUntil: leaseExpiry, claims: sql`${askJobs.claims} + 1` })
    .where(and(eq(askJobs.id, id), eq(askJobs.status, from), leaseFree))
    .returning();
  const current = async () => viewOf((await jobRow(db, id)) ?? job0);
  if (!claimed) return current();
  const at = and(eq(askJobs.id, id), eq(askJobs.status, from), eq(askJobs.leaseUntil, claimed.leaseUntil!));

  // Too old, or this status claimed too often: failed without a model call (a plain update, not the
  // publish transaction, so a database error there cannot keep the job open).
  const stop = d.now.getTime() - claimed.createdAt.getTime() > ASK_EXPIRE_MS ? ASK_REASONS.expired
    : claimed.claims > ASK_MAX_CLAIMS ? ASK_REASONS.unfinished : null;
  if (stop) {
    await db.update(askJobs).set({ status: 'failed', reason: stop, leaseUntil: null, finishedAt: d.now }).where(at);
    console.log(JSON.stringify({ evt: 'ask_job', id, from, to: 'failed', stop: stop === ASK_REASONS.expired ? 'expired' : 'claims', claims: claimed.claims }));
    return current();
  }

  // Each call is a real spend: its ledger row is written now, whatever happens to the step.
  let usd = 0;
  const spend = async (r: LlmResult) => {
    usd += await recordUsage(db, { model: MODEL_SONNET, kind: 'ask', batch: false, usage: r.usage, requestId: r.requestId });
  };

  let out: Outcome;
  try {
    out = from === 'finding' ? await findStep(d, claimed, spend) : await writeStep(d, claimed, spend, started);
  } catch (e) {
    console.error(`ask job ${id}: ${from} step failed: ${safeErr(e)}`);
    if (from === 'finding') {
      // An API error, overload or time-out is not "nothing found": release the lease and let the next
      // poll try again (bounded by ASK_MAX_CLAIMS).
      await db.update(askJobs).set({ leaseUntil: null, usd: sql`${askJobs.usd} + ${usd}` }).where(at).catch(() => {});
      throw new Error(`ask job ${id}: finding failed (${safeErr(e)})`);
    }
    out = failed(ASK_REASONS.unwritten, claimed.article ?? undefined);
  }

  const done = out.next === 'ready' || out.next === 'failed';
  try {
    await db.transaction(async (tx) => {
      let storyId = out.storyId;
      if (out.publish) storyId = await publishStory(tx as unknown as Db, out.publish, d.now);
      const moved = await tx
        .update(askJobs)
        .set({
          status: out.next,
          leaseUntil: null,
          usd: sql`${askJobs.usd} + ${usd}`,
          ...(out.next !== from ? { claims: 0 } : {}),
          ...(out.article ? { article: out.article } : {}),
          ...(out.candidates ? { candidates: out.candidates } : {}),
          ...(storyId ? { storyId } : {}),
          ...(out.reason ? { reason: out.reason } : {}),
          ...(out.attempts ? { attempts: out.attempts } : {}),
          ...(done ? { finishedAt: d.now } : {}),
        })
        .where(at)
        .returning({ id: askJobs.id });
      if (!moved.length) throw new LeaseLost();
    });
  } catch (e) {
    if (e instanceof LeaseLost) return current();
    console.error(`ask job ${id}: ${from} → ${out.next} write failed: ${safeErr(e)}`);
    await db.update(askJobs).set({ leaseUntil: null }).where(at).catch(() => {});
    throw new Error(`ask job ${id}: database error (${safeErr(e)})`);
  }
  if (out.next !== from) console.log(JSON.stringify({ evt: 'ask_job', id, from, to: out.next, usd: Number(usd.toFixed(4)) }));
  return current();
}

class LeaseLost extends Error {}

async function publishStory(tx: Db, p: NonNullable<Outcome['publish']>, now: Date): Promise<string> {
  const id = await uniqueAskId(tx, `ask-${slug(p.story.id)}`);
  const theme = themeFor(p.story.subjects[0] ?? id);
  const json: Story = { ...p.story, id, theme, private: true };
  await tx.insert(stories).values({
    itemId: null, json, theme, competencies: json.competencies, subjects: json.subjects, mentions: json.mentions ?? [],
    status: 'published', publishedAt: now, generatorVersion: p.generatorVersion, lintReport: p.report, attempts: p.attempts,
  });
  return id;
}

// ---------------------------------------------------------------------------------------------
// Retire

/** Retires quick (+ask) stories whose article now has a public published story. Returns how many. */
export async function retireAnswered(db: Db): Promise<number> {
  const srcUrl = sql<string | null>`${stories.json}->'source'->>'url'`;
  const quick = await db
    .select({ id: stories.id, url: srcUrl })
    .from(stories)
    .where(and(eq(stories.status, 'published'), like(stories.generatorVersion, `%${ASK_TAG}`)));
  if (!quick.length) return 0;
  const raw = quick.map((r) => r.url).filter((u): u is string => !!u);
  const norms = [...new Set(raw.map((u) => normalizeUrl(u)).filter((u): u is string => !!u))];
  if (!norms.length) return 0;
  // the public stories at those URLs: by their item's normalized URL, or by the story's own source URL
  const pub = await db
    .select({ n: items.normalizedUrl, url: srcUrl })
    .from(stories)
    .leftJoin(items, eq(stories.itemId, items.id))
    .where(and(
      eq(stories.status, 'published'),
      sql`coalesce((${stories.json}->>'private')::boolean, false) = false`,
      or(isNull(stories.generatorVersion), notLike(stories.generatorVersion, `%${ASK_TAG}`)),
      or(inArray(items.normalizedUrl, norms), inArray(srcUrl, [...new Set([...raw, ...norms])])),
    ));
  const publicUrls = new Set(pub.flatMap((r) => [r.n, r.url ? normalizeUrl(r.url) : null]).filter((u): u is string => !!u));
  const ids = quick.filter((r) => r.url && publicUrls.has(normalizeUrl(r.url) ?? '')).map((r) => r.id);
  if (!ids.length) return 0;
  const done = await db
    .update(stories)
    .set({ status: 'retired' })
    .where(and(inArray(stories.id, ids), eq(stories.status, 'published')))
    .returning({ id: stories.id });
  if (done.length) console.log(JSON.stringify({ evt: 'ask_retired', n: done.length }));
  return done.length;
}
