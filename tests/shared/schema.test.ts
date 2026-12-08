import { describe, it, expect } from 'vitest';
import { parseStory, storyJsonSchema } from '../../shared/schema';
import { STORIES } from '../../prototype/src/data/stories/index.eager';

describe('Story schema', () => {
  it('parses every prototype story', () => {
    expect(STORIES.length).toBeGreaterThan(0);
    for (const s of STORIES) {
      const r = parseStory(s);
      if (!r.ok) throw new Error(`${s.id}: ${r.issues.join('; ')}`);
      expect(r.ok).toBe(true);
    }
  });

  it('rejects a slide with an unknown kind', () => {
    const valid = STORIES[0];
    const r = parseStory({ ...valid, slides: [...valid.slides, { id: 'x', kind: 'poll', h: 'Hi' }] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues.length).toBeGreaterThan(0);
  });

  it('rejects the legacy embeddable flag in place of embedPolicy', () => {
    const valid = STORIES[0];
    const { embedPolicy: _drop, ...rest } = valid.source;
    void _drop;
    expect(parseStory({ ...valid, source: { ...rest, embeddable: true } }).ok).toBe(false);
  });

  it('rejects embeddable even when embedPolicy is also present', () => {
    const valid = STORIES[0];
    const r = parseStory({ ...valid, source: { ...valid.source, embeddable: true } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues.join('\n')).toMatch(/source.*embeddable/);
  });

  it('reports a misspelt key on a slide instead of dropping it', () => {
    const valid = STORIES[0];
    const i = valid.slides.findIndex((s) => s.kind === 'text');
    const slides = valid.slides.map((s, j) => (j === i ? { ...s, hok: 'typo' } : s));
    const r = parseStory({ ...valid, slides });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues.join('\n')).toMatch(new RegExp(`slides\\.${i}.*hok`));
  });

  it('reports an unknown top-level key', () => {
    const r = parseStory({ ...STORIES[0], extra: 1 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues.join('\n')).toMatch(/extra/);
  });

  it('json schema forbids additional properties', () => {
    const js = storyJsonSchema() as { additionalProperties?: unknown; properties: Record<string, { additionalProperties?: unknown }> };
    expect(js.additionalProperties).toBe(false);
    expect(js.properties.source.additionalProperties).toBe(false);
  });

  it('json schema has emit_story shape', () => {
    const js = storyJsonSchema() as { properties: Record<string, { type?: unknown }> };
    expect(js.properties.slides.type).toBe('array');
  });
});
