// Run state machine (TD §3, §3.3). Each slot is one `runs` row that moves
//   fetching → triaging → selecting → submitted → collecting → done   (or → failed)
// one step per advanceRun() call, so no single Vercel invocation needs to outlive 300 s and a
// run interrupted mid-way resumes on the next cron tick. Step modules (Tasks 13–18) plug into
// the StepRegistry; until they land, the defaults below log and advance.
import { and, asc, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import type { Db } from './db/client.js';
import { runs } from './db/schema.js';
import type { Llm } from './llm.js';
import { laSlot } from '../shared/schedule.js';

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
  /** Appends one line to runs.log (Task 20 replaces this with a structured log). */
  log: (line: string) => Promise<void>;
};

/**
 * One pipeline step. Returns the status the run should move to. Returning the run's current
 * status means "not ready yet" (e.g. submitted while the batch is still in progress); throwing
 * marks the run failed. Steps must be safe to re-run: a crash between the step's own writes and
 * the status update re-executes the step on the next tick.
 */
export type Step = (ctx: RunCtx) => Promise<RunStatus>;
export type StepRegistry = Record<ActiveStatus, Step>;

const nextOf = (s: ActiveStatus): RunStatus => RUN_ORDER[RUN_ORDER.indexOf(s) + 1]!;

export function makeRunCtx(o: Omit<RunCtx, 'log'>): RunCtx {
  return {
    ...o,
    log: async (line) => {
      const entry = `${new Date().toISOString()} ${line}\n`;
      await o.db.update(runs).set({ log: sql`coalesce(${runs.log}, '') || ${entry}` }).where(eq(runs.id, o.runId));
    },
  };
}

/** Default for a missed or first run: look back this far. */
export const DEFAULT_LOOKBACK_MS = 7 * 24 * 3_600_000;

/**
 * Fetch window start for a run: the started_at of the latest `done` run that started before it,
 * so a missed or failed slot is covered by the next one; 7 days before this run if none succeeded.
 */
export async function sinceForRun(db: Db, runId: string): Promise<Date> {
  const [me] = await db.select({ startedAt: runs.startedAt }).from(runs).where(eq(runs.id, runId));
  if (!me) throw new Error(`run ${runId} not found`);
  const [prev] = await db
    .select({ startedAt: runs.startedAt })
    .from(runs)
    .where(and(eq(runs.status, 'done'), lt(runs.startedAt, me.startedAt)))
    .orderBy(desc(runs.startedAt))
    .limit(1);
  return prev?.startedAt ?? new Date(me.startedAt.getTime() - DEFAULT_LOOKBACK_MS);
}

/** Adapts a fetch step that needs the window start; Task 13 wraps its fetch step with this. */
export const withSince =
  (f: (ctx: RunCtx, since: Date) => Promise<RunStatus>): Step =>
  async (ctx) =>
    f(ctx, await sinceForRun(ctx.db, ctx.runId));

const placeholder =
  (from: ActiveStatus): Step =>
  async (ctx) => {
    await ctx.log(`${from}: step not implemented yet`);
    return nextOf(from);
  };

/** Waits for the Batch API: stays `submitted` until the run's batch has ended. */
export const waitForBatch: Step = async (ctx) => {
  const [r] = await ctx.db.select({ batchId: runs.batchId }).from(runs).where(eq(runs.id, ctx.runId));
  if (!r?.batchId) {
    await ctx.log('submitted: no batch to wait for');
    return 'collecting';
  }
  return (await ctx.llm.batchStatus(r.batchId)) === 'ended' ? 'collecting' : 'submitted';
};

export const defaultSteps: StepRegistry = {
  fetching: withSince(async (ctx, since) => {
    await ctx.log(`fetching: step not implemented yet (since ${since.toISOString()})`);
    return 'triaging';
  }),
  triaging: placeholder('triaging'),
  selecting: placeholder('selecting'),
  submitted: waitForBatch,
  collecting: placeholder('collecting'),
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
    .values({ runKey, trigger, status: 'fetching', startedAt: now })
    .onConflictDoNothing({ target: runs.runKey })
    .returning({ id: runs.id });
  return rows[0] ? { runId: rows[0].id } : null;
}

/** Oldest run that stopped before submitting (time budget or crash), for the next tick to resume. */
export async function resumableRun(db: Db): Promise<string | null> {
  const [r] = await db
    .select({ id: runs.id })
    .from(runs)
    .where(inArray(runs.status, PRE_SUBMIT))
    .orderBy(asc(runs.startedAt))
    .limit(1);
  return r?.id ?? null;
}

async function statusOf(db: Db, runId: string): Promise<RunStatus> {
  const [r] = await db.select({ status: runs.status }).from(runs).where(eq(runs.id, runId));
  if (!r) throw new Error(`run ${runId} not found`);
  return r.status as RunStatus;
}

/**
 * Executes exactly one step for the run's current status and stores the result. Terminal runs
 * return unchanged. The status write is compare-and-set on the status the step started from, so
 * if a concurrent invocation already moved the run, its status wins and is returned.
 */
export async function advanceRun(ctx: RunCtx, steps: StepRegistry = defaultSteps): Promise<RunStatus> {
  const from = await statusOf(ctx.db, ctx.runId);
  if (TERMINAL.has(from)) return from;
  const step = steps[from as ActiveStatus];
  let next: RunStatus;
  try {
    if (!step) throw new Error(`no step for status "${from}"`);
    next = await step(ctx);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await ctx.log(`${from} failed: ${msg}`);
    const done = await ctx.db
      .update(runs)
      .set({ status: 'failed', error: msg, finishedAt: ctx.now })
      .where(and(eq(runs.id, ctx.runId), eq(runs.status, from)))
      .returning({ id: runs.id });
    return done.length ? 'failed' : statusOf(ctx.db, ctx.runId);
  }
  if (next === from) return from;
  const moved = await ctx.db
    .update(runs)
    .set({ status: next, ...(TERMINAL.has(next) ? { finishedAt: ctx.now } : {}) })
    .where(and(eq(runs.id, ctx.runId), eq(runs.status, from)))
    .returning({ id: runs.id });
  if (!moved.length) return statusOf(ctx.db, ctx.runId);
  await ctx.log(`${from} → ${next}`);
  return next;
}

/** Arbitrary constant key for the collect lock (pg advisory locks take a bigint). */
export const COLLECT_LOCK_KEY = 0x706d6473; // "pmds"

export type CollectOpts = {
  db: Db;
  getLlm: () => Llm;
  fetcher: typeof fetch;
  now: Date;
  steps?: StepRegistry;
};

/**
 * Collects every run waiting on a batch (TD §3.3): `submitted` runs whose batch has ended move to
 * `collecting` and on to `done`. Called by every cron tick and by GET /api/feed. Runs under a
 * transaction-scoped advisory lock; a caller that can't take it returns [] at once (someone else
 * is collecting). Returns each pending run's resulting status.
 */
export async function collectIfEnded(o: CollectOpts): Promise<{ runId: string; status: RunStatus }[]> {
  // Cheap check first, so the common feed request opens no transaction.
  const [any] = await o.db.select({ id: runs.id }).from(runs).where(inArray(runs.status, POST_SUBMIT)).limit(1);
  if (!any) return [];
  const llm = o.getLlm();
  return o.db.transaction(async (tx) => {
    const res = (await tx.execute(sql`select pg_try_advisory_xact_lock(${COLLECT_LOCK_KEY}) as locked`)) as unknown as {
      rows: { locked: boolean }[];
    };
    if (!res.rows[0]?.locked) return [];
    const pending = await tx
      .select({ id: runs.id })
      .from(runs)
      .where(inArray(runs.status, POST_SUBMIT))
      .orderBy(asc(runs.startedAt));
    const out: { runId: string; status: RunStatus }[] = [];
    for (const { id } of pending) {
      const ctx = makeRunCtx({ db: tx, llm, fetcher: o.fetcher, runId: id, now: o.now });
      let status = await advanceRun(ctx, o.steps);
      // submitted → collecting → done in one pass when the batch has ended.
      if (status === 'collecting') status = await advanceRun(ctx, o.steps);
      out.push({ runId: id, status });
    }
    return out;
  });
}
