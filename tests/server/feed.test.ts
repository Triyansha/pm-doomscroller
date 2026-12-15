import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import { makeFeed } from '../../server/routes/feed';
import { makeStory } from '../../server/routes/story';
import { seed, storyRowId } from '../../server/db/seed';
import { items, runs, sources, stories } from '../../server/db/schema';
import { eq } from 'drizzle-orm';
import { fakeLlm } from '../helpers/fake-llm';
import { STORIES } from '../../prototype/src/data/stories/index.eager';
import { makeTestDb } from '../helpers/db';
import type { Db } from '../../server/db/client';
import type { Story } from '../../shared/schema';

const KEY = 'test-owner-key-0123456789';
const cookie = `pmds_owner=${createHmac('sha256', KEY).update('pmds-owner-v1').digest('hex')}`;
const owned = (url: string) => new Request(url, { headers: { cookie } });

let db: Db;
beforeEach(async () => {
  vi.stubEnv('OWNER_KEY', KEY);
  db = await makeTestDb();
});
afterEach(() => vi.unstubAllEnvs());

const feed = (req: Request) => makeFeed({ getDb: () => db })(req);
const body = async (res: Response) => (await res.json()) as { stories: Story[]; nextRun: string; stale?: string };

describe('GET /api/feed', () => {
  it('feed rejects a request without the owner cookie with 401', async () => {
    const res = await feed(new Request('https://app.test/api/feed'));
    expect(res.status).toBe(401);
  });

  it('feed rejects a forged cookie with 401', async () => {
    const forged = createHmac('sha256', 'guess').update('pmds-owner-v1').digest('hex');
    const res = await feed(new Request('https://app.test/api/feed', { headers: { cookie: `pmds_owner=${forged}` } }));
    expect(res.status).toBe(401);
  });

  it('feed returns seeded stories newest first', async () => {
    await seed(db);
    const res = await feed(owned('https://app.test/api/feed'));
    expect(res.status).toBe(200);
    const b = await body(res);
    expect(b.stories).toHaveLength(STORIES.length);
    const dates = b.stories.map((s) => s.source.date);
    expect(dates).toEqual([...dates].sort().reverse());
    expect(new Set(b.stories.map((s) => s.id))).toEqual(new Set(STORIES.map((s) => s.id)));
    expect(Number.isNaN(Date.parse(b.nextRun))).toBe(false);
    expect(Date.parse(b.nextRun)).toBeGreaterThan(Date.now());
  });

  it('feed never returns lint_failed or pending_audit stories', async () => {
    await seed(db);
    const base = STORIES[0];
    for (const status of ['lint_failed', 'pending_audit', 'draft', 'audit_failed', 'retired']) {
      await db.insert(stories).values({
        json: { ...base, id: `hidden-${status}` },
        status,
        publishedAt: new Date('2030-01-01T00:00:00Z'),
      });
    }
    const b = await body(await feed(owned('https://app.test/api/feed')));
    expect(b.stories.map((s) => s.id).filter((id) => id.startsWith('hidden-'))).toEqual([]);
    expect(b.stories).toHaveLength(STORIES.length);
  });

  it('feed returns the owner\'s private published stories', async () => {
    await db.insert(stories).values({
      json: { ...STORIES[0], id: 'pdf-mine', private: true },
      status: 'published',
      publishedAt: new Date('2030-01-01T00:00:00Z'),
    });
    const b = await body(await feed(owned('https://app.test/api/feed')));
    expect(b.stories.map((s) => s.id)).toEqual(['pdf-mine']);
  });

  it('feed?since= returns only stories published after since', async () => {
    await seed(db);
    const sorted = [...STORIES].sort((a, b) => b.source.date.localeCompare(a.source.date));
    const since = new Date(sorted[2].source.date).toISOString();
    const b = await body(await feed(owned(`https://app.test/api/feed?since=${encodeURIComponent(since)}`)));
    expect(b.stories.length).toBeGreaterThan(0);
    for (const s of b.stories) expect(Date.parse(s.source.date)).toBeGreaterThan(Date.parse(since));
  });

  it('feed rejects a bad since with 400', async () => {
    const res = await feed(owned('https://app.test/api/feed?since=yesterday'));
    expect(res.status).toBe(400);
  });
});

describe('GET /api/feed index and ids (device cache)', () => {
  type Body = { stories: Story[]; lanes: Record<string, string>; index?: { id: string; lane: string; v: string }[] };
  const get = async (q: string) => (await feed(owned(`https://app.test/api/feed${q}`)).then((r) => r.json())) as Body;

  it('the full feed carries an index in the same order as the stories', async () => {
    await seed(db);
    const b = await get('');
    expect(b.index!.map((e) => e.id)).toEqual(b.stories.map((s) => s.id));
    for (const e of b.index!) expect(e.v).toMatch(/^[0-9a-f]{12}$/);
  });

  it('?index=1 sends no story bodies, only ids, lanes and versions', async () => {
    await seed(db);
    const full = await get('');
    const idx = await get('?index=1');
    expect(idx.stories).toEqual([]);
    expect(idx.index).toEqual(full.index);
    expect(JSON.stringify(idx).length).toBeLessThan(JSON.stringify(full).length / 5);
  });

  it('a story whose JSON changes gets a new version', async () => {
    await seed(db);
    const before = (await get('?index=1')).index!.find((e) => e.id === STORIES[0].id)!;
    await db.update(stories).set({ json: { ...STORIES[0], simulated: 'edited' } }).where(eq(stories.id, storyRowId(STORIES[0].id)));
    const after = (await get('?index=1')).index!.find((e) => e.id === STORIES[0].id)!;
    expect(after.v).not.toBe(before.v);
  });

  it('?ids= returns only the named published stories', async () => {
    await seed(db);
    const ids = [STORIES[0].id, STORIES[1].id, 'nope'];
    const b = await get(`?ids=${ids.map(encodeURIComponent).join(',')}`);
    expect(new Set(b.stories.map((s) => s.id))).toEqual(new Set(ids.slice(0, 2)));
    expect(b.index).toBeUndefined();
  });

  it('?ids= refuses an empty or oversized list', async () => {
    expect((await feed(owned('https://app.test/api/feed?ids='))).status).toBe(400);
    const many = Array.from({ length: 101 }, (_, i) => `s${i}`).join(',');
    expect((await feed(owned(`https://app.test/api/feed?ids=${many}`))).status).toBe(400);
  });

  it("a story from the research-papers source is in the 'research' lane", async () => {
    const [src] = await db.insert(sources).values({ slug: 'research-papers', name: 'Research papers', kind: 'publication', category: 'research-papers', origin: 'user', active: false }).returning();
    const [it1] = await db.insert(items).values({ sourceId: src!.id, kind: 'article', url: 'https://arxiv.org/abs/1', normalizedUrl: 'arxiv.org/abs/1', title: 'Paper' }).returning();
    await db.insert(stories).values({ itemId: it1!.id, json: { ...STORIES[0], id: 'paper-1' }, status: 'published', publishedAt: new Date('2030-01-01T00:00:00Z') });
    const b = await get('');
    expect(b.lanes['paper-1']).toBe('research');
    expect(b.index!.find((e) => e.id === 'paper-1')!.lane).toBe('research');
  });
});

describe('seed', () => {
  it('seed is idempotent and marks stories published by hand@2026-12-06', async () => {
    await seed(db);
    await seed(db);
    const rows = await db.select().from(stories);
    expect(rows).toHaveLength(STORIES.length);
    for (const r of rows) {
      expect(r.status).toBe('published');
      expect(r.generatorVersion).toBe('hand@2026-12-06');
      expect(r.id).toBe(storyRowId(r.json.id));
    }
  });
});

describe('GET /api/story/:id', () => {
  const story = (req: Request) => makeStory({ getDb: () => db })(req);

  it('returns a published story by its story id', async () => {
    await seed(db);
    const res = await story(owned(`https://app.test/api/story/${STORIES[1].id}`));
    expect(res.status).toBe(200);
    expect(((await res.json()) as Story).id).toBe(STORIES[1].id);
  });

  it('requires the owner cookie', async () => {
    await seed(db);
    expect((await story(new Request(`https://app.test/api/story/${STORIES[1].id}`))).status).toBe(401);
  });

  it('404s for an unknown or unpublished story', async () => {
    await db.insert(stories).values({ json: { ...STORIES[0], id: 'held' }, status: 'pending_audit' });
    expect((await story(owned('https://app.test/api/story/held'))).status).toBe(404);
    expect((await story(owned('https://app.test/api/story/nope'))).status).toBe(404);
  });
});

describe('GET /api/feed collects ended batches', () => {
  const background = () => {
    const tasks: Promise<unknown>[] = [];
    return { tasks, waitUntil: (p: Promise<unknown>) => void tasks.push(p) };
  };

  it('opening the app collects a submitted run whose batch ended, in waitUntil', async () => {
    const [r] = await db.insert(runs).values({ runKey: 'k', trigger: 'cron', status: 'submitted', batchId: 'b1' }).returning({ id: runs.id });
    const llm = { ...fakeLlm({}), batchStatus: async () => 'ended' as const };
    const bg = background();
    const res = await makeFeed({ getDb: () => db, getLlm: () => llm, waitUntil: bg.waitUntil })(owned('https://app.test/api/feed'));
    expect(res.status).toBe(200);
    expect(bg.tasks).toHaveLength(1);
    await Promise.all(bg.tasks);
    expect((await db.select().from(runs).where(eq(runs.id, r!.id)))[0]!.status).toBe('done');
  });

  it('responds without waiting for a slow collect', async () => {
    await db.insert(runs).values({ runKey: 'k', trigger: 'cron', status: 'submitted', batchId: 'b1' });
    let release!: () => void;
    const gate = new Promise<'ended'>((r) => (release = () => r('ended')));
    const llm = { ...fakeLlm({}), batchStatus: () => gate };
    const bg = background();
    const res = await makeFeed({ getDb: () => db, getLlm: () => llm, waitUntil: bg.waitUntil })(owned('https://app.test/api/feed'));
    expect(res.status).toBe(200);
    release();
    await Promise.all(bg.tasks);
  });
});
