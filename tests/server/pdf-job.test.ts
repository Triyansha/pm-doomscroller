import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { costLedger, items, pdfJobs, sources, stories } from '../../server/db/schema';
import type { Db } from '../../server/db/client';
import type { LlmResult } from '../../server/llm';
import { batchCustomId, kickStep, MAX_DB_FAILURES, MONTHLY_CAP_NOTE, PDF_PUBLISHER, PdfJobDbError, resumeJobs, stepJob, stepOrigin, tryStepJob, type JobMeta, type PdfJobCtx } from '../../server/pdf/job';
import { fileRouteFor } from '../../server/pdf/intake';
import { safeErr } from '../../server/pdf/safe-err';
import { triageUser } from '../../server/pipeline/triage';
import { MAX_TOKENS_CAP } from '../../server/pipeline/collect';
import { makePdf, makePdfList } from '../../server/routes/pdf/index';
import { makePdfStep } from '../../server/routes/pdf/step';
import { makePdfRetry } from '../../server/routes/pdf/retry';
import { makePdfDelete } from '../../server/routes/pdf/hash';
import { MODEL_HAIKU, MODEL_SONNET, type Usage } from '../../shared/pricing';
import type { Story } from '../../shared/schema';
import type { PdfJobView } from '../../shared/pdf-job';
import { makeTestDb } from '../helpers/db';
import { fakeLlm, type FakeLlm } from '../helpers/fake-llm';
import { memoryBlobStore } from '../helpers/blob';
import VALID from '../fixtures/stories/valid.json';
import LIBRARY_URLS from '../../server/generated/library-urls.json';

const HASH = 'ab'.repeat(32);
const OWN_URL = 'https://ir.acme.example/letter';
const USAGE: Usage = { input_tokens: 9000, output_tokens: 5000 };
const T_USAGE: Usage = { input_tokens: 2000, output_tokens: 300 };
const valid = (): Story => structuredClone(VALID) as Story;
const bad = (): Story => {
  const s = valid();
  (s.slides[0] as { h: string }).h += ' 🚀';
  return s;
};
const citing = (url: string): Story => {
  const s = valid();
  (s.slides[2] as { cite: { url: string } }).cite.url = url;
  return s;
};
const res = (toolInput: unknown, o: Partial<LlmResult> = {}): LlmResult => ({
  ...(toolInput !== undefined ? { toolInput } : {}),
  stopReason: toolInput !== undefined ? 'tool_use' : 'max_tokens',
  usage: USAGE,
  requestId: 'req_s',
  webUrls: [],
  ...o,
});
const triageOut = (length: 10 | 25 | 50 = 50) => ({
  scores: { decision: 3, evidence: 3, alternative: 3, mechanism: 3, transferability: 2, recency: 2 },
  decision: 'd', subjects: ['acme'], mentions: [], competencies: ['pricing'], length, reason: 'r',
});

const KEY = 'test-owner-key-0123456789';
const COOKIE = `pmds_owner=${createHmac('sha256', KEY).update('pmds-owner-v1').digest('hex')}`;
const CRON = 'cron-secret-xyz';

let db: Db;
let llm: FakeLlm;
let script: Record<string, LlmResult | Error>;
let jobId: string;
let itemRow: typeof items.$inferSelect;
let waits: Promise<unknown>[];
let fetches: { url: string; init?: RequestInit }[];

const ctx = (): PdfJobCtx => ({ db, llm, now: new Date() });
const job = async () => (await db.select().from(pdfJobs).where(eq(pdfJobs.id, jobId)))[0]!;
const meta = async () => (await job()).meta as JobMeta;
const steps = async (n: number) => {
  const out: string[] = [];
  for (let i = 0; i < n; i++) out.push(await stepJob(ctx(), jobId));
  return out;
};
/** Scripts the pass-`pass` batch answer for the job. */
const answer = (pass: 1 | 2, r: LlmResult | Error) => { script[batchCustomId(jobId, pass)] = r; };
const deps = () => ({
  getDb: () => db, getLlm: () => llm, now: () => new Date(), blob: memoryBlobStore(), log: () => {},
  sleep: async () => {},
  waitUntil: (p: Promise<unknown>) => { waits.push(p); },
  fetcher: (async (url: string, init?: RequestInit) => { fetches.push({ url: String(url), init }); return new Response('{}'); }) as typeof fetch,
});
const settle = async () => { while (waits.length) await Promise.all(waits.splice(0)); };

beforeEach(async () => {
  vi.stubEnv('OWNER_KEY', KEY);
  vi.stubEnv('CRON_SECRET', CRON);
  db = await makeTestDb();
  await db.insert(sources).values({ slug: 'acme', name: 'Acme', kind: 'company', companySlug: 'acme' });
  const [src] = await db.insert(sources).values({
    slug: `pdf-${HASH}`, name: 'Acme letter', kind: 'private_pdf', visibility: 'private', embedPolicy: 'external', origin: 'pdf', blobPath: `pdf/${HASH}.pdf`,
  }).returning();
  // The PDF's text holds the valid story (every number grounded) and one URL of its own.
  [itemRow] = await db.insert(items).values({
    sourceId: src!.id, kind: 'pdf', url: fileRouteFor(HASH), normalizedUrl: `pdf:${HASH}`, title: 'Acme Q3 letter',
    contentHash: HASH, text: `${JSON.stringify(VALID)}\nSee ${OWN_URL} for more.`, extractMode: 'pdf', origin: 'pdf', status: 'pdf_job',
    publishedAt: new Date('2026-10-20T00:00:00Z'),
  }).returning() as [typeof items.$inferSelect];
  const [j] = await db.insert(pdfJobs).values({ fileHash: HASH, status: 'queued', stepNote: 'Sent' }).returning();
  jobId = j!.id;
  script = {};
  llm = fakeLlm(script);
  script[triageUser(itemRow, PDF_PUBLISHER)] = res(triageOut(50), { usage: T_USAGE, requestId: 'req_t' });
  waits = [];
  fetches = [];
});
afterEach(() => vi.unstubAllEnvs());

describe('stepJob', () => {
  it('job goes queued→reading→writing→checking→ready in four steps', async () => {
    answer(1, res(valid()));
    expect(await steps(4)).toEqual(['reading', 'writing', 'checking', 'ready']);
    const j = await job();
    expect(j).toMatchObject({ status: 'ready', attempts: 1, leaseUntil: null, error: null });
    // reading: one Haiku triage call picked the length (50 → 20K tokens)
    expect(llm.calls).toHaveLength(1);
    expect(llm.calls[0]!.model).toBe(MODEL_HAIKU);
    // writing: ONE batch request, Sonnet, emit_story at medium effort, no web search
    const batches = Object.values(llm.batches);
    expect(batches).toHaveLength(1);
    const [req] = batches[0]!;
    expect(req!.customId).toBe(batchCustomId(jobId, 1));
    expect(req!.params).toMatchObject({ model: MODEL_SONNET, maxTokens: 20000, effort: 'medium', tool: { name: 'emit_story' } });
    expect(req!.params.webSearch).toBeUndefined();
    expect(req!.params.user).toContain('<source>');
    expect(req!.params.user).toContain('Your PDF');
    expect(j.batchId).toBe(Object.keys(llm.batches)[0]);
    // published straight away, private, owner-only file route
    const [st] = await db.select().from(stories).where(eq(stories.itemId, itemRow.id));
    expect(st).toMatchObject({ status: 'published', id: j.storyId, attempts: 1 });
    expect(st!.publishedAt).toBeInstanceOf(Date);
    expect(st!.json).toMatchObject({
      id: `pdf-${HASH.slice(0, 10)}`, private: true,
      source: { url: `/api/pdf/${HASH}/file`, publisher: 'Your PDF', embedPolicy: 'iframe', title: 'Acme Q3 letter', date: '2026-10-20' },
    });
    expect(st!.theme).toBe(st!.json.theme);
    // stepping a finished job does nothing
    expect(await stepJob(ctx(), jobId)).toBe('ready');
    expect(llm.calls).toHaveLength(1);
  });

  it('lint failure retries once with the report, then fails with the rule list as reason', async () => {
    answer(1, res(bad()));
    answer(2, res(bad()));
    expect(await steps(3)).toEqual(['reading', 'writing', 'checking']);
    // checking failed → a second small batch with the fenced report
    expect(await stepJob(ctx(), jobId)).toBe('writing');
    const ids = Object.keys(llm.batches);
    expect(ids).toHaveLength(2);
    const fix = llm.batches[ids[1]!]![0]!;
    expect(fix.customId).toBe(batchCustomId(jobId, 2));
    expect(fix.params.user).toMatch(/<lint_report>[\s\S]*emoji[\s\S]*<\/lint_report>/);
    expect((await job()).attempts).toBe(2);
    expect((await job()).stepNote).toMatch(/Fixing 1 issue/);
    expect(await steps(2)).toEqual(['checking', 'failed']);
    const j = await job();
    expect(j.error).toMatch(/emoji/);
    expect(Object.keys(llm.batches)).toHaveLength(2); // never a third
    expect(await db.select().from(stories)).toHaveLength(0);
  });

  it('a max_tokens stop retries with 1.5x tokens, capped at 20K', async () => {
    answer(1, res(undefined, { stopReason: 'max_tokens' }));
    answer(2, res(valid()));
    expect(await steps(6)).toEqual(['reading', 'writing', 'checking', 'writing', 'checking', 'ready']);
    const ids = Object.keys(llm.batches);
    expect(llm.batches[ids[1]!]![0]!.params.maxTokens).toBe(MAX_TOKENS_CAP);
    expect((await db.select().from(stories))[0]!.attempts).toBe(2);
  });

  it('writing waits while the batch is in progress', async () => {
    answer(1, res(valid()));
    await steps(2);
    llm.batchStatus = async () => 'in_progress';
    expect(await stepJob(ctx(), jobId)).toBe('writing');
    expect((await job()).leaseUntil).toBeNull();
    expect((await job()).stepNote).toMatch(/few minutes/);
    llm.batchStatus = async () => { throw new Error('overloaded'); };
    expect(await stepJob(ctx(), jobId)).toBe('writing'); // a polling error is retried, not fatal
    llm.batchStatus = async () => 'ended';
    expect(await steps(2)).toEqual(['checking', 'ready']);
  });

  it('orphan guard: a submit marker without a batch id fails the job and never resubmits', async () => {
    await steps(1);
    const m = await meta();
    await db.update(pdfJobs).set({ meta: { ...m, submitting: { pass: 1, at: '2026-12-08T10:00:00.000Z' } } }).where(eq(pdfJobs.id, jobId));
    expect(await stepJob(ctx(), jobId)).toBe('failed');
    expect((await job()).error).toMatch(/possible orphan batch/);
    expect(Object.keys(llm.batches)).toHaveLength(0);
  });

  it('two concurrent step calls advance once', async () => {
    const [a, b] = await Promise.all([tryStepJob(ctx(), jobId), tryStepJob(ctx(), jobId)]);
    expect([a.executed, b.executed].sort()).toEqual([false, true]);
    expect((await job()).status).toBe('reading');
    expect(llm.calls).toHaveLength(1);
  });

  it('cost row per call and job.usd equals their sum', async () => {
    answer(1, res(bad()));
    answer(2, res(valid()));
    await steps(6);
    const rows = await db.select().from(costLedger).where(eq(costLedger.pdfJobId, jobId));
    expect(rows).toHaveLength(3); // triage + pass 1 + pass 2
    expect(rows.every((r) => r.kind === 'pdf')).toBe(true);
    expect(rows.filter((r) => r.batch).map((r) => r.model)).toEqual([MODEL_SONNET, MODEL_SONNET]);
    expect(rows.find((r) => !r.batch)!.model).toBe(MODEL_HAIKU);
    const sum = rows.reduce((a, r) => a + Number(r.usd), 0);
    expect(sum).toBeGreaterThan(0);
    expect(Number((await job()).usd)).toBeCloseTo(sum, 4);
  });

  it('outside-example cite grounds against the PDF\'s own URLs and the library, not anything else', async () => {
    const libUrl = (LIBRARY_URLS as string[])[0]!;
    for (const [url, ok] of [[OWN_URL, true], [libUrl, true], ['https://made-up.example/x', false]] as const) {
      await db.update(pdfJobs).set({ storyId: null }).where(eq(pdfJobs.id, jobId));
      await db.delete(stories);
      await db.update(pdfJobs).set({ status: 'checking', meta: { length: 25, maxTokens: 10000, pass: 2, entry: { result: res(citing(url)) } } }).where(eq(pdfJobs.id, jobId));
      const s = await stepJob(ctx(), jobId);
      expect([url, s]).toEqual([url, ok ? 'ready' : 'failed']);
      if (!ok) expect((await job()).error).toMatch(/grounding-url/);
    }
  });

  it('a database error never puts PDF-derived text into pdf_jobs.error or the logs', async () => {
    const SENTINEL = 'SENTINEL-PDF-TEXT-7f3a';
    const story = valid();
    (story.slides[0] as { p: string }).p = `Acme cut the fee so shoppers stay. ${SENTINEL}`;
    await db.update(items).set({ text: `${itemRow.text} ${SENTINEL}` }).where(eq(items.id, itemRow.id));
    answer(1, res(story));
    await steps(3); // → checking, the result (with the sentinel) is in meta.entry
    // the final story insert fails inside the status transaction
    await db.execute(sql`create function pmds_boom() returns trigger language plpgsql as $$ begin raise exception 'boom'; end $$`);
    await db.execute(sql`create trigger pmds_boom before insert on stories for each row execute function pmds_boom()`);
    const errs: string[] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => { errs.push(a.map((x) => (x instanceof Error ? `${x.message} ${String(x.cause)}` : String(x))).join(' ')); });
    try {
      const thrown = await tryStepJob(ctx(), jobId).catch((e: unknown) => e);
      expect(thrown).toBeInstanceOf(PdfJobDbError);
      expect(String((thrown as Error).message)).not.toContain(SENTINEL);
      // the poll path catches and logs it too
      await makePdfList(deps())(new Request('https://app.test/api/pdf', { headers: { cookie: COOKIE } }));
      await settle();
    } finally {
      spy.mockRestore();
    }
    const j = await job();
    expect(j.status).toBe('checking'); // not moved; the lease is freed for a retry
    expect(j.leaseUntil).toBeNull();
    expect(j.error ?? '').not.toContain(SENTINEL);
    expect(errs.length).toBeGreaterThan(0);
    expect(errs.join('\n')).not.toContain(SENTINEL);
    expect(errs.join('\n')).toMatch(/P0001/);
    // a step-level database error that fails the job stores only the safe form
    await db.execute(sql`drop trigger pmds_boom on stories`);
    const e = Object.assign(new Error(`Failed query: insert ... params: ${SENTINEL}`), { name: 'DrizzleQueryError', cause: Object.assign(new Error(SENTINEL), { code: '23505' }) });
    expect(safeErr(e)).toBe('DrizzleQueryError 23505 (unique violation)');
    expect(safeErr(Object.assign(new Error(SENTINEL), { name: 'APIError', status: 529 }))).toBe('APIError 529');
    expect(safeErr(SENTINEL)).not.toContain(SENTINEL);
  });

  it('a final write that keeps failing fails the job on the third poll, with a safe error', async () => {
    const SENTINEL = 'SENTINEL-PDF-TEXT-9c1d';
    const story = valid();
    (story.slides[0] as { p: string }).p = `Acme cut the fee so shoppers stay. ${SENTINEL}`;
    await db.update(items).set({ text: `${itemRow.text} ${SENTINEL}` }).where(eq(items.id, itemRow.id));
    answer(1, res(story));
    await steps(3);
    await db.execute(sql`create function pmds_boom() returns trigger language plpgsql as $$ begin raise exception 'boom'; end $$`);
    await db.execute(sql`create trigger pmds_boom before insert on stories for each row execute function pmds_boom()`);
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(MAX_DB_FAILURES).toBe(3);
      for (const poll of [1, 2]) {
        await expect(tryStepJob(ctx(), jobId)).rejects.toBeInstanceOf(PdfJobDbError);
        const j = await job();
        expect([poll, j.status, j.leaseUntil, (j.meta as JobMeta).dbFailures]).toEqual([poll, 'checking', null, poll]);
      }
      expect(await tryStepJob(ctx(), jobId)).toEqual({ status: 'failed', executed: true });
    } finally {
      spy.mockRestore();
    }
    const j = await job();
    expect(j).toMatchObject({ status: 'failed', leaseUntil: null });
    expect(j.error).toMatch(/^step error: \w+ P0001 \(raised exception\)$/);
    expect(j.error).not.toContain(SENTINEL);
    expect(await db.select().from(stories)).toHaveLength(0);
    // a later poll does nothing
    expect(await stepJob(ctx(), jobId)).toBe('failed');
  });

  it('a successful step clears the failed-write counter', async () => {
    answer(1, res(valid()));
    await steps(3);
    await db.update(pdfJobs).set({ meta: { ...(await meta()), dbFailures: 2 } }).where(eq(pdfJobs.id, jobId));
    expect(await stepJob(ctx(), jobId)).toBe('ready');
    expect((await meta()).dbFailures).toBeUndefined();
    // and a waiting write (no meta change) clears it too
    await db.update(pdfJobs).set({ status: 'writing', meta: { pass: 1, dbFailures: 1 }, batchId: 'b' }).where(eq(pdfJobs.id, jobId));
    llm.batchStatus = async () => 'in_progress';
    expect(await stepJob(ctx(), jobId)).toBe('writing');
    expect((await meta()).dbFailures).toBeUndefined();
  });

  it('a deleted PDF fails the job', async () => {
    await db.update(items).set({ normalizedUrl: 'gone' }).where(eq(items.id, itemRow.id));
    expect(await stepJob(ctx(), jobId)).toBe('failed');
    expect((await job()).error).toMatch(/deleted/);
  });
});

const spend = (usd: number) => db.insert(costLedger).values({ provider: 'anthropic', model: MODEL_SONNET, kind: 'story', batch: true, usd: usd.toFixed(4) });

describe('monthly cap', () => {
  it('the note reads as the owner sees it', () => {
    expect(MONTHLY_CAP_NOTE).toBe('Monthly budget reached ($150); try next month.');
  });

  it('over the cap at triage: no LLM call, the job fails with the budget note', async () => {
    await spend(149.9999);
    expect(await stepJob(ctx(), jobId)).toBe('failed');
    expect(llm.calls).toHaveLength(0);
    expect(Object.keys(llm.batches)).toHaveLength(0);
    expect(await job()).toMatchObject({ status: 'failed', error: MONTHLY_CAP_NOTE, stepNote: MONTHLY_CAP_NOTE });
  });

  it('over the cap at the story batch: triage ran, no batch is submitted, the job fails with the budget note', async () => {
    expect(await stepJob(ctx(), jobId)).toBe('reading');
    await spend(149.9);
    expect(await stepJob(ctx(), jobId)).toBe('failed');
    expect(llm.calls).toHaveLength(1);
    expect(Object.keys(llm.batches)).toHaveLength(0);
    expect(await job()).toMatchObject({ status: 'failed', error: MONTHLY_CAP_NOTE, stepNote: MONTHLY_CAP_NOTE });
    expect((await meta()).submitting).toBeUndefined();
  });

  it('under the cap: triage and the story batch proceed', async () => {
    await spend(90);
    expect(await steps(2)).toEqual(['reading', 'writing']);
    expect(llm.calls).toHaveLength(1);
    expect(Object.keys(llm.batches)).toHaveLength(1);
  });
});

describe('/api/pdf routes', () => {
  const owner = (path: string, init: RequestInit = {}) => new Request(`https://app.test${path}`, { ...init, headers: { cookie: COOKIE, ...(init.headers ?? {}) } });

  it('expired lease is resumed by the next poll', async () => {
    await steps(1);
    // a crashed invocation left the job leased in the past
    await db.update(pdfJobs).set({ leaseUntil: new Date(Date.now() - 60_000) }).where(eq(pdfJobs.id, jobId));
    answer(1, res(valid()));
    const r = await makePdfList(deps())(owner('/api/pdf'));
    expect(r.status).toBe(200);
    const body = (await r.json()) as { jobs: PdfJobView[] };
    expect(body.jobs).toHaveLength(1);
    expect(body.jobs[0]).toMatchObject({ id: jobId, hash: HASH, title: 'Acme Q3 letter', state: 'reading' });
    await settle();
    expect((await job()).status).toBe('writing');
  });

  it('the cron resumes a job no one stepped', async () => {
    await resumeJobs({ db, getLlm: () => llm, now: () => new Date() });
    expect((await job()).status).toBe('reading');
  });

  it('a held lease is not resumed by the poll', async () => {
    await db.update(pdfJobs).set({ leaseUntil: sql`now() + interval '200 seconds'` }).where(eq(pdfJobs.id, jobId));
    await makePdfList(deps())(owner('/api/pdf'));
    await settle();
    expect((await job()).status).toBe('queued');
    expect(llm.calls).toHaveLength(0);
  });

  it('a deleted PDF drops off the list (no "Deleted PDF" row left behind)', async () => {
    answer(1, res(valid()));
    await steps(4);
    const del = await makePdfDelete(deps())(owner(`/api/pdf/${HASH}`, { method: 'DELETE' }));
    expect(del.status).toBe(200);
    const body = (await (await makePdfList(deps())(owner('/api/pdf'))).json()) as { jobs: PdfJobView[] };
    expect(body.jobs).toEqual([]);
  });

  it('GET /api/pdf is owner only', async () => {
    expect((await makePdfList(deps())(new Request('https://app.test/api/pdf'))).status).toBe(401);
  });

  it('step route: owner or CRON_SECRET bearer; re-triggers itself while the job is active', async () => {
    const step = makePdfStep(deps());
    const url = `https://app.test/api/pdf/jobs/${jobId}/step?id=${jobId}`;
    expect((await step(new Request(url, { method: 'POST' }))).status).toBe(401);
    expect((await step(new Request(url, { method: 'POST', headers: { authorization: 'Bearer nope' } }))).status).toBe(401);
    const r = await step(new Request(url, { method: 'POST', headers: { authorization: `Bearer ${CRON}` } }));
    expect(r.status).toBe(200);
    expect(((await r.json()) as { job: PdfJobView }).job.state).toBe('reading');
    await settle();
    expect(fetches).toHaveLength(1);
    expect(fetches[0]!.url).toBe(`https://app.test/api/pdf/jobs/${jobId}/step`);
    expect(new Headers(fetches[0]!.init!.headers).get('authorization')).toBe(`Bearer ${CRON}`);
    expect((await step(owner(url, { method: 'POST' }))).status).toBe(200);
    expect((await step(owner(`https://app.test/api/pdf/jobs/x/step?id=not-a-uuid`, { method: 'POST' }))).status).toBe(404);
  });

  it('LLM_FAKE=1 runs the whole job on a fixture story', async () => {
    vi.stubEnv('LLM_FAKE', '1');
    await db.update(items).set({ text: 'A private memo about pricing with no numbers worth quoting.' }).where(eq(items.id, itemRow.id));
    const step = makePdfStep({ ...deps(), getLlm: () => { throw new Error('no key'); } });
    const states: string[] = [];
    for (let i = 0; i < 4; i++) {
      const r = await step(owner(`/api/pdf/jobs/${jobId}/step?id=${jobId}`, { method: 'POST' }));
      states.push(((await r.json()) as { job: PdfJobView }).job.state);
    }
    expect(states).toEqual(['reading', 'writing', 'checking', 'ready']);
    const [st] = await db.select().from(stories);
    expect(st!.json.private).toBe(true);
  });

  it('a re-trigger answered with a non-2xx status is logged with the status and no secret', async () => {
    vi.stubEnv('VERCEL_AUTOMATION_BYPASS_SECRET', 'bypass-secret-abc');
    const errs = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const fetcher = (async () => new Response('denied', { status: 401 })) as unknown as typeof fetch;
      expect(kickStep({ fetcher, waitUntil: (p) => { waits.push(p); }, sleep: async () => {} }, 'https://app.test', jobId)).toBe(true);
      await settle();
      const lines = errs.mock.calls.map((c) => c.map(String).join(' '));
      expect(lines.some((l) => l.includes(jobId) && l.includes('401'))).toBe(true);
      for (const l of lines) {
        expect(l).not.toContain(CRON);
        expect(l).not.toContain('bypass-secret-abc');
      }
      errs.mockClear();
      const ok = (async () => new Response('{}', { status: 200 })) as unknown as typeof fetch;
      kickStep({ fetcher: ok, waitUntil: (p) => { waits.push(p); }, sleep: async () => {} }, 'https://app.test', jobId);
      await settle();
      expect(errs).not.toHaveBeenCalled();
    } finally {
      errs.mockRestore();
    }
  });

  it('the re-trigger goes to APP_ORIGIN, then VERCEL_URL, then the request origin', () => {
    const req = new Request('https://evil.test/api/pdf');
    expect(stepOrigin(req)).toBe('https://evil.test');
    vi.stubEnv('VERCEL_URL', 'pm-abc.vercel.app');
    expect(stepOrigin(req)).toBe('https://pm-abc.vercel.app');
    vi.stubEnv('APP_ORIGIN', 'https://pm.example/');
    expect(stepOrigin(req)).toBe('https://pm.example');
  });

  it('retry restarts a failed job and kicks the step', async () => {
    await db.update(pdfJobs).set({ status: 'failed', error: 'x', batchId: 'b', meta: { pass: 2 }, attempts: 2 }).where(eq(pdfJobs.id, jobId));
    const retry = makePdfRetry(deps());
    const r = await retry(owner(`/api/pdf/${HASH}/retry?hash=${HASH}`, { method: 'POST' }));
    expect(r.status).toBe(200);
    expect(await job()).toMatchObject({ status: 'queued', error: null, batchId: null, meta: null, attempts: 0 });
    await settle();
    expect(fetches.map((f) => f.url)).toEqual([`https://app.test/api/pdf/jobs/${jobId}/step`]);
    // a job that is not failed is not restarted
    expect((await retry(owner(`/api/pdf/${HASH}/retry?hash=${HASH}`, { method: 'POST' }))).status).toBe(409);
  });

  it('intake and retry refuse with 409 and the budget note once the month reached the cap', async () => {
    await spend(150);
    await db.update(pdfJobs).set({ status: 'failed', error: 'x' }).where(eq(pdfJobs.id, jobId));
    const r1 = await makePdf(deps())(owner('/api/pdf', { method: 'POST', body: JSON.stringify({ hash: HASH, name: 'a.pdf' }) }));
    expect(r1.status).toBe(409);
    expect(await r1.json()).toEqual({ error: MONTHLY_CAP_NOTE });
    const r2 = await makePdfRetry(deps())(owner(`/api/pdf/${HASH}/retry?hash=${HASH}`, { method: 'POST' }));
    expect(r2.status).toBe(409);
    expect(await r2.json()).toEqual({ error: MONTHLY_CAP_NOTE });
    expect(await job()).toMatchObject({ status: 'failed', error: 'x' });
    expect(await db.select().from(pdfJobs)).toHaveLength(1);
    await settle();
    expect(fetches).toHaveLength(0);
  });

  it('the intake POST kicks the first step', async () => {
    await db.update(pdfJobs).set({ status: 'failed' }).where(eq(pdfJobs.id, jobId));
    const r = await makePdf(deps())(owner('/api/pdf', { method: 'POST', body: JSON.stringify({ hash: HASH, name: 'a.pdf' }) }));
    const body = (await r.json()) as { job?: { id: string } };
    expect(body.job).toBeDefined();
    await settle();
    expect(fetches.map((f) => f.url)).toEqual([`https://app.test/api/pdf/jobs/${body.job!.id}/step`]);
  });
});
