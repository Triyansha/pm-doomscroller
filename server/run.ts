// Run state machine (TD §3, §3.3). Each slot is one `runs` row that moves
//   fetching → triaging → selecting → submitted → collecting → done   (or → failed)
// one step per advanceRun() call, so no single Vercel invocation needs to outlive 300 s and a
// run interrupted mid-way resumes on the next cron tick. Step modules (Tasks 13–18) plug into
// the StepRegistry (defaultSteps below).
import { and, asc, desc, eq, inArray, lt, notLike, sql } from 'drizzle-orm';
import type { Db } from './db/client.js';
import { runs, stories } from './db/schema.js';
import type { Llm } from './llm.js';
import type { LookupFn } from './http.js';
import { laSlot } from '../shared/schedule.js';
import { zeroCounts } from './counts.js';
import type { LedgerKind } from './ledger.js';
export { bumpCounts } from './counts.js';
import { fetchStep } from './pipeline/fetch.js';
import { triageStep } from './pipeline/extract.js';
import { releaseItems, selectingStep } from './pipeline/generate.js';
import { collectingStep } from './pipeline/collect.js';
import { writeBack } from './library/writeback.js';

export type RunStatus = 'fetching' | 'triaging' | 'selecting' | 'submitted' | 'collecting' | 'done' | 'failed';
export type ActiveStatus = Exclude<RunStatus, 'done' | 'failed'>;
export type RunTrigger = 'cron' | 'manual' | 'app';

export const RUN_ORDER = ['fetching', 'triaging', 'selecting', 'submitted', 'collecting', 'done'] as const;
const TERMINAL = new Set<RunStatus>(['done', 'failed']);
/** Statuses a cron tick resumes; later ones wait on the batch and are handled by collectIfEnded. */
export const PRE_SUBMIT: ActiveStatus[] = ['fetching', 'triaging', 'selecting'];
const POST_SUBMIT: ActiveStatus[] = ['submitted', 'collecting'];

export type RunCtx = {
  db: Db;
  llm: Llm;
  fetcher: typeof fetch;
  runId: string;
  now: Date;
  /** Appends `HH:MM:SS <line>` (LA time) to runs.log (TD §12). */
  log: (line: string) => Promise<void>;
  /** DNS resolver for safeFetch's address checks (server/http.ts); tests inject a fake. Default: the system resolver. */
  lookup?: LookupFn;
  /** Overrides the ledger kind of every API call the run's steps record (the backfill tags all its spend `backfill`). */
  ledgerKind?: LedgerKind;
  /** Keeps fire-and-forget work (the audit dispatch) alive after the response (Vercel); absent → awaited inline. */
  waitUntil?: (p: Promise<unknown>) => void;
};

/**
 * One pipeline step. Returns the status the run should move to. Returning the run's current
 * status means "not ready yet" (e.g. submitted while the batch is still in progress); throwing
 * marks the run failed. Steps must be safe to re-run: a crash between the step's own writes and
 * the status update re-executes the step on the next tick.
 */
export type Step = (ctx: RunCtx) => Promise<RunStatus>;
export type StepRegistry = Record<ActiveStatus, Step>;

const logFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Los_Angeles', hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit' });
/** `HH:MM:SS` in LA time. */
export const logClock = (d: Date): string => logFmt.format(d);

export function makeRunCtx(o: Omit<RunCtx, 'log'>): RunCtx {
  const created = Date.now();
  return {
    ...o,
    log: async (line) => {
      // ctx.now plus the time this invocation has been running, so a slow step logs when it really was.
      const entry = `${logClock(new Date(o.now.getTime() + Date.now() - created))} ${line}\n`;
      await o.db.update(runs).set({ log: sql`coalesce(${runs.log}, '') || ${entry}` }).where(eq(runs.id, o.runId));
    },
  };
}

/** run_key prefix of the one-off backfill runs (tools/backfill.ts): only that tool advances them, never the daily paths. */
export const BACKFILL_KEY_PREFIX = 'backfill-';
const notBackfill = notLike(runs.runKey, `${BACKFILL_KEY_PREFIX}%`);

/** Default for a missed or first run: look back this far. */
export const DEFAULT_LOOKBACK_MS = 7 * 24 * 3_600_000;

/**
 * Fetch window start for a run: the started_at of the latest `done` daily (non-backfill) run that
 * started before it, so a missed or failed slot is covered by the next one; 7 days before this run if none succeeded.
 */
export async function sinceForRun(db: Db, runId: string): Promise<Date> {
  const [me] = await db.select({ startedAt: runs.startedAt }).from(runs).where(eq(runs.id, runId));
  if (!me) throw new Error(`run ${runId} not found`);
  const [prev] = await db
    .select({ startedAt: runs.startedAt })
    .from(runs)
    .where(and(eq(runs.status, 'done'), lt(runs.startedAt, me.startedAt), notBackfill))
    .orderBy(desc(runs.startedAt))
    .limit(1);
  return prev?.startedAt ?? new Date(me.startedAt.getTime() - DEFAULT_LOOKBACK_MS);
}

/** Adapts a fetch step that needs the window start; Task 13 wraps its fetch step with this. */
export const withSince =
  (f: (ctx: RunCtx, since: Date) => Promise<RunStatus>): Step =>
  async (ctx) =>
    f(ctx, await sinceForRun(ctx.db, ctx.runId));

/** The Batch API's own limit; a batch still unresolved after this is given up on. */
export const BATCH_GIVE_UP_MS = 24 * 3_600_000;

/**
 * Waits for the Batch API: stays `submitted` until the run's batch has ended. A `batchStatus`
 * error (transient network or API trouble) is logged and retried on the next tick; only after
 * 24 h since the run started does the run fail.
 */
export const waitForBatch: Step = async (ctx) => {
  const [r] = await ctx.db
    .select({ batchId: runs.batchId, startedAt: runs.startedAt })
    .from(runs)
    .where(eq(runs.id, ctx.runId));
  if (!r) throw new Error(`run ${ctx.runId} not found`);
  if (!r.batchId) {
    await ctx.log('submitted: no batch to wait for');
    return 'collecting';
  }
  let state: string;
  try {
    state = await ctx.llm.batchStatus(r.batchId);
  } catch (e) {
    state = `error: ${e instanceof Error ? e.message : String(e)}`;
    await ctx.log(`submitted: batchStatus(${r.batchId}) failed, will retry: ${state.slice(7)}`);
  }
  if (state === 'ended') return 'collecting';
  if (ctx.now.getTime() - r.startedAt.getTime() >= BATCH_GIVE_UP_MS) {
    throw new Error(`batch ${r.batchId} not collected within 24 h of the run starting (last status: ${state})`);
  }
  return 'submitted';
};

export const defaultSteps: StepRegistry = {
  fetching: withSince(fetchStep),
  triaging: triageStep,
  selecting: selectingStep,
  submitted: waitForBatch,
  collecting: collectingStep,
};

/**
 * Starts the run for the current LA slot. Returns null when `now` is not an 08/18 LA hour (the
 * DST twin) or the slot's run already exists. A `manual` trigger uses FORCE_RUN_KEY when set,
 * at any hour (Task 20, preview runs).
 */
export async function startRun(db: Db, trigger: RunTrigger, now: Date): Promise<{ runId: string } | null> {
  const forced = trigger === 'manual' ? process.env.FORCE_RUN_KEY : undefined;
  const runKey = forced || laSlot(now).runKey;
  if (!runKey) return null;
  const rows = await db
    .insert(runs)
    .values({ runKey, trigger, status: 'fetching', startedAt: now, counts: zeroCounts() })
    .onConflictDoNothing({ target: runs.runKey })
    .returning({ id: runs.id });
  return rows[0] ? { runId: rows[0].id } : null;
}

/** Oldest run that stopped before submitting (time budget or crash), for the next tick to resume. */
export async function resumableRun(db: Db): Promise<string | null> {
  const [r] = await db
    .select({ id: runs.id })
    .from(runs)
    .where(and(inArray(runs.status, PRE_SUBMIT), notBackfill))
    .orderBy(asc(runs.startedAt))
    .limit(1);
  return r?.id ?? null;
}

async function statusOf(db: Db, runId: string): Promise<RunStatus> {
  const [r] = await db.select({ status: runs.status }).from(runs).where(eq(runs.id, runId));
  if (!r) throw new Error(`run ${runId} not found`);
  return r.status as RunStatus;
}

/** How long a step claim holds; above the 240 s step budget, below the 300 s function limit. */
export const LEASE_SECONDS = 280;
const leaseFree = sql`(${runs.leaseUntil} is null or ${runs.leaseUntil} < now())`;
// Millisecond precision so the claimed value round-trips through a JS Date for the owner check.
const leaseExpiry = sql`date_trunc('milliseconds', now() + interval '${sql.raw(String(LEASE_SECONDS))} seconds')`;

/**
 * Claims the run's step lease if the run is still at `from` and no one else holds it. Returns the
 * claimed lease value (the owner token for the status write), or null.
 */
async function claim(db: Db, runId: string, from: RunStatus): Promise<Date | null> {
  const rows = await db
    .update(runs)
    .set({ leaseUntil: leaseExpiry })
    .where(and(eq(runs.id, runId), eq(runs.status, from), leaseFree))
    .returning({ lease: runs.leaseUntil });
  return rows[0]?.lease ?? null;
}

/**
 * Runs the step for `from` on a run whose lease this caller holds, then writes the result with a
 * compare-and-set on `from` and clears the lease (also when the step says "not yet" or throws).
 */
/**
 * The one cleanup for a run that has just become `failed`, whichever step failed:
 *  - its still-`selected` items go back to 'triaged' (releaseItems, also used by the per-run cap),
 *    so a later run can pick them;
 *  - its `draft` story rows (a collect in progress) become `lint_failed` with rule 'run-failed'.
 * Errors are logged, never thrown: the run is already failed.
 */
export async function onRunFailed(ctx: RunCtx): Promise<void> {
  try {
    const released = await releaseItems(ctx.db, ctx.runId);
    const report = { ok: false, errors: [{ rule: 'run-failed', text: 'the run failed before this story was finished' }], warnings: [] };
    const drafts = await ctx.db
      .update(stories)
      .set({ status: 'lint_failed', lintReport: report })
      .where(and(eq(stories.runId, ctx.runId), eq(stories.status, 'draft')))
      .returning({ id: stories.id });
    await ctx.log(`run failed: released ${released} items, ${drafts.length} draft stories set to lint_failed (run-failed)`);
  } catch (e) {
    console.error(`onRunFailed: cleanup of run ${ctx.runId} failed`, e);
  }
}

/** Task 22: once per run, when it reaches `done` (the status write is a compare-and-set, so only one caller gets here). Never fails the run. */
async function writeBackAtDone(ctx: RunCtx): Promise<void> {
  try {
    const [r] = await ctx.db.select({ runKey: runs.runKey }).from(runs).where(eq(runs.id, ctx.runId));
    if (r) await writeBack(ctx, r.runKey);
  } catch (e) {
    console.error(`write-back for run ${ctx.runId} failed`, e);
  }
}

async function runClaimed(ctx: RunCtx, from: ActiveStatus, lease: Date, steps: StepRegistry): Promise<RunStatus> {
  // Write only while this invocation still owns the claim (status unchanged, lease not re-taken).
  const at = and(eq(runs.id, ctx.runId), eq(runs.status, from), eq(runs.leaseUntil, lease));
  let next: RunStatus;
  try {
    const step = steps[from];
    if (!step) throw new Error(`no step for status "${from}"`);
    next = await step(ctx);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await ctx.log(`${from} failed: ${msg}`);
    const done = await ctx.db
      .update(runs)
      .set({ status: 'failed', error: msg, finishedAt: ctx.now, leaseUntil: null })
      .where(at)
      .returning({ id: runs.id });
    if (!done.length) return statusOf(ctx.db, ctx.runId);
    await onRunFailed(ctx);
    return 'failed';
  }
  const moved = await ctx.db
    .update(runs)
    .set({ status: next, leaseUntil: null, ...(TERMINAL.has(next) ? { finishedAt: ctx.now } : {}) })
    .where(at)
    .returning({ id: runs.id });
  if (!moved.length) return statusOf(ctx.db, ctx.runId);
  if (next !== from) await ctx.log(`${from} → ${next}`);
  if (next === 'failed') await onRunFailed(ctx);
  if (next === 'done') await writeBackAtDone(ctx);
  return next;
}

export type AdvanceResult = {
  status: RunStatus;
  /** False when nothing ran: the run is terminal, or another invocation holds its claim. */
  executed: boolean;
};

/**
 * Executes at most one step for the run's current status and stores the result. Before the step
 * runs, the caller claims a lease on (run, status); if the run is terminal, another invocation
 * holds the lease, or the run already moved, nothing executes and `executed` is false, so a step
 * never runs twice concurrently. Callers that loop must stop on `executed: false`.
 */
export async function tryAdvanceRun(ctx: RunCtx, steps: StepRegistry = defaultSteps): Promise<AdvanceResult> {
  const from = await statusOf(ctx.db, ctx.runId);
  if (TERMINAL.has(from)) return { status: from, executed: false };
  const lease = await claim(ctx.db, ctx.runId, from);
  if (!lease) return { status: await statusOf(ctx.db, ctx.runId), executed: false };
  return { status: await runClaimed(ctx, from as ActiveStatus, lease, steps), executed: true };
}

/** tryAdvanceRun, returning only the resulting status. */
export async function advanceRun(ctx: RunCtx, steps: StepRegistry = defaultSteps): Promise<RunStatus> {
  return (await tryAdvanceRun(ctx, steps)).status;
}

/** Arbitrary constant key for the collect lock (pg advisory locks take a bigint). */
export const COLLECT_LOCK_KEY = 0x706d6473; // "pmds"

export type CollectOpts = {
  db: Db;
  getLlm: () => Llm;
  fetcher: typeof fetch;
  now: Date;
  steps?: StepRegistry;
  waitUntil?: (p: Promise<unknown>) => void;
};

/**
 * Collects every run waiting on a batch (TD §3.3): `submitted` runs whose batch has ended move to
 * `collecting` and on to `done`. Called by every cron tick and by GET /api/feed.
 *  1. A short transaction takes `pg_try_advisory_xact_lock` and claims the step lease of every
 *     pending run whose lease is free, then commits. A caller that can't take the lock returns [].
 *  2. Each claimed run's step (network calls included) runs outside any transaction, and its
 *     result is written with its own compare-and-set. One run's failure doesn't affect the others.
 * Returns each claimed run's resulting status.
 */
export async function collectIfEnded(o: CollectOpts): Promise<{ runId: string; status: RunStatus }[]> {
  // Cheap check first, so the common feed request opens no transaction.
  const [any] = await o.db.select({ id: runs.id }).from(runs).where(and(inArray(runs.status, POST_SUBMIT), notBackfill)).limit(1);
  if (!any) return [];
  const llm = o.getLlm();
  const claimed = await o.db.transaction(async (tx) => {
    const res = (await tx.execute(sql`select pg_try_advisory_xact_lock(${COLLECT_LOCK_KEY}) as locked`)) as unknown as {
      rows: { locked: boolean }[];
    };
    if (!res.rows[0]?.locked) return [];
    return tx
      .update(runs)
      .set({ leaseUntil: leaseExpiry })
      .where(and(inArray(runs.status, POST_SUBMIT), notBackfill, leaseFree))
      .returning({ id: runs.id, status: runs.status, startedAt: runs.startedAt, lease: runs.leaseUntil });
  });
  claimed.sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
  const steps = o.steps ?? defaultSteps;
  const out: { runId: string; status: RunStatus }[] = [];
  for (const { id, status: from, lease } of claimed) {
    const ctx = makeRunCtx({ db: o.db, llm, fetcher: o.fetcher, runId: id, now: o.now, waitUntil: o.waitUntil });
    try {
      let status = await runClaimed(ctx, from as ActiveStatus, lease!, steps);
      // submitted → collecting → done in one pass when the batch has ended.
      if (status === 'collecting' && from === 'submitted') status = await advanceRun(ctx, steps);
      out.push({ runId: id, status });
    } catch (e) {
      // runClaimed records step errors itself; this is a database write failing. Free the lease
      // so the next tick retries, and keep going with the other runs.
      console.error(`collectIfEnded: run ${id} failed to advance`, e);
      await o.db
        .update(runs)
        .set({ leaseUntil: null })
        .where(and(eq(runs.id, id), eq(runs.leaseUntil, lease!)))
        .catch(() => {});
      out.push({ runId: id, status: from as RunStatus });
    }
  }
  return out;
}
