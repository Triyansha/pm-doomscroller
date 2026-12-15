// Quiz option order (owner, 2026-12-15): the generator put the right answer in the middle far too
// often, so a reader could guess it. The order a reader sees is fixed here instead: the correct
// option goes to a slot picked by a hash of the story and slide ids (uniform over the slots), and
// the wrong options keep their relative order around it.
//
// The function only looks at which option is correct, never at the input order of the correct
// one, so it is idempotent: applying it at publish (server/pipeline/publish.ts) and again in the
// app (components/Slides.tsx, which also covers stories published before this) gives one order.
import type { CallItSlide, Story } from './schema.js';

/** FNV-1a, 32 bit. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The slot (0-based) the correct option is shown in, out of `n`. */
export const correctSlot = (storyId: string, slideId: string, n: number): number => (n > 0 ? hash(`${storyId}#${slideId}`) % n : 0);

/**
 * The display order of a callit's options, as indices into `slide.options`. A slide without
 * exactly one correct option is left in its own order (the lint rejects it anyway).
 */
export function callitOrder(storyId: string, slide: Pick<CallItSlide, 'id' | 'options'>): number[] {
  const idx = slide.options.map((_, i) => i);
  const right = idx.filter((i) => slide.options[i]!.correct);
  if (right.length !== 1) return idx;
  const wrong = idx.filter((i) => i !== right[0]);
  const at = correctSlot(storyId, slide.id, idx.length);
  return [...wrong.slice(0, at), right[0]!, ...wrong.slice(at)];
}

/** The story with every callit's options stored in display order (callitOrder). */
export function balanceCallits(story: Story): Story {
  return {
    ...story,
    slides: story.slides.map((s) => (s.kind === 'callit' ? { ...s, options: callitOrder(story.id, s).map((i) => s.options[i]!) } : s)),
  };
}
