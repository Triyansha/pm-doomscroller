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

  it('json schema has emit_story shape', () => {
    const js = storyJsonSchema() as { properties: Record<string, { type?: unknown }> };
    expect(js.properties.slides.type).toBe('array');
  });
});
