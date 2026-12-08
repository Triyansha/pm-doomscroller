// Editorial lint for stories (prototype version of the pipeline gate). Run: tools/node_modules/.bin/tsx tools/lint-stories.ts
import { STORIES } from '../prototype/src/data/stories/index.eager';
const BANNED = [/the article describes/i, /the author explores/i, /\bPM tension\b/i, /AI-assisted concept/i, /a question for product strategy/i, /\bdelve/i, /\blandscape\b/i, /game[- ]changer/i, /fast-paced/i, /it'?s important to note/i, /\bin this article\b/i, /\bthe post\b/i, / · /, /\bAced\b/i, /\bExponent\b/];
const words = (s = '') => s.trim().split(/\s+/).filter(Boolean).length;
let fails = 0;
for (const st of STORIES) {
  const ids = new Set(st.slides.map((s) => s.id));
  const out: string[] = [];
  const text = JSON.stringify(st);
  BANNED.forEach((b) => b.test(text) && out.push(`banned: ${b}`));
  st.slides.forEach((s, i) => {
    if (words(s.h) > (i === 0 ? 9 : 11)) out.push(`#${i} heading ${words(s.h)} words`);
    if (s.p && words(s.p) > (i === 0 ? 45 : 60)) out.push(`#${i} paragraph ${words(s.p)} words`);
    if (s.kind === 'mindmap') s.branches.forEach((b) => !ids.has(b.target) && out.push(`#${i} mindmap target missing: ${b.target}`));
    if (i > 0 && s.kind === 'text' && !s.basis) out.push(`#${i} text slide without basis`);
    if (s.kind === 'text' && (!s.hook || !s.icon)) out.push(`#${i} text slide missing hook/icon`);
    if (s.kind === 'text' && s.hook && words(s.hook) > 9) out.push(`#${i} hook ${words(s.hook)} words`);
    if (s.kind === 'mindmap') {
      if (words(s.center) > 10) out.push(`#${i} mindmap center ${words(s.center)} words`);
      s.branches.forEach((b) => (!b.gist ? out.push(`#${i} branch "${b.label}" missing gist`) : words(b.gist) > 18 && out.push(`#${i} gist ${words(b.gist)} words`)));
    }
    // attribution must live in the words now that badges are gone
    if (s.kind === 'text' && s.basis === 'interpretation' && s.p && !/^(my read|here's the catch|i think|my take|i'd|i would)/i.test(s.p.trim())) out.push(`#${i} interpretation slide doesn't say so in its first words`);
    if (s.kind === 'text' && s.basis === 'test' && s.p && !/^(try this|to find out|test it|run )/i.test(s.p.trim())) out.push(`#${i} test slide doesn't start with "Try this"`);
  });
  if (ids.size !== st.slides.length) out.push('duplicate slide ids');
  if (!st.slides.some((s) => s.kind === 'mindmap')) out.push('no mindmap');
  if (st.slides[st.slides.length - 1].kind !== 'opinion') out.push('last slide is not an opinion');
  (st.related || []).forEach((r) => !STORIES.some((x) => x.id === r) && out.push(`related missing: ${r}`));
  fails += out.length;
  console.log(`${out.length ? 'FAIL' : 'ok  '} ${st.id} (${st.slides.length} slides)${out.length ? '\n   ' + out.join('\n   ') : ''}`);
}
process.exit(fails ? 1 : 0);
