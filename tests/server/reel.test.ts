import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { eq } from 'drizzle-orm';
import validStory from '../fixtures/stories/valid.json';
import { makeTestDb } from '../helpers/db';
import { fakeLlm } from '../helpers/fake-llm';
import type { Db } from '../../server/db/client';
import { costLedger, shortJobs, stories } from '../../server/db/schema';
import { checkReel, makeReel, REEL_MAX_ATTEMPTS, REEL_SETTLE_MS, reelCustomId, reelTick } from '../../server/reel';
import { chooseTemplate, resolveBrand, worldFor } from '../../server/reel-template';
import { shortCustomId, shortTick, SHORT_SETTLE_MS } from '../../server/short';
import { CASTS, VOICES, VOICE_SPEED, ReelSchema } from '../../shared/reel';
import type { Story } from '../../shared/schema';
import { goodScript } from './reel-fixture';

const base = validStory as unknown as Story;
const NOW = new Date('2027-07-01T15:00:00Z');
const later = (ms: number) => new Date(NOW.getTime() + ms);
const answer = (input: unknown) => ({ toolInput: input, stopReason: 'tool_use', usage: { input_tokens: 1000, output_tokens: 800 }, requestId: 'r', webUrls: [] });
const withText = (st: Story, text: string): Story => ({ ...st, source: { ...st.source, title: text } });

describe('checkReel', () => {
  it('accepts a script whose every number is in the story', () => {
    const c = checkReel(base, goodScript());
    expect(c.ok ? 'ok' : c.why).toBe('ok');
  });

  it('refuses numbers the story never states, in text or on a prop', () => {
    const s = goodScript();
    s.lines[4]!.text = 'They cut the steps from 12 down to 4.';
    expect(checkReel(base, s)).toMatchObject({ ok: false, why: expect.stringContaining('numbers not in the story: 12') });
    const t = goodScript();
    t.lines[6]!.show = { beat: 'big', value: '37%' };
    expect(checkReel(base, t)).toMatchObject({ ok: false, why: expect.stringContaining('37') });
    const m = goodScript();
    m.lines[7]!.show = { beat: 'meter', to: 123456 };
    expect(checkReel(base, m)).toMatchObject({ ok: false, why: expect.stringContaining('123456') });
  });

  it('allows thousand / million multiples and comma-grouped numbers of a stated number', () => {
    const st = withText(base, 'A $1.5 million week and 1,200 merchants');
    const s = goodScript();
    s.lines[7]!.show = { beat: 'meter', to: 1500000, prefix: '$' };
    s.lines[8]!.text = 'Then 1,200 merchants joined, and the bill hit 1.5 million.';
    expect(checkReel(st, s).ok).toBe(true);
  });

  it('needs the end beat last, as a question, and enough visual beats', () => {
    const a = goodScript();
    a.lines[12]!.text = 'You decide.';
    expect(checkReel(base, a)).toMatchObject({ ok: false, why: expect.stringContaining('end beat') });
    const b = goodScript();
    b.lines.forEach((l, i) => { if (i < 12) l.show = { beat: 'hero' }; });
    expect(checkReel(base, b)).toMatchObject({ ok: false, why: expect.stringContaining('visual beats') });
    const c = goodScript();
    c.lines[3]!.show = { beat: 'end' };
    expect(checkReel(base, c)).toMatchObject({ ok: false, why: expect.stringContaining('before the last line') });
  });

  it('checks word counts and the schema', () => {
    const s = goodScript();
    s.lines = s.lines.map((l) => ({ ...l, text: l.text.split(' ').slice(0, 4).join(' ') + (l.show.beat === 'end' ? '?' : '.') }));
    expect(checkReel(base, s)).toMatchObject({ ok: false, why: expect.stringContaining('words') });
    const long = goodScript();
    long.lines[1]!.text = Array.from({ length: 26 }, () => 'word').join(' ') + '.';
    expect(checkReel(base, long)).toMatchObject({ ok: false, why: expect.stringContaining('too long') });
    expect(checkReel(base, { ...goodScript(), lines: [] })).toMatchObject({ ok: false, why: expect.stringContaining('shape') });
    expect(checkReel(base, { ...goodScript(), brand: { left: 'blue' } })).toMatchObject({ ok: false });
  });
});

describe('templates', () => {
  it('matches the world to the topic, else rotates', () => {
    const topic = (t: string): Story => ({ ...base, competencies: [], subjects: [], slides: [], short: undefined, source: { ...base.source, publisher: 'X', title: t } });
    expect(worldFor(topic('Stripe payments for agents'), 0)).toBe('neon');
    expect(worldFor(topic('A hospital EHR tool went free'), 0)).toBe('snow');
    expect(worldFor(topic('Cloudflare rents CPUs for inference'), 0)).toBe('moon');
    expect(worldFor(topic('Kalshi builds NBA team indexes'), 0)).toBe('stadium');
    expect(worldFor(topic('Notion moves from seats to credits'), 0)).toBe('paper');
    expect(worldFor(topic('Freight and shipping get slower'), 0)).toBe('harbor');
    const plain: Story = { ...base, competencies: [], subjects: [], source: { ...base.source, publisher: 'X', title: 'Hello' }, slides: [], short: undefined };
    expect(worldFor(plain, 3)).not.toBe(worldFor(plain, 4));
  });

  it('rotates cast and voice through every option', () => {
    const casts = new Set(Array.from({ length: CASTS.length }, (_, i) => chooseTemplate(base, i).cast));
    const voices = new Set(Array.from({ length: VOICES.length }, (_, i) => chooseTemplate(base, i).voice));
    expect(casts.size).toBe(CASTS.length);
    expect(voices.size).toBe(VOICES.length);
  });

  it('brand: a library colour beats the writer, the writer beats nothing', () => {
    const s = { sides: { left: 'Amazon', right: 'Walmart' }, brand: { left: '#111111', right: '#2222aa' } };
    expect(resolveBrand(s, [{ slug: 'walmart', name: 'Walmart', color: '#0071ce' }])).toEqual({ left: '#111111', right: '#0071ce' });
    expect(resolveBrand({ sides: s.sides })).toBeUndefined();
  });

  it('makeReel stores a schema-valid reel with the template', () => {
    const r = makeReel(base, goodScript(), 7);
    expect(ReelSchema.safeParse(r).success).toBe(true);
    expect(r).toMatchObject({ v: 1, cast: CASTS[7 % CASTS.length], voice: VOICES[7 % VOICES.length] });
  });

  it('the Python voice worker uses the same speeds as shared/reel.ts', () => {
    const py = readFileSync('tools/reel-voice.py', 'utf8');
    const m = py.match(/VOICE_SPEED = (\{[^}]+\})/);
    expect(JSON.parse(m![1]!)).toEqual(VOICE_SPEED);
  });
});

let db: Db;
beforeEach(async () => {
  db = await makeTestDb();
});
async function publish(id: string, at: Date, over: Partial<Story> = {}) {
  const [r] = await db.insert(stories).values({ json: { ...base, id, ...over }, status: 'published', publishedAt: at }).returning({ id: stories.id });
  return r!.id;
}
const tick = (llm: ReturnType<typeof fakeLlm>, at: Date) => reelTick({ db, getLlm: () => llm, now: at, log: () => {} });

describe('reelTick: every new story gets a reel (owner, 2026-12-20)', () => {
  it('waits for the run to settle, batches new published stories, then stores the reels that pass', async () => {
    const a = await publish('a', NOW);
    await publish('old', new Date('2026-12-01T00:00:00Z')); // before the principle: by hand only
    await publish('mine', NOW, { private: true });
    const llm = fakeLlm({ [reelCustomId(a)]: answer(goodScript()) });

    await tick(llm, later(60_000));
    expect(Object.keys(llm.batches)).toHaveLength(0); // still settling
    await tick(llm, later(REEL_SETTLE_MS + 1));
    const [batch] = Object.values(llm.batches);
    expect(batch!.map((r) => r.customId)).toEqual([reelCustomId(a)]);
    expect((await db.select().from(shortJobs))[0]).toMatchObject({ kind: 'reel', status: 'submitted' });

    await tick(llm, later(REEL_SETTLE_MS + 60_000));
    const [row] = await db.select({ json: stories.json }).from(stories).where(eq(stories.id, a));
    expect(ReelSchema.safeParse(row!.json.reel).success).toBe(true);
    expect(row!.json.reel!.audio).toBeUndefined();
    expect((await db.select().from(shortJobs))[0]).toMatchObject({ status: 'done', written: 1, failed: 0 });
    expect((await db.select().from(costLedger)).length).toBe(1);
  });

  it('a reel that keeps failing its checks is tried twice, then left alone', async () => {
    const a = await publish('a', NOW);
    const bad = { ...goodScript(), lines: goodScript().lines.slice(0, 11) }; // no end beat
    const llm = fakeLlm({ [reelCustomId(a)]: answer(bad) });
    for (let i = 0; i < REEL_MAX_ATTEMPTS * 2 + 2; i++) await tick(llm, later(REEL_SETTLE_MS + i * 60_000));
    expect(Object.keys(llm.batches)).toHaveLength(REEL_MAX_ATTEMPTS);
    const [row] = await db.select({ json: stories.json }).from(stories).where(eq(stories.id, a));
    expect(row!.json.reel).toBeUndefined();
  });

  it('skips the batch when the month would pass the budget', async () => {
    await publish('a', NOW);
    await db.insert(costLedger).values({ provider: 'anthropic', model: 'claude-sonnet-5-5', kind: 'story', usd: '149.9990', at: NOW });
    const llm = fakeLlm({});
    const logs: string[] = [];
    await reelTick({ db, getLlm: () => llm, now: later(REEL_SETTLE_MS + 1), log: (s) => logs.push(s) });
    expect(Object.keys(llm.batches)).toHaveLength(0);
    expect(logs.join('\n')).toContain('skipped');
  });

  it('short and reel jobs do not wait on each other', async () => {
    const a = await publish('a', NOW);
    const llm = fakeLlm({ [reelCustomId(a)]: answer(goodScript()), [shortCustomId(a)]: answer([]) });
    // a short-version batch is still waiting…
    await shortTick({ db, getLlm: () => ({ ...llm, batchStatus: async () => 'in_progress' }), now: later(SHORT_SETTLE_MS + 1), log: () => {} });
    expect((await db.select().from(shortJobs)).map((j) => j.kind)).toEqual(['short']);
    // …and the reel batch still goes out and lands
    await tick(llm, later(REEL_SETTLE_MS + 2));
    await tick(llm, later(REEL_SETTLE_MS + 60_000));
    const [row] = await db.select({ json: stories.json }).from(stories).where(eq(stories.id, a));
    expect(row!.json.reel).toBeDefined();
    const jobs = await db.select().from(shortJobs);
    expect(jobs.find((j) => j.kind === 'short')!.status).toBe('submitted');
  });
});
