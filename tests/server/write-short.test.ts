import { describe, expect, it } from 'vitest';
import validStory from '../fixtures/stories/valid.json';
import { checkShort, SHORT_TOOL, shortRequest } from '../../tools/write-short';
import type { Story } from '../../shared/schema';

const story = validStory as unknown as Story;
describe('write-short', () => {
  it('asks for the short-version tool with the full story inside', () => {
    const r = shortRequest('SYS', story);
    expect(r.tool?.name).toBe(SHORT_TOOL);
    expect(r.user).toContain('<full_story>');
    expect(r.user).toContain(story.slides[0]!.h);
  });
  it('adds the storytime arc only for a storytime story', () => {
    expect(shortRequest('SYS', story, 'storytime').user).toContain('STORYTIME ARC');
    expect(shortRequest('SYS', story).user).not.toContain('STORYTIME ARC');
  });
  it('rejects more than 10 slides and ids without the s- prefix', () => {
    expect(checkShort(story, { slides: story.slides })).toMatchObject({ ok: false });
  });
});
