import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { fromDbSimhash, toDbSimhash } from '../../server/db/simhash-codec';
import { getDb } from '../../server/db/client';
import { items, pdfJobs, runs, sources, userEvents } from '../../server/db/schema';
import { makeTestDb } from '../helpers/db';
import type { Db } from '../../server/db/client';

let db: Db;
beforeEach(async () => {
  db = await makeTestDb();
});

async function seedSource() {
  const [s] = await db
    .insert(sources)
    .values({ slug: 's1', name: 'S1', kind: 'company', homepageUrl: 'https://a.test' })
    .returning();
  return s;
}

describe('db schema', () => {
  it('items.normalized_url is unique', async () => {
    const s = await seedSource();
    const row = { sourceId: s.id, kind: 'article' as const, url: 'https://a.test/x', normalizedUrl: 'a.test/x', title: 'T' };
    const first = await db.insert(items).values(row).onConflictDoNothing().returning();
    const second = await db.insert(items).values(row).onConflictDoNothing().returning();
    expect(first).toHaveLength(1);
    expect(second).toHaveLength(0);
  });

  it('runs.run_key is unique', async () => {
    await db.insert(runs).values({ runKey: '2026-12-07-08', trigger: 'cron', status: 'running' });
    const again = await db
      .insert(runs)
      .values({ runKey: '2026-12-07-08', trigger: 'cron', status: 'running' })
      .onConflictDoNothing()
      .returning();
    expect(again).toHaveLength(0);
    await expect(
      db.insert(runs).values({ runKey: '2026-12-07-08', trigger: 'manual', status: 'running' }),
    ).rejects.toThrow();
  });

  it('user_events id is idempotent', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const ev = { id, userId: 'owner', deviceId: 'd1', type: 'seen', ts: new Date() };
    await db.insert(userEvents).values(ev).onConflictDoNothing();
    await db.insert(userEvents).values(ev).onConflictDoNothing();
    expect(await db.select().from(userEvents).where(eq(userEvents.id, id))).toHaveLength(1);
  });

  it('pdf_jobs.file_hash is unique only while active', async () => {
    const [a] = await db.insert(pdfJobs).values({ fileHash: 'h' }).returning();
    await expect(db.insert(pdfJobs).values({ fileHash: 'h' })).rejects.toThrow();
    await db.update(pdfJobs).set({ status: 'failed' }).where(eq(pdfJobs.id, a.id));
    await expect(db.insert(pdfJobs).values({ fileHash: 'h' })).resolves.toBeDefined();
  });

  it('getDb throws a clear error without DATABASE_URL', () => {
    const prev = process.env.DATABASE_URL;
    try {
      delete process.env.DATABASE_URL;
      expect(() => getDb()).toThrow(/DATABASE_URL/);
    } finally {
      if (prev === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prev;
    }
  });

  it('getDb returns the same cached instance', () => {
    const prev = process.env.DATABASE_URL;
    try {
      process.env.DATABASE_URL = 'postgres://u:p@localhost.invalid/db'; // Pool connects lazily
      expect(getDb()).toBe(getDb());
    } finally {
      if (prev === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prev;
    }
  });

  it('stores simhash band value 65535', async () => {
    const s = await seedSource();
    const [r] = await db
      .insert(items)
      .values({
        sourceId: s.id, kind: 'article', url: 'u', normalizedUrl: 'u', title: 'T',
        simhashB0: 65535, simhashB1: 65535, simhashB2: 0, simhashB3: 40000,
      })
      .returning();
    expect([r.simhashB0, r.simhashB1, r.simhashB3]).toEqual([65535, 65535, 40000]);
  });

  it('round-trips a simhash with the top bit set', async () => {
    const s = await seedSource();
    const h = 0xfedcba9876543210n;
    const [r] = await db
      .insert(items)
      .values({ sourceId: s.id, kind: 'article', url: 'u', normalizedUrl: 'u', title: 'T', simhash: toDbSimhash(h) })
      .returning();
    expect(fromDbSimhash(r.simhash!)).toBe(h);
  });

  it('db.transaction commits and rolls back on throw', async () => {
    await db.transaction(async (tx) => {
      await tx.insert(runs).values({ runKey: 'ok', trigger: 'manual', status: 'running' });
    });
    await expect(
      db.transaction(async (tx) => {
        await tx.insert(runs).values({ runKey: 'bad', trigger: 'manual', status: 'running' });
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    const keys = (await db.select().from(runs)).map((r) => r.runKey);
    expect(keys).toEqual(['ok']);
  });
});
