import { describe, expect, it } from 'vitest';
import { askJobs } from '../../server/db/schema';
import { makeTestDb } from '../helpers/db';

describe('ask_jobs', () => {
  it('ask_jobs insert and read back', async () => {
    const db = await makeTestDb();
    const [row] = await db.insert(askJobs).values({ question: 'q' }).returning();
    expect(row.status).toBe('finding');
    expect(row.usd).toBe(0);
    expect(row.attempts).toBe(0);
    expect(row.article).toBeNull();
  });
});
