// Stale stories (owner 2026-12-15): list published stories whose source predates a cutoff, retire them
// reversibly, and restore them.
import { beforeEach, describe, expect, it } from 'vitest';
import { stories } from '../../server/db/schema';
import type { Db } from '../../server/db/client';
import { makeTestDb } from '../helpers/db';
import { isBefore, listStale } from '../../tools/list-stale-stories';
import { restore, retireStale } from '../../tools/retire-stale-stories';

let db: Db;
const story = (id: string, date: string) => ({ id, source: { date, publisher: 'P', title: `T ${id}` }, slides: [{ h: `H ${id}` }], subjects: [] });
const statusOf = async () => Object.fromEntries((await db.select({ j: stories.json, s: stories.status }).from(stories)).map((r) => [(r.j as { id: string }).id, r.s]));

beforeEach(async () => {
  db = await makeTestDb();
  const at = new Date('2026-06-01T00:00:00Z');
  await db.insert(stories).values([
    { json: story('old-a', '2025-05-14') as never, status: 'published', publishedAt: at },
    { json: story('old-b', '2025-12-31') as never, status: 'published', publishedAt: at },
    { json: story('new', '2026-01-01') as never, status: 'published', publishedAt: at },
    { json: story('undated', '') as never, status: 'published', publishedAt: at },
    { json: story('old-draft', '2025-01-01') as never, status: 'draft' },
  ]);
});

describe('stale stories', () => {
  it('isBefore compares the day; empty or odd dates are not stale', () => {
    expect(isBefore('2025-12-31', '2026-01-01')).toBe(true);
    expect(isBefore('2026-01-01T09:00:00Z', '2026-01-01')).toBe(false);
    expect(isBefore('', '2026-01-01')).toBe(false);
    expect(isBefore('2025', '2026-01-01')).toBe(false);
  });
  it('lists only published stories dated before the cutoff, oldest first, and the undated ones apart', async () => {
    const r = await listStale(db, '2026-01-01');
    expect(r.stale.map((s) => s.id)).toEqual(['old-a', 'old-b']);
    expect(r.stale[0]!.title).toBe('H old-a');
    expect(r.undated.map((s) => s.id)).toEqual(['undated']);
    expect(r.total).toBe(4);
  });
  it('a dry run writes nothing; --yes retires; restore publishes them again', async () => {
    const log: string[] = [];
    await retireStale(db, { cutoff: '2026-01-01', write: false }, (s) => log.push(s));
    expect((await statusOf())['old-a']).toBe('published');
    await retireStale(db, { cutoff: '2026-01-01', ids: ['old-a', 'new'], write: true }, (s) => log.push(s));
    expect(await statusOf()).toMatchObject({ 'old-a': 'retired', 'old-b': 'published', new: 'published', 'old-draft': 'draft' });
    expect(log.some((l) => l.startsWith('skip new'))).toBe(true);
    expect(await restore(db, ['old-a', 'old-draft'], true, () => {})).toBe(1);
    expect(await statusOf()).toMatchObject({ 'old-a': 'published', 'old-draft': 'draft' });
  });
});
