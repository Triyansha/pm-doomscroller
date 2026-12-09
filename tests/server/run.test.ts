import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { makeRun } from '../../server/routes/run';
import { runs } from '../../server/db/schema';
import {
  advanceRun, collectIfEnded, defaultSteps, makeRunCtx, sinceForRun, startRun, withSince,
  type RunStatus, type StepRegistry,
} from '../../server/run';
import type { Db } from '../../server/db/client';
import type { Llm } from '../../server/llm';
import { makeTestDb } from '../helpers/db';
import { fakeLlm } from '../helpers/fake-llm';

const SLOT = new Date('2027-07-01T15:10:00Z'); // LA 08:10, key 2027-07-01-08
const OFF = new Date('2027-07-01T17:00:00Z'); // LA 10:00, no slot
const SECRET = 'cron-secret-0123456789';

let db: Db;
beforeEach(async () => {
  db = await makeTestDb();
  vi.stubEnv('CRON_SECRET', SECRET);
});
afterEach(() => vi.unstubAllEnvs());

const row = async (id: string) => (await db.select().from(runs).where(eq(runs.id, id)))[0]!;
const llmWith = (status: 'in_progress' | 'ended'): Llm => ({ ...fakeLlm({}), batchStatus: async () => status });
const ctxFor = (runId: string, llm: Llm = fakeLlm({}), now = SLOT) => makeRunCtx({ db, llm, fetcher: fetch, runId, now });
const insertRun = async (runKey: string, status: RunStatus, startedAt: Date, batchId?: string) =>
  (await db.insert(runs).values({ runKey, trigger: 'cron', status, startedAt, batchId }).returning({ id: runs.id }))[0]!.id;

describe('startRun', () => {
  it('startRun is idempotent per run_key', async () => {
    const [a, b] = await Promise.all([startRun(db, 'cron', SLOT), startRun(db, 'cron', SLOT)]);
    expect([a, b].filter(Boolean)).toHaveLength(1);
    const all = await db.select().from(runs);
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ runKey: '2027-07-01-08', trigger: 'cron', status: 'fetching' });
    expect(await startRun(db, 'cron', new Date('2027-07-01T15:50:00Z'))).toBeNull();
  });

  it('returns null outside an LA slot hour', async () => {
    expect(await startRun(db, 'cron', OFF)).toBeNull();
    expect(await db.select().from(runs)).toHaveLength(0);
  });

  it('a manual run uses FORCE_RUN_KEY at any hour; cron ignores it', async () => {
    vi.stubEnv('FORCE_RUN_KEY', 'manual-preview-1');
    expect(await startRun(db, 'cron', OFF)).toBeNull();
    const r = await startRun(db, 'manual', OFF);
    expect(r).not.toBeNull();
    expect((await row(r!.runId)).runKey).toBe('manual-preview-1');
    expect(await startRun(db, 'manual', OFF)).toBeNull();
  });
});

describe('advanceRun', () => {
  it('executes one step per call through fetching → triaging → selecting → submitted → collecting → done', async () => {
    const { runId } = (await startRun(db, 'cron', SLOT))!;
    const seen: RunStatus[] = [];
    // selecting is stubbed: the real step (Task 17) goes straight to done when nothing is triaged.
    const steps: StepRegistry = { ...defaultSteps, selecting: async () => 'submitted' };
    for (let i = 0; i < 5; i++) seen.push(await advanceRun(ctxFor(runId, llmWith('ended')), steps));
    expect(seen).toEqual(['triaging', 'selecting', 'submitted', 'collecting', 'done']);
    const r = await row(runId);
    expect(r.status).toBe('done');
    expect(r.finishedAt).not.toBeNull();
    expect(r.log).toContain('collect: no generation in this run');
    expect(await advanceRun(ctxFor(runId))).toBe('done'); // terminal: no step runs
  });

  it('the default selecting step ends the run when there is nothing to generate', async () => {
    const runId = await insertRun('nothing', 'selecting', SLOT);
    expect(await advanceRun(ctxFor(runId))).toBe('done');
    const r = await row(runId);
    expect(r.batchId).toBeNull();
    expect(r.log).toContain('no generation: nothing selected');
  });

  it('submitted stays submitted until the batch has ended', async () => {
    const runId = await insertRun('k', 'submitted', SLOT, 'batch_1');
    expect(await advanceRun(ctxFor(runId, llmWith('in_progress')))).toBe('submitted');
    expect((await row(runId)).status).toBe('submitted');
    expect(await advanceRun(ctxFor(runId, llmWith('ended')))).toBe('collecting');
  });

  it('records a throwing step as failed with error text and a log line', async () => {
    const { runId } = (await startRun(db, 'cron', SLOT))!;
    const steps: StepRegistry = { ...defaultSteps, fetching: async () => { throw new Error('feed exploded'); } };
    expect(await advanceRun(ctxFor(runId), steps)).toBe('failed');
    const r = await row(runId);
    expect(r).toMatchObject({ status: 'failed', error: 'feed exploded' });
    expect(r.finishedAt).not.toBeNull();
    expect(r.log).toMatch(/fetching failed: feed exploded/);
  });

  it('does not overwrite a status another invocation already advanced', async () => {
    const { runId } = (await startRun(db, 'cron', SLOT))!;
    const steps: StepRegistry = {
      ...defaultSteps,
      fetching: async () => {
        await db.update(runs).set({ status: 'selecting' }).where(eq(runs.id, runId)); // a concurrent caller
        return 'triaging';
      },
    };
    expect(await advanceRun(ctxFor(runId), steps)).toBe('selecting');
    expect((await row(runId)).status).toBe('selecting');
  });
});

describe('step lease', () => {
  it('two concurrent advanceRun calls execute the step exactly once', async () => {
    const { runId } = (await startRun(db, 'cron', SLOT))!;
    let calls = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const steps: StepRegistry = { ...defaultSteps, fetching: async () => { calls++; await gate; return 'triaging'; } };
    const a = advanceRun(ctxFor(runId), steps);
    const b = advanceRun(ctxFor(runId), steps);
    // The executing call is parked on the gate, so whichever settles first is the one that lost the claim.
    expect(await Promise.race([a, b])).toBe('fetching');
    release();
    expect((await Promise.all([a, b])).sort()).toEqual(['fetching', 'triaging']);
    expect(calls).toBe(1);
    const r = await row(runId);
    expect(r).toMatchObject({ status: 'triaging', leaseUntil: null });
  });

  it('a step that says "not yet" releases the lease for the next tick', async () => {
    const runId = await insertRun('k', 'submitted', SLOT, 'b');
    expect(await advanceRun(ctxFor(runId, llmWith('in_progress')))).toBe('submitted');
    expect((await row(runId)).leaseUntil).toBeNull();
    expect(await advanceRun(ctxFor(runId, llmWith('ended')))).toBe('collecting');
  });

  it('a live lease held elsewhere skips the step', async () => {
    const { runId } = (await startRun(db, 'cron', SLOT))!;
    await db.update(runs).set({ leaseUntil: new Date(Date.now() + 60_000) }).where(eq(runs.id, runId));
    let calls = 0;
    const steps: StepRegistry = { ...defaultSteps, fetching: async () => { calls++; return 'triaging'; } };
    expect(await advanceRun(ctxFor(runId), steps)).toBe('fetching');
    expect(calls).toBe(0);
    await db.update(runs).set({ leaseUntil: new Date(Date.now() - 1000) }).where(eq(runs.id, runId)); // expired
    expect(await advanceRun(ctxFor(runId), steps)).toBe('triaging');
  });
});

describe('waitForBatch', () => {
  it('a transient batchStatus error keeps the run submitted; after 24 h it fails', async () => {
    const runId = await insertRun('k', 'submitted', SLOT, 'b_flaky');
    const llm: Llm = { ...fakeLlm({}), batchStatus: async () => { throw new Error('529 overloaded'); } };
    expect(await advanceRun(ctxFor(runId, llm, new Date(SLOT.getTime() + 60_000)))).toBe('submitted');
    let r = await row(runId);
    expect(r.status).toBe('submitted');
    expect(r.error).toBeNull();
    expect(r.log).toMatch(/batchStatus\(b_flaky\) failed, will retry: 529 overloaded/);
    expect(await advanceRun(ctxFor(runId, llm, new Date(SLOT.getTime() + 25 * 3_600_000)))).toBe('failed');
    r = await row(runId);
    expect(r.status).toBe('failed');
    expect(r.error).toMatch(/batch b_flaky not collected within 24 h.*529 overloaded/);
  });
});

describe('since', () => {
  it('defaults to 7 days before the run when no run has succeeded', async () => {
    const { runId } = (await startRun(db, 'cron', SLOT))!;
    expect((await sinceForRun(db, runId)).toISOString()).toBe(new Date(SLOT.getTime() - 7 * 86_400_000).toISOString());
  });

  it('a missed slot fetches since the last successful run', async () => {
    const lastGood = new Date('2027-06-30T01:05:00Z');
    await insertRun('2027-06-29-18', 'done', lastGood);
    await insertRun('2027-06-30-08', 'failed', new Date('2027-06-30T15:05:00Z')); // missed slot
    await insertRun('2027-06-28-08', 'done', new Date('2027-06-28T15:05:00Z')); // older success
    await insertRun('2027-07-02-08', 'done', new Date('2027-07-02T15:05:00Z')); // later, ignored
    const { runId } = (await startRun(db, 'cron', SLOT))!;
    const got: Date[] = [];
    const steps: StepRegistry = { ...defaultSteps, fetching: withSince(async (_ctx, since) => { got.push(since); return 'triaging'; }) };
    expect(await advanceRun(ctxFor(runId), steps)).toBe('triaging');
    expect(got.map((d) => d.toISOString())).toEqual([lastGood.toISOString()]);
  });

  it('a done backfill run newer than the last daily run does not move since', async () => {
    const lastDaily = new Date('2027-06-30T01:05:00Z');
    await insertRun('2027-06-29-18', 'done', lastDaily);
    await insertRun('backfill-2027-06', 'done', new Date('2027-06-30T20:00:00Z')); // newer, but a backfill
    const { runId } = (await startRun(db, 'cron', SLOT))!;
    expect((await sinceForRun(db, runId)).toISOString()).toBe(lastDaily.toISOString());
  });
});

describe('collectIfEnded', () => {
  it('collects submitted runs whose batch ended and leaves running batches alone', async () => {
    const ended = await insertRun('a', 'submitted', SLOT, 'b_ended');
    const running = await insertRun('b', 'submitted', SLOT, 'b_running');
    const llm: Llm = { ...fakeLlm({}), batchStatus: async (id) => (id === 'b_ended' ? 'ended' : 'in_progress') };
    const out = await collectIfEnded({ db, getLlm: () => llm, fetcher: fetch, now: SLOT });
    expect(out).toEqual(expect.arrayContaining([{ runId: ended, status: 'done' }, { runId: running, status: 'submitted' }]));
    expect((await row(ended)).status).toBe('done');
    expect((await row(running)).status).toBe('submitted');
  });

  it('one run whose step throws does not stop another from advancing', async () => {
    const bad = await insertRun('bad', 'submitted', SLOT, 'b_bad');
    const good = await insertRun('good', 'submitted', new Date(SLOT.getTime() + 1000), 'b_good');
    const llm: Llm = {
      ...fakeLlm({}),
      batchStatus: async (id) => {
        if (id === 'b_bad') throw new Error('boom');
        return 'ended';
      },
    };
    const steps: StepRegistry = {
      ...defaultSteps,
      submitted: async (ctx) => {
        const [r] = await ctx.db.select({ b: runs.batchId }).from(runs).where(eq(runs.id, ctx.runId));
        if (r!.b === 'b_bad') throw new Error('collect exploded');
        return (await ctx.llm.batchStatus(r!.b!)) === 'ended' ? 'collecting' : 'submitted';
      },
    };
    const out = await collectIfEnded({ db, getLlm: () => llm, fetcher: fetch, now: SLOT, steps });
    expect(out).toEqual([{ runId: bad, status: 'failed' }, { runId: good, status: 'done' }]);
    expect((await row(good)).status).toBe('done');
    expect((await row(bad)).error).toBe('collect exploded');
  });

  it('skips runs whose lease another invocation holds', async () => {
    const id = await insertRun('held', 'submitted', SLOT, 'b');
    await db.update(runs).set({ leaseUntil: new Date(Date.now() + 60_000) }).where(eq(runs.id, id));
    expect(await collectIfEnded({ db, getLlm: () => llmWith('ended'), fetcher: fetch, now: SLOT })).toEqual([]);
    expect((await row(id)).status).toBe('submitted');
  });

  it('finishes a run left in collecting', async () => {
    const id = await insertRun('c', 'collecting', SLOT, 'x');
    await collectIfEnded({ db, getLlm: () => fakeLlm({}), fetcher: fetch, now: SLOT });
    expect((await row(id)).status).toBe('done');
  });
});

describe('GET /api/run', () => {
  const cron = (h: Record<string, string> = { authorization: `Bearer ${SECRET}` }) => new Request('https://app.test/api/run', { headers: h });
  const handler = (now: () => Date, steps?: StepRegistry, llm: Llm = llmWith('in_progress')) =>
    makeRun({ getDb: () => db, now, getLlm: () => llm, fetcher: fetch }, steps);

  it('rejects a request without the cron secret', async () => {
    const res = await handler(() => SLOT)(cron({}));
    expect(res.status).toBe(401);
    expect(await db.select().from(runs)).toHaveLength(0);
  });

  it('returns 500 without inserting a run when the LLM cannot be created', async () => {
    const res = await makeRun({ getDb: () => db, now: () => SLOT, getLlm: () => { throw new Error('ANTHROPIC_API_KEY is not set'); } })(cron());
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'ANTHROPIC_API_KEY is not set' });
    expect(await db.select().from(runs)).toHaveLength(0);
  });

  it('starts the slot run and advances it to submitted', async () => {
    const steps: StepRegistry = {
      ...defaultSteps,
      selecting: async (ctx) => {
        await ctx.db.update(runs).set({ batchId: 'b_running' }).where(eq(runs.id, ctx.runId));
        return 'submitted';
      },
    };
    const res = await handler(() => SLOT, steps)(cron());
    expect(res.status).toBe(200);
    const b = (await res.json()) as { runId: string | null; status: RunStatus };
    expect(b.status).toBe('submitted');
    expect((await row(b.runId!)).status).toBe('submitted');
  });

  it('a DST twin (non-slot hour) starts nothing but still collects ended batches', async () => {
    const id = await insertRun('earlier', 'submitted', SLOT, 'b1');
    const res = await handler(() => OFF, undefined, llmWith('ended'))(cron());
    expect(res.status).toBe(200);
    const b = (await res.json()) as { runId: string | null; collected: { runId: string; status: RunStatus }[] };
    expect(b.runId).toBeNull();
    expect(b.collected).toEqual([{ runId: id, status: 'done' }]);
    expect(await db.select().from(runs)).toHaveLength(1);
  });

  it('stops advancing after 240 s and leaves the run resumable', async () => {
    let t = SLOT.getTime();
    const now = () => new Date((t += 100_000)); // every clock read moves 100 s
    const stuck: StepRegistry = { ...defaultSteps, fetching: async () => 'fetching' };
    const res = await handler(now, stuck)(cron({ authorization: `Bearer ${SECRET}` }));
    const b = (await res.json()) as { runId: string; status: RunStatus; steps: number; collectDeferred?: boolean };
    expect(b.status).toBe('fetching');
    expect(b.steps).toBeLessThanOrEqual(3);
    expect(b.collectDeferred).toBe(true);
    expect((await row(b.runId)).log).toContain('collect deferred');
  });

  it('stops at once when another invocation holds the run, and still collects', async () => {
    const held = await insertRun('earlier', 'triaging', new Date('2027-07-01T01:05:00Z'));
    await db.update(runs).set({ leaseUntil: new Date(Date.now() + 60_000) }).where(eq(runs.id, held));
    const waiting = await insertRun('batch', 'submitted', new Date('2027-06-30T15:05:00Z'), 'b_done');
    let calls = 0;
    const counting: StepRegistry = {
      ...defaultSteps,
      triaging: async () => { calls++; return 'selecting'; },
    };
    let t = OFF.getTime();
    let reads = 0;
    const now = () => { reads++; return new Date((t += 1000)); };
    const res = await handler(now, counting, llmWith('ended'))(cron());
    const b = (await res.json()) as { runId: string; status: RunStatus; steps: number; busy: boolean; collected: unknown };
    expect(b).toMatchObject({ runId: held, status: 'triaging', steps: 1, busy: true });
    expect(calls).toBe(0);
    expect(reads).toBeLessThan(10); // no spin until the 240 s budget
    expect(b.collected).toEqual([{ runId: waiting, status: 'done' }]);
    expect((await row(held)).status).toBe('triaging');
  });

  it('a status write is dropped when this invocation no longer owns the lease', async () => {
    const { runId } = (await startRun(db, 'cron', SLOT))!;
    const steps: StepRegistry = {
      ...defaultSteps,
      fetching: async () => {
        // The lease expired mid-step and another invocation re-claimed it.
        await db.update(runs).set({ leaseUntil: new Date(Date.now() + 999_000) }).where(eq(runs.id, runId));
        return 'triaging';
      },
    };
    expect(await advanceRun(ctxFor(runId), steps)).toBe('fetching');
    expect((await row(runId)).status).toBe('fetching');
  });

  it('resumes an unfinished run from an earlier slot when no new run starts', async () => {
    const id = await insertRun('earlier', 'triaging', new Date('2027-07-01T01:05:00Z'));
    const res = await handler(() => OFF)(cron());
    const b = (await res.json()) as { runId: string; status: RunStatus };
    expect(b.runId).toBe(id);
    expect(b.status).toBe('done'); // nothing was triaged, so selecting ends the run without a batch
  });
});
