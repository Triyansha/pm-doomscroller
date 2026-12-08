import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { seedSources } from '../../tools/seed-sources';
import { sources } from '../../server/db/schema';
import { makeTestDb } from '../helpers/db';

describe('seeded registry', () => {
  it('has no duplicate feed_url (the unique index on sources.feed_url relies on it)', async () => {
    const db = await makeTestDb();
    await seedSources(db, path.resolve(__dirname, '../..'), { warn: () => {} });
    const dups = await db
      .select({ feedUrl: sources.feedUrl, n: sql<number>`count(*)::int` })
      .from(sources)
      .where(sql`${sources.feedUrl} is not null`)
      .groupBy(sources.feedUrl)
      .having(sql`count(*) > 1`);
    expect(dups).toEqual([]);
  }, 60000);
});
