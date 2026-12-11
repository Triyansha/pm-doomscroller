// Lists in-app feedback notes for the end-of-day review (docs/backlog.md).
// Run: npx tsx --env-file=.env.local tools/feedback.ts [--since 2026-12-09] [--all]
//      npx tsx --env-file=.env.local tools/feedback.ts --mark <id,id,...> <triaged|shipped|declined>
// Prints note text and context only; no secrets.
import { desc, eq, gte, inArray } from 'drizzle-orm';
import { getDb } from '../server/db/client.js';
import { feedback, testers } from '../server/db/schema.js';

const args = process.argv.slice(2);
const db = getDb();
const mark = args.indexOf('--mark');
if (mark >= 0) {
  const ids = (args[mark + 1] ?? '').split(',').filter(Boolean);
  const status = args[mark + 2];
  if (!ids.length || !['triaged', 'shipped', 'declined', 'new'].includes(status ?? '')) throw new Error('usage: --mark <id,id> <triaged|shipped|declined|new>');
  await db.update(feedback).set({ status: status! }).where(inArray(feedback.id, ids));
  console.log(`marked ${ids.length} as ${status}`);
} else {
  const si = args.indexOf('--since');
  const since = si >= 0 ? new Date(args[si + 1]!) : null;
  const all = args.includes('--all');
  const rows = await db
    .select()
    .from(feedback)
    .where(since ? gte(feedback.createdAt, since) : all ? undefined : eq(feedback.status, 'new'))
    .orderBy(desc(feedback.createdAt));
  // who sent it: the owner, or a beta tester by name (user_id 'tester:<uuid>')
  const names = new Map((await db.select({ id: testers.id, name: testers.name }).from(testers)).map((t) => [`tester:${t.id}`, t.name]));
  const who = (u: string | null) => (!u || u === 'owner' ? 'you' : `tester ${names.get(u) ?? u}`);
  for (const r of rows) {
    const c = (r.context ?? {}) as Record<string, unknown>;
    const where = [c.screen, c.storyId && `story ${c.storyId}`, c.slideIndex !== undefined && `slide ${Number(c.slideIndex) + 1}`].filter(Boolean).join(' · ');
    console.log(`${r.id}  ${r.createdAt.toISOString()}  [${r.status}]  ${who(r.userId)}  ${where}\n    ${r.text.replace(/\n/g, '\n    ')}`);
  }
  console.log(`${rows.length} note(s)`);
}
process.exit(0);
