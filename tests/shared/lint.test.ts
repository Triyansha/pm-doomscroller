import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { lintStory, type LintContext, type LintReport } from '../../shared/lint';
import { parseStory, type Story, type Slide } from '../../shared/schema';
import { STORIES } from '../../prototype/src/data/stories/index.eager';

const FIX = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures/stories');
const load = (f: string) => JSON.parse(fs.readFileSync(path.join(FIX, f), 'utf8'));

/** A fresh deep copy of the valid fixture, checked against the schema so mutations start clean. */
function valid(): Story {
  const r = parseStory(load('valid.json'));
  if (!r.ok) throw new Error(`valid fixture fails the schema: ${r.issues.join('; ')}`);
  return structuredClone(r.story);
}

/** Apply `patch` to the slide with `id` (null deletes a key). */
function withSlide(st: Story, id: string, patch: Record<string, unknown>): Story {
  st.slides = st.slides.map((s) => {
    if (s.id !== id) return s;
    const next: Record<string, unknown> = { ...s, ...patch };
    for (const [k, v] of Object.entries(patch)) if (v === null) delete next[k];
    return next as Slide;
  });
  return st;
}

const rules = (issues: LintReport['errors']) => issues.map((i) => i.rule);
const errs = (st: Story, ctx?: LintContext) => rules(lintStory(st, ctx).errors);
const warns = (st: Story, ctx?: LintContext) => rules(lintStory(st, ctx).warnings);

/** Pad (or trim) the fixture to n slides, keeping the opinion last and every map target present. */
function ofLength(n: number): Story {
  const st = valid();
  const close = st.slides.pop()!;
  const filler = st.slides[2];
  while (st.slides.length < n - 1) st.slides.push({ ...filler, id: `extra-${st.slides.length}` } as Slide);
  st.slides = st.slides.slice(0, n - 1);
  st.slides.push(close);
  return st;
}

describe('lintStory', () => {
  it('passes the valid fixture with no errors', () => {
    const r = lintStory(valid(), { sourceText: 'Acme charges a $4 fee per order.', allowedUrls: new Set(['https://acme.example/blog/checkout']) });
    expect(r.errors).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it('rejects "delve" anywhere', () => {
    expect(errs(withSlide(valid(), 'guess', { prompt: 'Before we delve in, which number moved first?' }))).toContain('banned');
    // nested option text and longer word forms count too
    const st = valid();
    const g = st.slides.find((s) => s.kind === 'callit')!;
    if (g.kind === 'callit') g.options[1].why = 'Basket size delves deeper later.';
    expect(errs(st)).toContain('banned');
  });

  it('rejects curly-quoted "it’s important to note"', () => {
    expect(errs(withSlide(valid(), 'catch', { p: 'My read: it’s important to note that sellers may push back.' }))).toContain('banned');
  });

  it('rejects "Aced"', () => {
    expect(errs(withSlide(valid(), 'hook', { p: 'This is the Aced way to read a pricing change, step by step.' }))).toContain('banned');
  });

  it('keeps "Exponent" case-sensitive so the maths word "exponent" is allowed', () => {
    expect(errs(withSlide(valid(), 'catch', { p: 'My read: the Exponent drill fits here.' }))).toContain('banned');
    expect(errs(withSlide(valid(), 'catch', { p: 'My read: growth has a small exponent here.' }))).not.toContain('banned');
  });

  it('applies ctx.bannedExtra', () => {
    expect(errs(valid(), { bannedExtra: [/\bnobody has to leave\b/i] })).toContain('banned');
  });

  it('rejects a mind map whose target is missing', () => {
    const st = valid();
    const m = st.slides[1];
    if (m.kind === 'mindmap') m.branches[0].target = 'nope';
    expect(errs(st)).toContain('mindmap-target');
  });

  it('rejects a 1-word center with no verb', () => {
    expect(errs(withSlide(valid(), 'map', { center: 'Commerce' }))).toContain('mindmap-center');
    expect(errs(withSlide(valid(), 'map', { center: 'Agentic commerce' }))).toContain('mindmap-center');
  });

  it('rejects a slide-2 mind map with too few branches', () => {
    const st = valid();
    const m = st.slides[1];
    if (m.kind === 'mindmap') m.branches = m.branches.slice(0, 4);
    expect(errs(st)).toContain('mindmap-slot');
  });

  it('rejects a 7-slide and a 61-slide story', () => {
    expect(errs(ofLength(7))).toContain('length');
    expect(errs(ofLength(61))).toContain('length');
  });

  it('accepts 8-, 15-, 25-, 50- and 60-slide stories', () => {
    for (const n of [8, 15, 25, 50, 60]) {
      const st = ofLength(n);
      expect(st.slides.length).toBe(n);
      expect(errs(st)).not.toContain('length');
    }
  });

  it('rejects a callit with two correct options', () => {
    const st = valid();
    const g = st.slides.find((s) => s.kind === 'callit')!;
    if (g.kind === 'callit') g.options[1].correct = true;
    expect(errs(st)).toContain('callit');
  });

  it('rejects a callit without exactly 3 options', () => {
    const st = valid();
    const g = st.slides.find((s) => s.kind === 'callit')!;
    if (g.kind === 'callit') g.options = g.options.slice(0, 2);
    expect(errs(st)).toContain('callit');
  });

  it('rejects an interpretation evidence item without its lead-in', () => {
    const st = valid();
    const e = st.slides.find((s) => s.kind === 'evidence')!;
    if (e.kind === 'evidence') e.items[1].text = 'The rise may come from the holiday season, not the fee.';
    expect(errs(st)).toContain('attribution');
  });

  it('rejects a reported evidence item that names no source', () => {
    const st = valid();
    const e = st.slides.find((s) => s.kind === 'evidence')!;
    if (e.kind === 'evidence') e.items[0].text = 'Repeat orders rose after the change.';
    expect(errs(st)).toContain('attribution');
  });

  it('warns (not rejects) a reported text slide that names no source', () => {
    const st = withSlide(valid(), 'why', { p: 'The fee is $4 per order, set low so shoppers never bounce to another checkout.', h: 'The fee is small on purpose' });
    expect(warns(st)).toContain('attribution');
    expect(errs(st)).not.toContain('attribution');
  });

  it('rejects an interpretation text slide that does not say so', () => {
    expect(errs(withSlide(valid(), 'catch', { p: 'Sellers will worry that Acme now owns their customers.' }))).toContain('attribution');
  });

  it('rejects a cite URL not in allowedUrls', () => {
    const st = withSlide(valid(), 'why', { cite: { label: 'Elsewhere', url: 'https://made-up.example/page' } });
    expect(errs(st, { allowedUrls: new Set(['https://acme.example/blog/checkout']) })).toContain('grounding-url');
    expect(errs(st)).not.toContain('grounding-url'); // only checked when allowedUrls is given
  });

  it('rejects "$7" on a reported slide when sourceText lacks 7', () => {
    const st = withSlide(valid(), 'why', { big: '$7' });
    expect(errs(st, { sourceText: 'Acme charges a $4 fee per order.' })).toContain('grounding-number');
    expect(errs(st, { sourceText: 'Acme charges a $4 fee per order, $7 for express.' })).not.toContain('grounding-number');
    // "7" must not be found inside "17"
    expect(errs(st, { sourceText: 'Acme charges a $4 fee per order across 17 markets.' })).toContain('grounding-number');
  });

  it('normalises numbers before grounding them', () => {
    const st = withSlide(valid(), 'why', { big: '1,200', p: "Acme's engineers say 12.5% of carts used it." });
    expect(errs(st, { sourceText: 'Acme says 1200 shoppers tried it; 12.5% of carts.' })).not.toContain('grounding-number');
  });

  it('rejects compare and big on one slide', () => {
    const st = withSlide(valid(), 'why', { compare: { a: { value: '$4', label: 'now' }, b: { value: '$9', label: 'before' } } });
    expect(errs(st)).toContain('cue-stack');
  });

  it('rejects a hook identical to the heading', () => {
    expect(errs(withSlide(valid(), 'why', { hook: 'The fee is small on purpose.' }))).toContain('hook-repeat');
  });

  it('rejects flow nodes 10 units apart', () => {
    const st = valid();
    const f = st.slides.find((s) => s.kind === 'flow')!;
    if (f.kind === 'flow') {
      f.nodes[1].x = 20; // (10,20) and (20,20): 10 units apart
    }
    expect(errs(st)).toContain('flow');
  });

  it('warns (not rejects) on an unknown related id when knownStoryIds is given', () => {
    const st = valid();
    st.related = ['no-such-story'];
    const r = lintStory(st, { knownStoryIds: new Set(['acme-checkout']) });
    expect(rules(r.warnings)).toContain('related');
    expect(rules(r.errors)).not.toContain('related');
  });

  it('carries the slide id on slide-level issues', () => {
    const r = lintStory(withSlide(valid(), 'guess', { prompt: 'Before we delve in?' }));
    expect(r.errors.find((i) => i.rule === 'banned')?.slideId).toBe('guess');
  });

  describe('bad-story fixtures', () => {
    const files = fs.readdirSync(FIX).filter((f) => f.startsWith('bad-') && f.endsWith('.json'));
    it('has fixtures', () => expect(files.length).toBeGreaterThan(0));
    for (const f of files) {
      it(`${f} is rejected`, () => {
        const m = load(f) as { expect: string; slide: string; set?: Record<string, unknown>; replace?: Slide };
        let st = valid();
        if (m.replace) st.slides = st.slides.map((s) => (s.id === m.slide ? m.replace! : s));
        if (m.set) st = withSlide(st, m.slide, m.set);
        expect(errs(st)).toContain(m.expect);
      });
    }
  });

  it('all prototype stories lint clean', () => {
    const known = new Set(STORIES.map((s) => s.id));
    for (const st of STORIES) {
      const r = lintStory(st);
      const r2 = lintStory(st, { knownStoryIds: known });
      if (!r.ok || !r2.ok) throw new Error(`${st.id}:\n${[...r.errors, ...r2.errors].map((e) => `  [${e.rule}] ${e.slideId ?? ''} ${e.text}`).join('\n')}`);
      expect(r.ok).toBe(true);
    }
  });
});

describe('hook restates heading (owner, 2026-12-12)', () => {
  it('flags a takeaway that says the heading again, and passes a real so-what', async () => {
    const { restates } = await import('../../shared/lint');
    expect(restates('Same-day shelf space is distribution', 'Launch day distribution')).toBe(false); // one shared word only
    expect(restates('Limits are price too', 'Subscribers got price relief as limits')).toBe(true);
    expect(restates('Bigger campuses lose scale efficiency', "Campuses don't scale linearly")).toBe(true);
    expect(restates('Whoever shapes your needs sees intent first', 'Requirements are an output, not an input')).toBe(false);
  });
});

describe('closing-repeat and the dropped "argue the one you did not pick" device (owner, 2026-12-15)', () => {
  it('the valid fixture and every bundled story end on something new', () => {
    expect(errs(valid())).not.toContain('closing-repeat');
    for (const st of STORIES) expect(errs(st)).not.toContain('closing-repeat');
  });

  it('a closing stance that restates slide 1 fails', () => {
    const st = withSlide(valid(), 'close', { stance: 'Acme made checkout the cheapest step, and that is the whole lesson.' });
    expect(errs(st)).toContain('closing-repeat');
  });

  it('telling the reader to argue the option they did not pick is banned', () => {
    for (const text of ['Now argue the one you did not pick.', "Argue the path you didn't choose.", 'Try to argue the side you rejected.'])
      expect(errs(withSlide(valid(), 'close', { stance: text }))).toContain('banned');
  });
});
