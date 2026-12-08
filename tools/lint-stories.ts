// Editorial lint for the hand-written prototype stories: a thin CLI over shared/lint.ts (the same
// lintStory the PDF writer and the cloud pipeline use). Run: npm run lint:stories
import { STORIES } from '../prototype/src/data/stories/index.eager';
import { parseStory } from '../shared/schema';
import { lintStory, type LintIssue } from '../shared/lint';

const known = new Set(STORIES.map((s) => s.id));
const fmt = (i: LintIssue) => `[${i.rule}]${i.slideId ? ` ${i.slideId}:` : ''} ${i.text}`;
let failed = 0;
for (const raw of STORIES) {
  const parsed = parseStory(raw);
  if (!parsed.ok) {
    failed++;
    console.log(`FAIL ${raw.id} (schema)\n   ${parsed.issues.join('\n   ')}`);
    continue;
  }
  const st = parsed.story;
  const r = lintStory(st, { knownStoryIds: known });
  if (!r.ok) failed++;
  const lines = [...r.errors.map(fmt), ...r.warnings.map((w) => `warning ${fmt(w)}`)];
  console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${st.id} (${st.slides.length} slides)${lines.length ? '\n   ' + lines.join('\n   ') : ''}`);
}
console.log(`\n${STORIES.length - failed}/${STORIES.length} stories ok`);
process.exit(failed ? 1 : 0);
