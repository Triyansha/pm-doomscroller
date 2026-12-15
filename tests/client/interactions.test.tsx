// @vitest-environment jsdom
// Task 29: edge taps, keyboard shortcuts, self-check and related cards (jsdom; no network).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { fireEvent } from '@testing-library/dom';
import validStory from '../fixtures/stories/valid.json';
import App from '../../prototype/src/App';
import { StoryView } from '../../prototype/src/components/StoryView';
import { StoreProvider } from '../../prototype/src/store';
import { pending } from '../../prototype/src/sync';
import type { Story } from '../../prototype/src/types';
import { blankUserState } from '../../shared/events';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const alpha = { ...(validStory as unknown as Story), related: ['beta', 'gone'] } as Story;
const beta = { ...alpha, id: 'beta', related: [], slides: alpha.slides.map((s, i) => (i === 0 ? { ...s, h: 'Beta rewrote onboarding' } : s)) } as Story;
const W = 400;
const scrollTo = vi.fn();
const flush = () => act(async () => { await new Promise((r) => requestAnimationFrame(() => r(null))); });

beforeEach(() => {
  localStorage.clear();
  scrollTo.mockReset();
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
  vi.stubGlobal('open', vi.fn(() => ({})));
  vi.stubGlobal('PointerEvent', class extends MouseEvent {}); // jsdom has none; React needs clientX on pointerdown
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} unobserve() {} });
  Element.prototype.scrollTo = scrollTo as never;
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => W });
  HTMLElement.prototype.getBoundingClientRect = () => ({ left: 0, right: W, top: 0, bottom: 800, width: W, height: 800, x: 0, y: 0, toJSON() {} });
});
afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

const types = () => pending().map((e) => e.type);

async function renderStory(initialSlide: number, openStory = vi.fn()) {
  const el = document.body.appendChild(document.createElement('div'));
  const lookup = (id: string) => [alpha, beta].find((x) => x.id === id) ?? null;
  await act(async () =>
    createRoot(el).render(
      <StoreProvider stories={[alpha, beta]}>
        <StoryView story={alpha} active initialSlide={initialSlide} onCompany={() => {}} onRead={() => {}} registerNav={() => {}} openStory={openStory} storyOf={lookup} />
      </StoreProvider>,
    ),
  );
  await flush();
  scrollTo.mockReset();
  return { el, openStory };
}
const inner = (el: HTMLElement, i: number) => el.querySelectorAll('.slide')[i]!.querySelector('.slide-inner')!;
const lastScroll = () => (scrollTo.mock.calls.at(-1)?.[0] as { left: number } | undefined)?.left;

describe('edge taps', () => {
  // owner, 2026-12-15: "tap on right moves to the next slide, tap on left to the previous", on every slide
  it('the left 30% goes back and the rest goes forward, on every kind of slide', async () => {
    const { el } = await renderStory(2);
    fireEvent.click(inner(el, 2), { clientX: 395, clientY: 300 });
    expect(lastScroll()).toBe(3 * W);
    scrollTo.mockReset();
    fireEvent.click(inner(el, 2), { clientX: 5, clientY: 300 });
    expect(lastScroll()).toBe(1 * W);
    scrollTo.mockReset();
    fireEvent.click(inner(el, 2), { clientX: 200, clientY: 300 });
    expect(lastScroll()).toBe(3 * W);

    document.body.innerHTML = '';
    const r = await renderStory(3); // a callit: the slide moves, an option does not
    fireEvent.click(inner(r.el, 3), { clientX: 395, clientY: 300 });
    expect(lastScroll()).toBe(4 * W);
    scrollTo.mockReset();
    fireEvent.click(inner(r.el, 3).querySelector('.opt')!, { clientX: 395, clientY: 300 });
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('does not fire after a drag of 10 px or more, nor on a link or button', async () => {
    const { el } = await renderStory(2);
    const pi = inner(el, 2);
    fireEvent.pointerDown(pi, { clientX: 395, clientY: 300 });
    fireEvent.click(pi, { clientX: 380, clientY: 300 });
    expect(scrollTo).not.toHaveBeenCalled();
    const btn = el.querySelectorAll('.slide')[2]!.querySelector('button, a');
    if (btn) {
      fireEvent.click(btn, { clientX: 395, clientY: 300 });
      // the button does its own job (jump to the map, slide 1); the right-edge tap (slide 3) must not also fire
      expect(scrollTo.mock.calls.map((c) => (c[0] as { left: number }).left)).not.toContain(3 * W);
    }
  });
});

describe('closing slide', () => {
  it('no longer offers the debate rehearsal or the debate-ready check (owner, 2026-12-12)', async () => {
    const { el } = await renderStory(7);
    expect([...el.querySelectorAll('button')].some((b) => /debate-ready/i.test(b.textContent || ''))).toBe(false);
    expect(el.textContent).not.toContain('Rehearse the debate');
  });
});
