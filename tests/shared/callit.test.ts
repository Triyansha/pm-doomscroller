import { describe, expect, it } from 'vitest';
import { balanceCallits, callitOrder, correctSlot } from '../../shared/callit';
import type { CallItSlide, Story } from '../../shared/schema';
import { STORIES } from '../../prototype/src/data/stories/index.eager';

const slide = (id: string, correctAt: number): CallItSlide => ({
  id,
  kind: 'callit',
  h: 'h',
  prompt: 'p',
  options: [0, 1, 2].map((i) => ({ text: `o${i}`, correct: i === correctAt, why: 'w' })),
});

describe('callit option order (owner, 2026-12-15: the answer was too often the middle one)', () => {
  it('puts the correct option where correctSlot says, keeping the wrong ones in order', () => {
    for (let n = 0; n < 50; n++) {
      const s = slide(`q${n}`, 1);
      const order = callitOrder('story', s);
      expect([...order].sort()).toEqual([0, 1, 2]);
      expect(order.indexOf(1)).toBe(correctSlot('story', s.id, 3));
      expect(order.filter((i) => i !== 1)).toEqual([0, 2]);
    }
  });

  it('does not depend on where the generator put the answer, so applying it twice changes nothing', () => {
    const st = { ...STORIES[0]!, slides: [slide('a', 0), slide('b', 1), slide('c', 2)] } as Story;
    const once = balanceCallits(st);
    expect(balanceCallits(once)).toEqual(once);
    for (const at of [0, 1, 2]) {
      const s = slide('same', at);
      const shown = callitOrder('x', s).map((i) => s.options[i]!.correct);
      expect(shown.indexOf(true)).toBe(correctSlot('x', 'same', 3));
    }
  });

  it('spreads the correct answer evenly over the three slots', () => {
    const counts = [0, 0, 0];
    for (let n = 0; n < 3000; n++) counts[callitOrder(`story-${n}`, slide(`s${n % 7}`, 1)).indexOf(1)]!++;
    for (const c of counts) {
      expect(c / 3000).toBeGreaterThan(0.29);
      expect(c / 3000).toBeLessThan(0.38);
    }
  });

  it('across every bundled story, the middle slot is no longer favoured', () => {
    const counts = [0, 0, 0];
    let total = 0;
    for (const st of STORIES.map(balanceCallits))
      for (const s of st.slides)
        if (s.kind === 'callit' && s.options.length === 3) {
          counts[s.options.findIndex((o) => o.correct)]!++;
          total++;
        }
    expect(total).toBeGreaterThan(0);
    // a lopsided split would mean the hash is not doing its job; small-sample noise is allowed
    for (const c of counts) expect(c).toBeLessThan(total * 0.6);
  });

  it('leaves a slide without exactly one correct option alone', () => {
    const s = { ...slide('z', 0), options: slide('z', 0).options.map((o) => ({ ...o, correct: true })) };
    expect(callitOrder('x', s)).toEqual([0, 1, 2]);
  });
});
