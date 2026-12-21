import { describe, expect, it } from 'vitest';
import validStory from '../fixtures/stories/valid.json';
import { makeTestDb } from '../helpers/db';
import { fakeLlm } from '../helpers/fake-llm';
import { stories } from '../../server/db/schema';
import { reelCustomId } from '../../server/reel';
import { writeReels } from '../../tools/write-reels';
import type { Story } from '../../shared/schema';
import { goodScript } from './reel-fixture';

const base = validStory as unknown as Story;
const answer = (input: unknown) => ({ toolInput: input, stopReason: 'tool_use', usage: { input_tokens: 1000, output_tokens: 800 }, requestId: 'r', webUrls: [] });

describe('tools/write-reels.ts', () => {
  it('dry run sends nothing; a real run writes the reels that pass and skips the ones already written', async () => {
    const db = await makeTestDb();
    const ids: string[] = [];
    for (const id of ['a', 'b']) {
      const [r] = await db.insert(stories).values({ json: { ...base, id }, status: 'published', publishedAt: new Date('2026-12-18T00:00:00Z') }).returning({ id: stories.id });
      ids.push(r!.id);
    }
    const dry = await writeReels({ db, log: () => {} }, { dryRun: true, latest: 10, maxUsd: 5 });
    expect(dry).toMatchObject({ considered: 2, already: 0, sent: 0 });
    const llm = fakeLlm({ [reelCustomId(ids[0]!)]: answer(goodScript()), [reelCustomId(ids[1]!)]: answer({ nope: 1 }) });
    const res = await writeReels({ db, llm, log: () => {}, sleep: async () => {} }, { dryRun: false, latest: 10, maxUsd: 5 });
    expect(res).toMatchObject({ sent: 2, written: 1, failed: 1 });
    const again = await writeReels({ db, log: () => {} }, { dryRun: true, latest: 10, maxUsd: 5 });
    expect(again).toMatchObject({ already: 1 });
  });
});
