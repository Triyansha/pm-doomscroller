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
  it('advances on a text slide but not on a callit', async () => {
    const { el } = await renderStory(2);
    fireEvent.click(inner(el, 2), { clientX: 395, clientY: 300 });
    expect(lastScroll()).toBe(3 * W);
    scrollTo.mockReset();
    fireEvent.click(inner(el, 2), { clientX: 5, clientY: 300 });
    expect(lastScroll()).toBe(1 * W);
    scrollTo.mockReset();
    fireEvent.click(inner(el, 2), { clientX: 200, clientY: 300 });
    expect(scrollTo).not.toHaveBeenCalled();

    document.body.innerHTML = '';
    const r = await renderStory(3);
    fireEvent.click(inner(r.el, 3), { clientX: 395, clientY: 300 });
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

describe('self-check', () => {
  it('emits selfcheck and offers jumps for unticked boxes', async () => {
    const { el } = await renderStory(7);
    const open = [...el.querySelectorAll('button')].find((b) => /debate-ready/i.test(b.textContent || ''))!;
    expect(open).toBeTruthy();
    await act(async () => open.click());
    const dlg = document.querySelector('[role="dialog"]')!;
    const boxes = [...dlg.querySelectorAll('input[type="checkbox"]')] as HTMLInputElement[];
    expect(boxes).toHaveLength(4);
    expect(dlg.textContent).toContain("I can name the evidence and what's unproven");
    await act(async () => boxes[0]!.click());
    await act(async () => boxes[1]!.click());
    await act(async () => ([...dlg.querySelectorAll('button')].find((b) => /^submit|check/i.test(b.textContent || ''))!).click());
    const ev = pending().find((e) => e.type === 'selfcheck')!;
    expect(ev.storyId).toBe('acme-checkout');
    expect(ev.payload).toEqual({ explain: true, alternative: true, evidence: false, mindChange: false });
    // unticked: evidence -> proof (4), mind-change -> the opinion slide (7)
    const jumps = [...document.querySelectorAll('[role="dialog"] button.sc-jump')] as HTMLElement[];
    expect(jumps).toHaveLength(2);
    scrollTo.mockReset();
    await act(async () => jumps[0]!.click());
    expect(lastScroll()).toBe(4 * W);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});

describe('related cards', () => {
  it('shows loaded related stories only and opens the story', async () => {
    const { el, openStory } = await renderStory(7);
    const cards = [...el.querySelectorAll('.thread-card')] as HTMLElement[];
    expect(cards).toHaveLength(1); // 'gone' is not loaded
    expect(el.textContent).toContain('Keep pulling the thread');
    expect(cards[0]!.textContent).toContain('Beta rewrote onboarding');
    await act(async () => cards[0]!.click());
    expect(openStory).toHaveBeenCalledWith('beta');
  });
});

describe('keys', () => {
  async function renderApp() {
    const el = document.body.appendChild(document.createElement('div'));
    await act(async () => createRoot(el).render(<StoreProvider stories={[alpha]}><App stories={[alpha]} audit /></StoreProvider>));
    await flush();
    scrollTo.mockReset();
    return el;
  }
  const press = (key: string, target: Element = document.body) => fireEvent.keyDown(target, { key });

  it('b toggles bookmark, o opens source, m jumps to the map, ? lists shortcuts', async () => {
    await renderApp();
    await act(async () => press('b'));
    expect(pending().filter((e) => e.type === 'bookmark').at(-1)?.payload).toEqual({ on: true });
    await act(async () => press('m'));
    expect(lastScroll()).toBe(1 * W);
    await act(async () => press('?'));
    const dlg = document.querySelector('[role="dialog"]')!;
    expect(dlg.getAttribute('aria-label')).toBe('Keyboard shortcuts');
    for (const k of ['b', 'o', 'm', '?']) expect(dlg.textContent).toContain(k);
    // keys are ignored while a sheet is open
    const n = pending().length;
    await act(async () => press('b'));
    expect(pending().length).toBe(n);
    await act(async () => press('Escape'));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await act(async () => press('o'));
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(types()).toContain('opened_external');
  });

  it('keys are ignored inside the URL input', async () => {
    await renderApp();
    const input = document.body.appendChild(document.createElement('input'));
    const n = pending().length;
    for (const k of ['b', 'o', 'm', '?']) await act(async () => press(k, input));
    expect(pending().length).toBe(n);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(scrollTo).not.toHaveBeenCalled();
  });
});

describe('read mark (backlog X3)', () => {
  it('shows a quiet "Read" only on a story you have finished', async () => {
    const { el } = await renderStory(0);
    expect(el.querySelector('.read-mark')).toBeNull();
    document.body.innerHTML = '';
    localStorage.setItem('pmds:remote', JSON.stringify({ ...blankUserState(), finished: { [alpha.id]: '2026-12-09T22:05:51.878Z' } }));
    const r = await renderStory(0);
    expect(r.el.querySelector('.read-mark')?.textContent).toBe('Read');
    expect(r.el.querySelector('.read-mark')?.getAttribute('title')).toBe("You've read this story");
  });
});
