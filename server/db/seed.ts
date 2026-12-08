// Seeds the 8 hand-written stories bundled with the prototype as published rows.
// Idempotent: each row's uuid is derived from the Story.id, so re-runs upsert in place.
// CLI: `tsx server/db/seed.ts` (uses DATABASE_URL).
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { STORIES } from '../../prototype/src/data/stories/index.eager.js';
import { parseStory } from '../../shared/schema.js';
import { getDb, type Db } from './client.js';
import { stories } from './schema.js';

export const HAND_GENERATOR = 'hand@2026-12-06';
const NAMESPACE = 'pmds-story-v1:';

/** Deterministic UUID (v5-style, SHA-1) for a Story.id. */
export function storyRowId(storyId: string): string {
  const h = createHash('sha1').update(NAMESPACE + storyId).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString('hex');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

export async function seed(db: Db): Promise<number> {
  const rows = STORIES.map((s) => {
    const p = parseStory(s);
    if (!p.ok) throw new Error(`bundled story ${s.id} fails the schema: ${p.issues.join('; ')}`);
    const story = p.story;
    const values = {
      json: story,
      theme: story.theme,
      competencies: story.competencies,
      subjects: story.subjects,
      mentions: story.mentions ?? [],
      status: 'published',
      generatorVersion: HAND_GENERATOR,
      publishedAt: new Date(story.source.date),
    };
    return { id: storyRowId(story.id), ...values };
  });
  for (const { id, ...values } of rows) {
    await db.insert(stories).values({ id, ...values }).onConflictDoUpdate({ target: stories.id, set: values });
  }
  return rows.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const n = await seed(getDb());
  console.log(`seeded ${n} stories`);
  process.exit(0);
}
