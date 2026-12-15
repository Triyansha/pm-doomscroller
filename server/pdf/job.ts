// PDF story job (TD §4.11 "Send → story flow", Task 24). After intake (Task 23) queues a
// pdf_jobs row, stepJob() moves it one state per call:
//
//   queued   → reading   chunk the text and pick the length with one Haiku triage (Task 15's
//                        prompt and schema, for a single item). A triage error falls back to 25
//                        slides; it never fails the job (the owner asked for this story).
//   reading  → writing   submit ONE Message Batch request (Sonnet 5.5, emit_story via auto + instruction, cached
//                        system prompt, the PDF text fenced as <source>). Controller ruling: a
//                        40–60 slide story needs ~20K output tokens, which streamed on the
//                        standard API takes longer than the 280 s lease and the 300 s function
//                        limit, so the writer runs as a batch (a few minutes, half price). No web
//                        search: a batch cannot continue a pause_turn.
//   writing  → checking  poll batchStatus (at most every BATCH_POLL_MS); once ended, read the
//                        result into meta.entry and write its ledger row. A polling error is
//                        retried; 24 h after the submit the job fails.
//   checking → ready     validateResult (Task 18): source overwritten with the owner-only file
//                        route, "Your PDF", iframe, the PDF title, private; schema + lint with
//                        allowedUrls = the PDF's own URLs + the library. Published at once.
//            → writing   one fix attempt: a second small batch with the report in <lint_report>
//                        (max_tokens x1.5 after a max_tokens stop, capped at 20K);
//            → failed    after the fix attempt, with the failing rule ids as the reason.
//
// Lease: each call claims pdf_jobs.lease_until (now() + 280 s) with a compare-and-set on
// (status, lease free), the same pattern as runs (server/run.ts); the step's result is written
// with a compare-and-set on (status, lease) in one transaction with its ledger rows, the story
// and pdf_jobs.usd. Two concurrent calls advance once.
//
// Orphan guard (Task 17/18 pattern): meta.submitting = { pass, at } is written before
// submitBatch; the batch id is stored with the status move. A re-entry that finds the marker for
// the pass it is about to submit but no batch id cannot know whether a batch exists, so the job
// fails with "possible orphan batch" and is never resubmitted blindly.
//
// Ledger: every call writes a cost_ledger row with kind 'pdf' and pdf_job_id = the job (triage:
// batch false; story passes: batch true). pdf_jobs.usd is recomputed as the sum of those rows on
// every status write.
//
// Audit decision: PDF stories are published straight away (status 'published', published_at
// now) and are NOT queued for the Task 19 layout audit. The audit endpoints only move
// `pending_audit` rows and the feed carries no per-story audit note, so auditing published
// stories needs a flag plus a client note (Task 25 or later). The writer and renderer are the
// same as for feed stories, which the audit does cover.
import { and, desc, eq, inArray, isNotNull, not, sql, type SQL } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { costLedger, items, pdfJobs, sources, stories } from '../db/schema.js';
import type { BatchEntry, Llm, LlmRequest } from '../llm.js';
import { monthToDate, recordUsage } from '../ledger.js';
import { MONTHLY_CAP } from '../budget.js';
import { BATCH_GIVE_UP_MS, LEASE_SECONDS } from '../run.js';
import { fakePdfLlm } from './fake-llm.js';
import { safeErr } from './safe-err.js';
import { fileRouteFor, pdfItemFor } from './intake.js';
import {
  allowedUrlsFor, libraryGrounding, publishedIds, retryMaxTokens, rulesOf, validateResult, withReport, type ValidationCtx,
} from '../pipeline/collect.js';
import { generatorVersion, prepareGeneration, relatedCandidates, requestWorstCase, STORY_EFFORT } from '../pipeline/generate.js';
import { buildUserMessage, lengthPlan } from '../pipeline/prompt.js';
import { themeFor, uniqueStoryId } from '../pipeline/publish.js';
import {
  lengthFromTriage, systemText, totalScore, TRIAGE_MAX_TOKENS, TRIAGE_TOOL, triageInputSchema, TriageSchema, triageUser,
  type StoredTriage,
} from '../pipeline/triage.js';
import type { LintReport } from '../../shared/lint.js';
import { PDF_JOB_ACTIVE, type PdfJobStatus, type PdfJobView } from '../../shared/pdf-job.js';
import { MODEL_HAIKU, MODEL_SONNET, type ModelId, type Usage } from '../../shared/pricing.js';
import type { Story } from '../../shared/schema.js';
import { urlsIn } from '../../shared/url-normalize.js';
import { withKnownCompanies } from '../library/known-companies.js';

export type { PdfJobStatus };
export type PdfJob = typeof pdfJobs.$inferSelect;
type ItemRow = typeof items.$inferSelect;

export const PDF_PUBLISHER = 'Your PDF';
/** PDF text the writer sees (~34K tokens); the whole stored text is used for number grounding. */
export const PDF_PROMPT_CHARS = 120_000;
/** Length when triage fails. */
export const DEFAULT_LENGTH = 50;
/** Minimum gap between two batchStatus polls of one job (the app polls GET /api/pdf every 2.5 s). */
export const BATCH_POLL_MS = 20_000;
/** The step route re-triggers itself while waiting on a batch only this long after the submit; then polls and the cron take over. */
export const SELF_POLL_WINDOW_MS = 30 * 60_000;
/** Consecutive failed result writes after which the job fails instead of retrying on every poll. */
export const MAX_DB_FAILURES = 3;

export const NOTES: Record<PdfJobStatus, string> = {
  queued: 'Sent',
  reading: 'Reading your PDF and the writing guide',
  writing: 'Writing your story (this can take a few minutes)',
  checking: 'Checking it against the editorial rules',
  ready: 'Ready in your feed',
  failed: 'Could not make a story',
};
const fixNote = (r: LintReport) => {
  const n = r.errors.length;
  return `Fixing ${n} issue${n === 1 ? '' : 's'} the checks found (a few more minutes)`;
};

/** custom_id of the job's request in the pass-`pass` batch. */
export const batchCustomId = (jobId: string, pass: 1 | 2) => `pdf-${jobId}-p${pass}`;

type StoredEntry = Pick<BatchEntry, 'result' | 'error'>;
/** pdf_jobs.meta. */
export type JobMeta = {
  length?: 10 | 25 | 50;
  /** max_tokens of the current pass. */
  maxTokens?: number;
  triage?: StoredTriage | null;
  /** Characters of PDF text sent to the writer. */
  chars?: number;
  /** Current writing pass: 1, or 2 for the fix attempt. */
  pass?: 1 | 2;
  /** Orphan-guard marker, written before submitBatch. */
  submitting?: { pass: 1 | 2; at: string };
  /** Batch id per pass (index pass - 1). */
  batches?: string[];
  submittedAt?: string;
  generatorVersion?: string;
  /** The ended batch's result, waiting for `checking`. */
  entry?: StoredEntry;
  /** The last failing lint report. */
  report?: LintReport;
  /** Consecutive failed final writes of a step's result; MAX_DB_FAILURES fails the job. A success clears it. */
  dbFailures?: number;
};

export type PdfJobCtx = {
  db: Db;
  llm: Llm;
  now: Date;
  log?: (line: string) => void;
};

/** The model for the job: the LLM_FAKE=1 fixture outside production, else the real one. */
export function pdfLlm(getLlm: () => Llm): Llm {
  if (process.env.LLM_FAKE === '1' && process.env.VERCEL_ENV !== 'production') return fakePdfLlm();
  return getLlm();
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isJobId = (s: string) => UUID_RE.test(s);

export async function getJob(db: Db, id: string): Promise<PdfJob | undefined> {
  if (!isJobId(id)) return undefined;
  return (await db.select().from(pdfJobs).where(eq(pdfJobs.id, id)))[0];
}

// ---------------------------------------------------------------------------------------------
// Steps

class LeaseLost extends Error {}

type LedgerRow = { model: ModelId; batch: boolean; usage: Usage; requestId?: string };
type Outcome = {
  next: PdfJobStatus;
  note?: string;
  meta?: JobMeta;
  patch?: Partial<Pick<PdfJob, 'batchId' | 'attempts'>>;
  error?: string;
  /** Ledger rows written in the status transaction (rolled back with it if the lease was lost). */
  ledger?: LedgerRow[];
  publish?: { story: Story; report: LintReport; attempts: number; generatorVersion?: string };
};

type StepIn = {
  ctx: PdfJobCtx;
  job: PdfJob;
  meta: JobMeta;
  item: ItemRow;
  /** Writes `meta` while this call still owns the lease; throws LeaseLost otherwise. */
  saveMeta: (m: JobMeta) => Promise<void>;
};

const fail = (error: string, meta?: JobMeta): Outcome => ({ next: 'failed', error, ...(meta ? { meta } : {}) });

/** The job failure (and the intake/retry 409) once the month's spend leaves no room for a call. */
export const MONTHLY_CAP_NOTE = `Monthly budget reached ($${MONTHLY_CAP}); try next month.`;
const capFail = (meta?: JobMeta): Outcome => ({ ...fail(MONTHLY_CAP_NOTE, meta), note: MONTHLY_CAP_NOTE });

/** True when this call's worst case would take the LA month's spend past MONTHLY_CAP. */
export async function overMonthlyCap(db: Db, now: Date, worstCase = 0): Promise<boolean> {
  return (await monthToDate(db, now)) + worstCase > MONTHLY_CAP;
}

/** The intake and retry routes' up-front check: the month has already reached MONTHLY_CAP. */
export async function monthlyCapReached(db: Db, now: Date): Promise<boolean> {
  return (await monthToDate(db, now)) >= MONTHLY_CAP;
}

/** The PDF text the writer sees: whole up to PDF_PROMPT_CHARS, else cut at a line break near the cap. */
export function pdfPromptText(text: string): string {
  if (text.length <= PDF_PROMPT_CHARS) return text;
  const cut = text.lastIndexOf('\n', PDF_PROMPT_CHARS);
  return text.slice(0, cut > PDF_PROMPT_CHARS * 0.8 ? cut : PDF_PROMPT_CHARS);
}

const pdfDate = (job: PdfJob, item: ItemRow) => (item.publishedAt ?? job.createdAt).toISOString().slice(0, 10);

/** queued → reading: chunk + Haiku triage for the length. */
async function readStep({ ctx, job, item }: StepIn): Promise<Outcome> {
  const text = item.text?.trim() ?? '';
  if (!text) return fail('the PDF has no text');
  const chars = pdfPromptText(text).length;
  let triage: StoredTriage | null = null;
  let length: 10 | 25 | 50 = DEFAULT_LENGTH;
  const srcRows = await ctx.db.select({ slug: sources.companySlug }).from(sources);
  const slugList = withKnownCompanies(srcRows.map((s) => s.slug).filter((s): s is string => !!s));
  const triageReq: LlmRequest = {
    model: MODEL_HAIKU,
    system: [{ text: systemText(slugList), cache: true }],
    user: triageUser(item, PDF_PUBLISHER),
    maxTokens: TRIAGE_MAX_TOKENS,
    tool: { name: TRIAGE_TOOL, inputSchema: triageInputSchema() },
  };
  // The monthly cap is a refusal, not a triage error: no fallback length, the job fails.
  if (await overMonthlyCap(ctx.db, ctx.now, requestWorstCase(triageReq, { batch: false }))) return capFail();
  try {
    const res = await ctx.llm.create(triageReq);
    // A real spend: recorded now, whatever happens to this step.
    await recordUsage(ctx.db, { pdfJobId: job.id, model: MODEL_HAIKU, kind: 'pdf', batch: false, usage: res.usage, requestId: res.requestId });
    const parsed = TriageSchema.safeParse(res.toolInput);
    if (parsed.success) {
      const slugs = new Set(slugList);
      const t = { ...parsed.data, subjects: parsed.data.subjects.filter((s) => slugs.has(s)), mentions: parsed.data.mentions.filter((s) => slugs.has(s)) };
      // The owner asked for this story: a low score never skips it; same 40–50 aim as every story.
      length = lengthFromTriage(t) ?? 50;
      triage = { ...t, total: totalScore(t), length };
    } else ctx.log?.(`pdf job ${job.id}: triage output unusable (stop: ${res.stopReason}); ${DEFAULT_LENGTH} slides`);
  } catch (e) {
    ctx.log?.(`pdf job ${job.id}: triage failed (${safeErr(e)}); ${DEFAULT_LENGTH} slides`);
  }
  return { next: 'reading', meta: { length, maxTokens: lengthPlan(length).maxTokens, triage, chars } };
}

/** The pass-1 emit_story request for the job. */
async function storyRequest(db: Db, job: PdfJob, item: ItemRow, meta: JobMeta, maxTokens: number): Promise<{ params: LlmRequest; gv: string }> {
  const prep = await prepareGeneration(db);
  const length = meta.length ?? DEFAULT_LENGTH;
  const triage = meta.triage ? { ...meta.triage, length } : { length, competencies: [] };
  const related = meta.triage ? await relatedCandidates(db, meta.triage) : [];
  const ref = {
    title: item.title, publisher: PDF_PUBLISHER, date: pdfDate(job, item), text: pdfPromptText(item.text ?? ''),
    url: fileRouteFor(job.fileHash), embedPolicy: 'iframe', paywall: 'free',
  };
  const note = [
    `This source is the reader's own private PDF ("${item.title}"). Facts about its subject come only from it.`,
    `Name it in the wording as "Your PDF" or by the author or organisation it names. Quote at most 25 words at a time. No screenshot slides.`,
    '',
  ].join('\n');
  const user = note + buildUserMessage(ref, triage, related, '.', PDF_PROMPT_CHARS);
  return {
    params: {
      model: MODEL_SONNET, system: [{ text: prep.system.text, cache: true }], user, maxTokens,
      tool: { name: 'emit_story', inputSchema: prep.inputSchema }, effort: STORY_EFFORT,
    },
    gv: generatorVersion(MODEL_SONNET, prep.system.version, prep.guideV),
  };
}

/** Submits the pass-`pass` batch under the orphan guard, and moves to `writing`. */
async function submitPass(s: StepIn, pass: 1 | 2, report?: LintReport): Promise<Outcome> {
  const { ctx, job, meta, item } = s;
  if (meta.submitting?.pass === pass && !meta.batches?.[pass - 1]) {
    return fail(`possible orphan batch since ${meta.submitting.at}: a submit started but no batch id was stored; not resubmitting`, meta);
  }
  const base = meta.maxTokens ?? lengthPlan(meta.length ?? DEFAULT_LENGTH).maxTokens;
  const maxTokens = report ? retryMaxTokens(base, report) : base;
  const { params, gv } = await storyRequest(ctx.db, job, item, meta, maxTokens);
  const req = report ? { ...params, user: withReport(params.user, report) } : params;
  // Checked before the orphan-guard marker, so a refused pass leaves no submit marker behind.
  if (await overMonthlyCap(ctx.db, ctx.now, requestWorstCase(req, { batch: true }))) return capFail(meta);
  const at = ctx.now.toISOString();
  const marked: JobMeta = { ...meta, submitting: { pass, at }, ...(report ? { report } : {}) };
  await s.saveMeta(marked);
  let batchId: string;
  try {
    batchId = await ctx.llm.submitBatch([{ customId: batchCustomId(job.id, pass), params: req }]);
  } catch (e) {
    // The batch may exist anyway (a timeout after it was created): never resubmit; the owner can retry.
    return fail(`batch submit failed: ${safeErr(e)}`, marked);
  }
  const batches = [...(meta.batches ?? [])];
  batches[pass - 1] = batchId;
  const { entry: _drop, ...rest } = marked;
  void _drop;
  return {
    next: 'writing',
    note: report ? fixNote(report) : NOTES.writing,
    patch: { batchId, attempts: pass },
    meta: { ...rest, pass, batches, submittedAt: at, maxTokens, generatorVersion: gv },
  };
}

/** writing: poll the batch; once ended, take the result and move to checking. */
async function writeStep(s: StepIn): Promise<Outcome> {
  const { ctx, job, meta } = s;
  const pass = meta.pass ?? 1;
  if (!job.batchId) {
    if (meta.submitting) return fail(`possible orphan batch since ${meta.submitting.at}: a submit started but no batch id was stored; not resubmitting`, meta);
    return fail('writing without a batch');
  }
  const since = new Date(meta.submittedAt ?? job.updatedAt);
  const late = ctx.now.getTime() - since.getTime() >= BATCH_GIVE_UP_MS;
  const wait = (): Outcome => (late ? fail(`batch ${job.batchId} did not finish within 24 h`) : { next: 'writing', note: job.stepNote ?? NOTES.writing });
  let entries: BatchEntry[];
  try {
    if ((await ctx.llm.batchStatus(job.batchId)) !== 'ended') return wait();
    entries = await ctx.llm.batchResults(job.batchId);
  } catch (e) {
    ctx.log?.(`pdf job ${job.id}: batch ${job.batchId} poll failed, will retry: ${safeErr(e)}`);
    return wait();
  }
  const e = entries.find((x) => x.customId === batchCustomId(job.id, pass));
  const entry: StoredEntry = e ? { ...(e.result ? { result: e.result } : {}), ...(e.error ? { error: e.error } : {}) } : { error: 'the batch returned no result for this request' };
  const r = e?.result;
  return {
    next: 'checking',
    meta: { ...meta, entry },
    ledger: r ? [{ model: MODEL_SONNET, batch: true, usage: r.usage, requestId: r.requestId }] : [],
  };
}

/** The checks for a PDF story: source overwritten, private, grounded on the PDF + the library. */
async function pdfValidationCtx(db: Db, job: PdfJob, item: ItemRow): Promise<ValidationCtx> {
  const route = fileRouteFor(job.fileHash);
  return {
    sourceText: item.text ?? '',
    ...allowedUrlsFor([route, ...urlsIn(item.text)], await libraryGrounding(db)),
    knownStoryIds: await publishedIds(db),
    source: { url: route, publisher: PDF_PUBLISHER, date: pdfDate(job, item), title: item.title, embedPolicy: 'iframe' },
    private: true,
  };
}

/** checking: lint → ready, or one fix batch, or failed. */
async function checkStep(s: StepIn): Promise<Outcome> {
  const { ctx, job, meta, item } = s;
  const pass = meta.pass ?? 1;
  const v = validateResult(meta.entry, await pdfValidationCtx(ctx.db, job, item));
  let report = v.report;
  if (v.ok) {
    const shots = v.story.slides.filter((x) => x.kind === 'screenshot');
    if (shots.length) report = { ...report, ok: false, errors: shots.map((x) => ({ rule: 'pdf-screenshot', slideId: x.id, text: 'no screenshot slides in a story from a PDF' })) };
    else return { next: 'ready', meta: { ...meta, entry: undefined }, publish: { story: v.story, report, attempts: pass, generatorVersion: meta.generatorVersion } };
  }
  if (pass >= 2) return fail(`failed the editorial checks: ${rulesOf(report)}`, { ...meta, entry: undefined, report });
  return submitPass(s, 2, report);
}

const STEPS: Record<'queued' | 'reading' | 'writing' | 'checking', (s: StepIn) => Promise<Outcome>> = {
  queued: readStep,
  reading: (s) => submitPass(s, 1),
  writing: writeStep,
  checking: checkStep,
};

// ---------------------------------------------------------------------------------------------
// Runner

const leaseFree = sql`(${pdfJobs.leaseUntil} is null or ${pdfJobs.leaseUntil} < now())`;
const leaseExpiry = sql`date_trunc('milliseconds', now() + interval '${sql.raw(String(LEASE_SECONDS))} seconds')`;

async function publishStory(tx: Db, job: PdfJob, item: ItemRow, p: NonNullable<Outcome['publish']>, now: Date): Promise<string> {
  const id = await uniqueStoryId(tx, `pdf-${job.fileHash.slice(0, 10)}`, item.id);
  const theme = themeFor(p.story.subjects[0] ?? id);
  const json: Story = { ...p.story, id, theme, private: true };
  const [row] = await tx.insert(stories).values({
    itemId: item.id, json, theme, competencies: json.competencies, subjects: json.subjects, mentions: json.mentions ?? [],
    status: 'published', publishedAt: now, generatorVersion: p.generatorVersion, lintReport: p.report, attempts: p.attempts,
  }).returning({ id: stories.id });
  return row!.id;
}

export type StepResult = { status: PdfJobStatus; executed: boolean };

/**
 * Executes at most one step of the job (header comment). `executed` is false when the job is
 * finished or another call holds its lease. Throws only for an unknown job or a database error.
 */
export async function tryStepJob(ctx: PdfJobCtx, jobId: string): Promise<StepResult> {
  const { db } = ctx;
  const job0 = await getJob(db, jobId);
  if (!job0) throw new PdfJobNotFound(jobId);
  const from = job0.status as PdfJobStatus;
  if (!PDF_JOB_ACTIVE.includes(from)) return { status: from, executed: false };
  const [claimed] = await db
    .update(pdfJobs)
    .set({ leaseUntil: leaseExpiry })
    .where(and(eq(pdfJobs.id, jobId), eq(pdfJobs.status, from), leaseFree))
    .returning();
  const current = async () => ((await getJob(db, jobId))?.status ?? from) as PdfJobStatus;
  if (!claimed) return { status: await current(), executed: false };
  const lease = claimed.leaseUntil!;
  const at = and(eq(pdfJobs.id, jobId), eq(pdfJobs.status, from), eq(pdfJobs.leaseUntil, lease));
  const meta = (claimed.meta ?? {}) as JobMeta;

  let out: Outcome;
  const item = await pdfItemFor(db, claimed.fileHash);
  try {
    if (!item) out = fail('source deleted');
    else {
      const saveMeta = async (m: JobMeta) => {
        const r = await db.update(pdfJobs).set({ meta: m }).where(at).returning({ id: pdfJobs.id });
        if (!r.length) throw new LeaseLost();
      };
      out = await STEPS[from as keyof typeof STEPS]({ ctx, job: claimed, meta, item, saveMeta });
    }
  } catch (e) {
    if (e instanceof LeaseLost) return { status: await current(), executed: false };
    out = fail(`step error: ${safeErr(e)}`);
    console.error(`pdf job ${jobId} (${claimed.fileHash.slice(0, 12)}): ${from} step failed: ${safeErr(e)}`);
  }

  try {
    await db.transaction(async (tx) => {
      const moved = await tx
        .update(pdfJobs)
        .set({
          status: out.next,
          stepNote: out.note ?? NOTES[out.next],
          leaseUntil: null,
          updatedAt: ctx.now,
          // a successful write clears the failed-write counter
          meta: out.meta !== undefined ? { ...out.meta, dbFailures: undefined } : sql`${pdfJobs.meta} - 'dbFailures'`,
          ...out.patch,
          ...(out.next === 'failed' ? { error: (out.error ?? 'unknown error').slice(0, 1000) } : {}),
        })
        .where(at)
        .returning({ id: pdfJobs.id });
      if (!moved.length) throw new LeaseLost();
      for (const l of out.ledger ?? []) await recordUsage(tx as unknown as Db, { ...l, kind: 'pdf', pdfJobId: jobId });
      if (out.publish && item) {
        const storyId = await publishStory(tx as unknown as Db, claimed, item, out.publish, ctx.now);
        await tx.update(pdfJobs).set({ storyId }).where(eq(pdfJobs.id, jobId));
      }
      await tx
        .update(pdfJobs)
        .set({ usd: sql`(select coalesce(sum(${costLedger.usd}), 0) from ${costLedger} where ${costLedger.pdfJobId} = ${jobId})` })
        .where(eq(pdfJobs.id, jobId));
    });
  } catch (e) {
    if (e instanceof LeaseLost) return { status: await current(), executed: false };
    const why = safeErr(e);
    const tag = `pdf job ${jobId} (${claimed.fileHash.slice(0, 12)})`;
    console.error(`${tag}: ${from} → ${out.next} write failed: ${why}`);
    // Count the failure (merged into meta in SQL, so a submit marker the step wrote is kept) and
    // free the lease for the next poll; at MAX_DB_FAILURES fail the job with a minimal update that
    // never repeats the failing write.
    try {
      const [row] = await db
        .update(pdfJobs)
        .set({
          leaseUntil: null,
          meta: sql`coalesce(${pdfJobs.meta}, '{}'::jsonb) || jsonb_build_object('dbFailures', coalesce((${pdfJobs.meta}->>'dbFailures')::int, 0) + 1)`,
        })
        .where(at)
        .returning({ meta: pdfJobs.meta });
      const n = (row?.meta as JobMeta | null)?.dbFailures ?? 0;
      if (n >= MAX_DB_FAILURES) {
        await db
          .update(pdfJobs)
          .set({ status: 'failed', error: `step error: ${why}`, stepNote: NOTES.failed, leaseUntil: null, updatedAt: ctx.now })
          .where(and(eq(pdfJobs.id, jobId), eq(pdfJobs.status, from)));
        console.error(`${tag}: failed after ${n} failed writes`);
        return { status: 'failed', executed: true };
      }
    } catch (e2) {
      console.error(`${tag}: could not record the failed write: ${safeErr(e2)}`);
      await db.update(pdfJobs).set({ leaseUntil: null }).where(at).catch(() => {});
    }
    // Rethrown without the original: its message carries the query params (story JSON, PDF text).
    throw new PdfJobDbError(jobId, why);
  }
  if (out.next !== from) ctx.log?.(JSON.stringify({ evt: 'pdf_job', id: jobId, hash: claimed.fileHash, from, to: out.next, ...(out.error ? { error: out.error.slice(0, 200) } : {}) }));
  return { status: out.next, executed: true };
}

/** A database error while writing a step's result; the message is safe to log (safeErr). */
export class PdfJobDbError extends Error {
  override name = 'PdfJobDbError';
  constructor(id: string, why: string) {
    super(`pdf job ${id}: database error (${why})`);
  }
}

export class PdfJobNotFound extends Error {
  override name = 'PdfJobNotFound';
  constructor(id: string) {
    super(`pdf job ${id} not found`);
  }
}

/** One step of the job; returns its status afterwards. */
export async function stepJob(ctx: PdfJobCtx, jobId: string): Promise<PdfJobStatus> {
  return (await tryStepJob(ctx, jobId)).status;
}

// ---------------------------------------------------------------------------------------------
// Resume, re-trigger, views

/**
 * Active jobs a poll or the cron should step now: lease free, and not a `writing` job whose batch
 * was polled less than BATCH_POLL_MS ago.
 */
export async function resumableJobs(db: Db, now: Date): Promise<string[]> {
  const recent = new Date(now.getTime() - BATCH_POLL_MS);
  const rows = await db
    .select({ id: pdfJobs.id })
    .from(pdfJobs)
    .where(and(
      inArray(pdfJobs.status, [...PDF_JOB_ACTIVE]),
      leaseFree,
      not(and(eq(pdfJobs.status, 'writing'), sql`${pdfJobs.batchId} is not null`, sql`${pdfJobs.updatedAt} > ${recent}`)!),
    ))
    .orderBy(pdfJobs.createdAt)
    .limit(5);
  return rows.map((r) => r.id);
}

/** Steps every resumable job (in this process, one after another). Errors are logged, never thrown. */
export async function resumeJobs(o: { db: Db; getLlm: () => Llm; now: () => Date; log?: (l: string) => void }): Promise<void> {
  try {
    const ids = await resumableJobs(o.db, o.now());
    if (!ids.length) return;
    const llm = pdfLlm(o.getLlm);
    for (const id of ids) {
      await tryStepJob({ db: o.db, llm, now: o.now(), log: o.log }, id).catch((e) => console.error(`pdf job ${id}: resume failed: ${safeErr(e)}`));
    }
  } catch (e) {
    console.error(`pdf jobs: resume failed: ${safeErr(e)}`);
  }
}

/** How long to wait before the next self-triggered step, or null for none (finished, or waiting too long on a batch). */
export function nextKickDelay(job: PdfJob, now: Date): number | null {
  const status = job.status as PdfJobStatus;
  if (!PDF_JOB_ACTIVE.includes(status)) return null;
  if (status !== 'writing') return 0;
  const m = (job.meta ?? {}) as JobMeta;
  const since = m.submittedAt ? new Date(m.submittedAt).getTime() : job.updatedAt.getTime();
  return now.getTime() - since < SELF_POLL_WINDOW_MS ? BATCH_POLL_MS : null;
}

/**
 * Re-triggers POST /api/pdf/jobs/:id/step on `origin` after `delayMs`, in the background
 * (waitUntil), authenticated with the CRON_SECRET bearer. Without CRON_SECRET it does nothing
 * (the app's poll still advances the job). VERCEL_AUTOMATION_BYPASS_SECRET, when set, gets the
 * call past preview deployment protection.
 */
export function kickStep(
  o: { fetcher: typeof fetch; waitUntil: (p: Promise<unknown>) => void; sleep: (ms: number) => Promise<void> },
  origin: string, jobId: string, delayMs = 0,
): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  const headers: Record<string, string> = { authorization: `Bearer ${secret}`, ...(bypass ? { 'x-vercel-protection-bypass': bypass } : {}) };
  o.waitUntil(
    (async () => {
      if (delayMs) await o.sleep(delayMs);
      const r = await o.fetcher(`${origin}/api/pdf/jobs/${jobId}/step`, { method: 'POST', headers });
      await r.text().catch(() => '');
      // Status only: never the headers (bearer, bypass secret) or the body.
      if (!r.ok) console.error(`pdf job ${jobId}: re-trigger answered HTTP ${r.status}; the app's poll or the cron will step it`);
    })().catch((e: unknown) => console.error(`pdf job ${jobId}: re-trigger failed: ${safeErr(e)}`)),
  );
  return true;
}

/**
 * Base URL for the self re-trigger: APP_ORIGIN, else https://$VERCEL_URL (this deployment), else
 * the request's own origin (local dev). Never a Host header alone when the env names the app.
 */
export function stepOrigin(req: Request): string {
  const app = process.env.APP_ORIGIN?.trim().replace(/\/+$/, '');
  if (app) return app;
  const vercel = process.env.VERCEL_URL?.trim();
  if (vercel) return `https://${vercel}`;
  return new URL(req.url).origin;
}

/** The app's view of jobs (shared/pdf-job.ts). */
export async function jobViews(db: Db, where?: SQL): Promise<PdfJobView[]> {
  const rows = await db
    .select({
      job: pdfJobs,
      title: items.title,
      storyJsonId: sql<string | null>`${stories.json}->>'id'`,
      slides: sql<number | null>`jsonb_array_length(${stories.json}->'slides')`,
    })
    .from(pdfJobs)
    .leftJoin(items, eq(items.normalizedUrl, sql`'pdf:' || ${pdfJobs.fileHash}`))
    .leftJoin(stories, eq(stories.id, pdfJobs.storyId))
    .where(where)
    .orderBy(desc(pdfJobs.createdAt));
  return rows.map(({ job, title, storyJsonId, slides }) => ({
    id: job.id,
    hash: job.fileHash,
    title: title ?? 'Deleted PDF',
    state: job.status as PdfJobStatus,
    note: job.stepNote ?? NOTES[job.status as PdfJobStatus] ?? '',
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
    ...(storyJsonId ? { storyId: storyJsonId } : {}),
    ...(slides != null ? { slides: Number(slides) } : {}),
    costUsd: Number(job.usd),
    ...(job.error ? { error: job.error } : {}),
  }));
}

/**
 * Latest job per file, newest first (the GET /api/pdf list). A deleted PDF (its item gone,
 * DELETE /api/pdf/:hash) drops off: its jobs stay for the cost ledger, but there is nothing left
 * to open, retry or delete.
 */
export async function latestJobViews(db: Db, limit = 50): Promise<PdfJobView[]> {
  const latest = db
    .selectDistinctOn([pdfJobs.fileHash], { id: pdfJobs.id })
    .from(pdfJobs)
    .orderBy(pdfJobs.fileHash, desc(pdfJobs.createdAt));
  const views = await jobViews(db, and(inArray(pdfJobs.id, latest), isNotNull(items.id)));
  return views.slice(0, limit);
}

/**
 * Restarts the latest job for `hash` if it failed: same row, back to queued with a clean state
 * (its ledger rows and usd stay). Returns null when there is no failed job to restart.
 */
export async function restartFailed(db: Db, hash: string, now: Date): Promise<PdfJob | null> {
  const [last] = await db.select().from(pdfJobs).where(eq(pdfJobs.fileHash, hash)).orderBy(desc(pdfJobs.createdAt)).limit(1);
  if (!last || last.status !== 'failed') return null;
  try {
    const [row] = await db
      .update(pdfJobs)
      .set({ status: 'queued', stepNote: 'Sent again', error: null, batchId: null, meta: null, attempts: 0, leaseUntil: null, storyId: null, updatedAt: now })
      .where(and(eq(pdfJobs.id, last.id), eq(pdfJobs.status, 'failed')))
      .returning();
    return row ?? null;
  } catch {
    return null; // another active job for the file holds the partial unique index
  }
}
