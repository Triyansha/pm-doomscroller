// tools/requiz.ts (owner, 2026-12-12): scenario quizzes, a final round before the opinion, and
// heading/hook fixes, applied by slide id; a story that would gain a lint error is kept as it was.
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { applyRequiz, buildRequizRequest, finalRoundSize, newErrors, rulesFromBrief } from '../../tools/requiz';
import { lintStory } from '../../shared/lint';
import { STORIES } from '../../prototype/src/data/stories/index.eager';
import type { Story } from '../../shared/schema';

const root = fileURLToPath(new URL('../../', import.meta.url));
const base = STORIES.find((s) => s.slides.some((x) => x.kind === 'callit') && s.slides.length <= 57)! as Story;
const opt = (text: string, correct: boolean) => ({ text, correct, why: `Because ${text.toLowerCase()} is what the numbers would show first.` });
const q = (h: string) => ({ h, prompt: "You're the PM and sign-ups fell 8% after launch. What do you check first?", options: [opt('Activation by cohort', true), opt('Total page views', false), opt('Press mentions', false)] });

describe('requiz', () => {
  it('carries the brief rules on quizzes and on the two key lines', () => {
    const rules = rulesFromBrief(root);
    expect(rules).toContain('Quizzes test PM judgement');
    expect(rules).toContain('The heading and the hook are the two most important lines');
    const req = buildRequizRequest(base, rules);
    expect(req.user).toContain(`rewrite EVERY callit above`);
    expect(req.tool!.name).toBe('emit_quiz_upgrade');
  });

  it('replaces callits by id, inserts the final round before the opinion, and fixes lines', () => {
    const callit = base.slides.find((s) => s.kind === 'callit')!;
    const text = base.slides.find((s, i) => i > 0 && s.kind === 'text')!;
    const out = applyRequiz(base, {
      quizzes: [{ slideId: callit.id, ...q('Your call') }, { slideId: 'nope', ...q('ignored') }],
      finalRound: [{ id: 'final-1', ...q("Final round: you're the PM") }, { id: callit.id, ...q('Second angle') }, { id: 'final-3', ...q('Third angle') }],
      lines: [{ slideId: text.id, hook: 'Ship the boring fix first' }],
    });
    expect(out.slides).toHaveLength(base.slides.length + finalRoundSize(base));
    expect(out.slides.at(-1)!.kind).toBe('opinion');
    expect(out.slides.slice(-4, -1).map((s) => s.kind)).toEqual(['callit', 'callit', 'callit']);
    expect(new Set(out.slides.map((s) => s.id)).size).toBe(out.slides.length); // a clashing id is renamed
    expect(out.slides.find((s) => s.id === callit.id)).toMatchObject({ h: 'Your call' });
    expect(out.slides.find((s) => s.id === text.id)).toMatchObject({ hook: 'Ship the boring fix first', h: text.h });
    expect(newErrors(base, out)).toEqual([]);
    expect(lintStory(out).errors.filter((e) => e.rule === 'callit')).toEqual([]);
  });

  it('rejects an edit that breaks a rule the original kept', () => {
    const callit = base.slides.find((s) => s.kind === 'callit')!;
    const bad = applyRequiz(base, { quizzes: [{ slideId: callit.id, h: 'Two right answers', prompt: 'Pick', options: [opt('A', true), opt('B', true), opt('C', false)] }], finalRound: [], lines: [] });
    expect(newErrors(base, bad).map((e) => e.rule)).toContain('callit');
  });

  it('never grows a story past the slide cap', () => {
    const long = { ...base, slides: [...base.slides.slice(0, -1), ...Array.from({ length: 60 - base.slides.length }, (_, i) => ({ ...base.slides[3]!, id: `pad-${i}` })), base.slides.at(-1)!] } as Story;
    expect(long.slides).toHaveLength(60);
    expect(finalRoundSize(long)).toBe(0);
    expect(applyRequiz(long, { quizzes: [], finalRound: [{ id: 'f', ...q('x') }], lines: [] }).slides).toHaveLength(60);
  });
});

describe('applyRequizSafe', () => {
  it('gives back only the slide that broke a rule and keeps the other edits', async () => {
    const { applyRequizSafe } = await import('../../tools/requiz');
    const callit = base.slides.find((s) => s.kind === 'callit')!;
    const text = base.slides.find((s, i) => i > 0 && s.kind === 'text')!;
    const { story, reverted } = applyRequizSafe(base, {
      quizzes: [{ slideId: callit.id, ...q('Your call') }],
      finalRound: [{ id: 'final-1', h: 'Final round', prompt: 'Pick', options: [opt('A', true), opt('B', true), opt('C', false)] }],
      lines: [{ slideId: text.id, h: 'This heading is far too long to fit the ten word limit here' }],
    });
    expect(reverted).toBe(2);
    expect(story.slides.find((s) => s.id === callit.id)).toMatchObject({ h: 'Your call' });
    expect(story.slides.find((s) => s.id === text.id)!.h).toBe(text.h);
    expect(story.slides.some((s) => s.id === 'final-1')).toBe(false);
    expect(newErrors(base, story)).toEqual([]);
  });
});

describe('requiz never stacks a second final round', () => {
  it('adds no final round to a story that already ends in callits', () => {
    const once = applyRequiz(base, { quizzes: [], finalRound: [{ id: 'final-1', ...q('Final round') }], lines: [] });
    expect(finalRoundSize(once)).toBe(0);
    expect(applyRequiz(once, { quizzes: [], finalRound: [{ id: 'f2', ...q('again') }], lines: [] }).slides).toHaveLength(once.slides.length);
  });
});
