import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import validStory from '../fixtures/stories/valid.json';
import { makeTestDb } from '../helpers/db';
import { fakeLlm } from '../helpers/fake-llm';
import type { Db } from '../../server/db/client';
import { costLedger, shortJobs, stories } from '../../server/db/schema';
import { SHORT_MAX_ATTEMPTS, SHORT_SETTLE_MS, shortCustomId, shortTick } from '../../server/short';
import type { Story } from '../../shared/schema';

const base = validStory as unknown as Story;
const NOW = new Date('2027-07-01T15:00:00Z');
const later = (ms: number) => new Date(NOW.getTime() + ms);
// a short version built from the fixture (8 slides) with "s-" ids
const shortOf = (st: Story) => {
  const pick = st.slides;
  const map = new Map(pick.map((s) => [s.id, `s-${s.id}`]));
  const json = JSON.stringify(pick).replace(/"(id|target)":"([^"]+)"/g, (m, k: string, v: string) => (map.has(v) ? `"${k}":"${map.get(v)}"` : m));
  return JSON.parse(json) as Story['slides'];
};
const answer = (slides: unknown) => ({ toolInput: { slides }, stopReason: 'tool_use', usage: { input_tokens: 1000, output_tokens: 1000 }, requestId: 'r', webUrls: [] });

let db: Db;
beforeEach(async () => {
  db = await makeTestDb();
});

async function publish(id: string, at: Date, over: Partial<Story> = {}) {
  const [r] = await db.insert(stories).values({ json: { ...base, id, ...over }, status: 'published', publishedAt: at }).returning({ id: stories.id });
  return r!.id;
}

describe('shortTick: every new story gets a short version (owner, 2026-12-17)', () => {
  it('waits for the run to settle, batches new published stories, then stores the short versions that pass lint', async () => {
    const a = await publish('a', NOW);
    await publish('old', new Date('2026-12-01T00:00:00Z')); // before the principle: by hand only
    await publish('mine', NOW, { private: true }); // private stories are left alone
    const llm = fakeLlm({ [shortCustomId(a)]: answer(shortOf(base)) });

    await shortTick({ db, getLlm: () => llm, now: later(60_000), log: () => {} });
    expect(Object.keys(llm.batches)).toHaveLength(0); // still settling

    await shortTick({ db, getLlm: () => llm, now: later(SHORT_SETTLE_MS + 1), log: () => {} });
    const [batch] = Object.values(llm.batches);
    expect(batch!.map((r) => r.customId)).toEqual([shortCustomId(a)]);
    expect(await db.select().from(shortJobs)).toHaveLength(1);

    await shortTick({ db, getLlm: () => llm, now: later(SHORT_SETTLE_MS + 60_000), log: () => {} });
    const [row] = await db.select({ json: stories.json }).from(stories).where(eq(stories.id, a));
    expect(row!.json.short?.length).toBe(8);
    expect(row!.json.short![0]!.id).toMatch(/^s-/);
    expect((await db.select().from(shortJobs))[0]).toMatchObject({ status: 'done', written: 1, failed: 0 });
    expect((await db.select().from(costLedger)).length).toBe(1);
    expect(Object.keys(llm.batches)).toHaveLength(1); // nothing left to send
  });

  it('a story whose short version keeps failing lint is tried twice, then left as the deep dive only', async () => {
    const a = await publish('a', NOW);
    const llm = fakeLlm({ [shortCustomId(a)]: answer(base.slides) }); // ids without "s-": not a short version
    for (let i = 0; i < SHORT_MAX_ATTEMPTS * 2 + 2; i++) await shortTick({ db, getLlm: () => llm, now: later(SHORT_SETTLE_MS + i * 60_000), log: () => {} });
    expect(Object.keys(llm.batches)).toHaveLength(SHORT_MAX_ATTEMPTS);
    const [row] = await db.select({ json: stories.json }).from(stories).where(eq(stories.id, a));
    expect(row!.json.short).toBeUndefined();
  });
});
