import { describe, expect, it } from 'vitest';
import VALID from '../fixtures/stories/valid.json';
import type { LlmRequest } from '../../server/llm';
import { applyFixes, autoFix, buildRepairRequest, FIX_TOOL, MAX_REPAIR_SLIDES, repairTargets } from '../../server/pipeline/repair';
import { parseStory, type Story } from '../../shared/schema';

const valid = (): Story => structuredClone(VALID) as Story;
const report = (errors: { rule: string; slideId?: string; text: string }[]) => ({ ok: false, errors, warnings: [] });

describe('autoFix', () => {
  it('maps an unlisted icon to a listed one so the story parses', () => {
    const s = valid() as unknown as { slides: { icon?: string }[] };
    s.slides[2]!.icon = 'filter';
    s.slides[0]!.icon = 'nonsense-icon';
    expect(parseStory(s).ok).toBe(false);
    const fixed = autoFix(s) as typeof s;
    expect(fixed.slides[2]!.icon).toBe('funnel');
    expect(fixed.slides[0]!.icon).toBe('compass');
    expect(parseStory(fixed).ok).toBe(true);
  });
  it('turns middle-dot strings into commas but leaves urls, ids and other text alone', () => {
    const out = autoFix({ h: 'Pricing · Growth · Retention', url: 'https://x.com/a·b', id: 'a·b', p: 'plain' }) as Record<string, string>;
    expect(out).toEqual({ h: 'Pricing, Growth, Retention', url: 'https://x.com/a·b', id: 'a·b', p: 'plain' });
  });
  it('does not mutate its input and leaves non-objects alone', () => {
    const s = valid();
    const before = JSON.stringify(s);
    autoFix(s);
    expect(JSON.stringify(s)).toBe(before);
    expect(autoFix(null)).toBeNull();
    expect(autoFix(3)).toBe(3);
  });
});

describe('repairTargets', () => {
  it('collects slide ids from slideId and from schema paths', () => {
    const r = report([
      { rule: 'word-limit', slideId: 'why', text: 'paragraph is 70 words' },
      { rule: 'schema', text: 'slides.7.stance: Required' },
    ]);
    expect(repairTargets(valid(), r)?.sort()).toEqual(['close', 'why']);
  });
  it('is null when an error is not tied to a slide, there are no slides, or too many slides fail', () => {
    expect(repairTargets(valid(), report([{ rule: 'length', text: '61 slides' }]))).toBeNull();
    expect(repairTargets({}, report([{ rule: 'emoji', slideId: 'hook', text: 'x' }]))).toBeNull();
    const many = { slides: Array.from({ length: MAX_REPAIR_SLIDES + 1 }, (_, i) => ({ id: `s${i}`, kind: 'text' })) };
    expect(repairTargets(many, report(many.slides.map((s) => ({ rule: 'emoji', slideId: s.id, text: 'x' }))))).toBeNull();
    expect(repairTargets(valid(), report([]))).toBeNull();
  });
});

describe('buildRepairRequest', () => {
  const base: LlmRequest = { model: 'claude-sonnet-5-5', system: [{ text: 'SYS', cache: true }], user: 'USER <source>text</source>', maxTokens: 20000, tool: { name: 'emit_story', inputSchema: {} } };
  it('keeps the system prompt and source, sends only the failing slides, and asks for emit_slide_fixes', () => {
    const r = buildRepairRequest(base, valid(), report([{ rule: 'emoji', slideId: 'why', text: 'emoji in h: "<b>"' }]), ['why']);
    expect(r.system).toEqual(base.system);
    expect(r.tool?.name).toBe(FIX_TOOL);
    expect(r.user.startsWith('USER <source>text</source>')).toBe(true);
    expect(r.user).toContain('<failing_slides>');
    expect(r.user).toContain('The fee is small on purpose');
    expect(r.user).toContain('Where I land'); // the outline lists every heading
    expect(r.user).not.toContain("I'd back the low fee"); // but a passing slide's body is not sent
    expect(r.maxTokens).toBeLessThan(base.maxTokens);
    expect(r.user).toContain('&lt;b&gt;'); // report text is escaped
  });
});

describe('applyFixes', () => {
  it('replaces slides by id, keeps the id, and the patched story parses', () => {
    const s = valid();
    const why = { ...(s.slides[2] as object), h: 'A tighter heading' };
    const out = applyFixes(s, { fixes: [{ slideId: 'why', slide: { ...why, id: 'renamed' } }, { slideId: 'missing', slide: {} }, { bad: true }] }) as Story;
    expect((out.slides[2] as { h: string; id: string })).toMatchObject({ id: 'why', h: 'A tighter heading' });
    expect(out.slides).toHaveLength(s.slides.length);
    expect(parseStory(out).ok).toBe(true);
  });
  it('takes a whole story answer as the new story, and ignores garbage', () => {
    const s = valid();
    const whole = { ...valid(), id: 'whole' };
    expect(applyFixes(s, whole)).toBe(whole);
    expect(applyFixes(s, 'nope')).toBe(s);
  });
});
