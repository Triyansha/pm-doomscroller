import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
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
    delete process.env.DATABASE_URL;
    expect(() => getDb()).toThrow(/DATABASE_URL/);
    if (prev) process.env.DATABASE_URL = prev;
  });
});
