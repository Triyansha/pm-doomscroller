// @vitest-environment jsdom
// Reels in the app (owner, 2026-12-20): the Read | Watch switch, the feed in Watch mode, and the reel view
// (title card off screen, tap to play, captions on the voice's timings, the end poll, "Read the story").
// The 3D engine is mocked: jsdom has no WebGL.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { fireEvent } from '@testing-library/dom';
import validStory from '../fixtures/stories/valid.json';
import App from '../../prototype/src/App';
import { StoreProvider } from '../../prototype/src/store';
import { ReelView, lineAt, wordTimes } from '../../prototype/src/reel/ReelView';
import { getMode, setMode } from '../../prototype/src/reel/mode';
import { ReelSchema, type Reel } from '../../shared/reel';
import type { Story } from '../../prototype/src/types';

const engines: { play: ReturnType<typeof vi.fn>; dispose: ReturnType<typeof vi.fn> }[] = [];
vi.mock('../../prototype/src/reel/engine/engine', () => ({
  ReelEngine: class {
    play = vi.fn();
    frame = vi.fn();
    setLine = vi.fn();
    dispose = vi.fn();
    constructor() {
      engines.push(this as never);
    }
  },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const reel: Reel = {
  v: 1,
  title: 'Walmart lets the robots in',
  sides: { left: 'Amazon', right: 'Walmart' },
  brand: { left: '#ff9900', right: '#0071ce' },
  sticker: 'Would you let your AI pick the store?',
  poll: { a: 'Yes, pick for me', b: 'No, I choose' },
  world: 'toytown',
  cast: 'robot',
  voice: 'af_heart',
  lines: [
    { text: 'Two stores fight over a new customer.', show: { beat: 'wide' } },
    { text: 'It is an AI shopping for you.', show: { beat: 'hero', pose: 'think' } },
    { text: 'In one survey, 48 percent said the AI chose the store.', show: { beat: 'bars', items: [['where', '48%', 0.48], ['what', '40%', 0.4]] } },
    { text: 'Amazon blocks the robot.', show: { beat: 'left', block: true } },
    { text: 'Walmart opens the door.', show: { beat: 'right', open: true } },
    { text: 'It keeps the sale, the data and the seller role.', show: { beat: 'list', items: ['the sale', 'the data', 'the seller role'] } },
    { text: 'In October more agents got in.', show: { beat: 'date', top: 'OCTOBER', body: 'more agents' } },
    { text: 'Stores reach 95 percent of homes.', show: { beat: 'big', value: '95%', label: 'of homes in three hours' } },
    { text: 'Many robots now shop.', show: { beat: 'swarm' } },
    { text: 'Would you let your AI pick the store?', show: { beat: 'end' } },
  ],
  audio: {
    voice: 'af_heart',
    duration: 20,
    tag: 'abc123',
    lines: Array.from({ length: 10 }, (_, i) => ({ start: i * 2, end: i * 2 + 1.8 })),
  },
};
const base = validStory as unknown as Story;
const withReel = { ...base, id: 'reel-story', reel } as Story;
const plain = { ...base, id: 'plain-story' } as Story;

let raf: (FrameRequestCallback | null)[] = [];
beforeEach(() => {
  localStorage.clear();
  engines.length = 0;
  raf = [];
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} unobserve() {} });
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => raf.push(cb));
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { raf[id - 1] = null; });
  Element.prototype.scrollTo = function () {} as never;
  HTMLMediaElement.prototype.play = vi.fn(function (this: HTMLMediaElement) { return Promise.resolve(); });
  HTMLMediaElement.prototype.pause = vi.fn();
});
const roots: ReturnType<typeof createRoot>[] = [];
afterEach(() => {
  act(() => roots.splice(0).forEach((r) => r.unmount()));
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

/** Runs the queued animation frames once. */
const frames = () => act(async () => {
  const q = raf;
  raf = [];
  q.forEach((cb) => cb?.(performance.now()));
});
const click = (e: Element | null | undefined) => act(async () => { fireEvent.click(e!); });
async function mount(node: React.ReactNode) {
  const el = document.body.appendChild(document.createElement('div'));
  const root = createRoot(el);
  roots.push(root);
  await act(async () => root.render(node));
  return el;
}

describe('the reel contract', () => {
  it('the fixture is a valid stored reel', () => {
    expect(ReelSchema.safeParse(reel).success).toBe(true);
  });
  it('words get start times inside their sentence, spread by length; lineAt follows the voice', () => {
    const w = wordTimes('Amazon blocks the robot.', 6, 7.8);
    expect(w.map((x) => x.w)).toEqual(['Amazon', 'blocks', 'the', 'robot.']);
    expect(w[0]!.s).toBe(6);
    expect(w[3]!.s).toBeLessThan(7.8);
    expect(lineAt(reel, 0)).toBe(0);
    expect(lineAt(reel, 6.5)).toBe(3);
    expect(lineAt(reel, 99)).toBe(9);
  });
});

describe('Read | Watch', () => {
  it('Read is the default; the switch in the strip moves the whole feed to Watch and back, and is remembered', async () => {
    expect(getMode()).toBe('read');
    const el = await mount(<StoreProvider stories={[withReel, plain]}><App stories={[withReel, plain]} /></StoreProvider>);
    const group = el.querySelector('.strip-mode[role="group"]')!;
    const [read, watch] = [...group.querySelectorAll('button')];
    expect(read!.getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('.reel')).toBeNull();
    await click(watch);
    expect(localStorage.getItem('pmds-mode')).toBe('watch');
    expect(watch!.getAttribute('aria-pressed')).toBe('true');
    // the story with a voiced reel plays as a reel; the one without keeps its slides, marked
    expect(el.querySelector('[data-id="reel-story"] .reel')).not.toBeNull();
    expect(el.querySelector('[data-id="plain-story"] .reel')).toBeNull();
    expect(el.querySelector('[data-id="plain-story"] .reel-soon')!.textContent).toBe('Reel coming soon');
    await click(read);
    expect(localStorage.getItem('pmds-mode')).toBeNull();
    expect(el.querySelector('.reel')).toBeNull();
  });
});

describe('Read | Watch in the menu (phones: no room in the strip)', () => {
  it('the menu opens with the switch as its first row, in words; picking one switches and closes the menu', async () => {
    const el = await mount(<StoreProvider stories={[withReel, plain]}><App stories={[withReel, plain]} /></StoreProvider>);
    await click(el.querySelector('.strip-menu'));
    const row = document.querySelector('[role="dialog"][aria-label="Menu"] .menu-mode')!;
    expect(row.textContent).toContain('Read');
    expect(row.textContent).toContain('Watch');
    await click(row.querySelectorAll('button')[1]);
    expect(getMode()).toBe('watch');
    expect(document.querySelector('[role="dialog"][aria-label="Menu"]')).toBeNull();
    expect(el.querySelector('[data-id="reel-story"] .reel')).not.toBeNull();
  });
});

describe('the reel view', () => {
  it('off screen: a still title card, no audio and no 3D', async () => {
    const el = await mount(<ReelView story={withReel} active={false} />);
    expect(el.querySelector('.reel-card-title')!.textContent).toBe(reel.title);
    expect(el.querySelector('audio')).toBeNull();
    expect(el.querySelector('canvas')).toBeNull();
    expect(el.querySelector('.reel-card button')).toBeNull();
    // the narration is there for screen readers
    expect(el.querySelector('.sr-only')!.textContent).toContain('Amazon blocks the robot.');
  });

  it('on screen: tap to play starts the voice and the 3D; captions follow the voice; tap pauses', async () => {
    const el = await mount(<ReelView story={withReel} active />);
    const audio = el.querySelector('audio')!;
    expect(audio.getAttribute('src')).toBe('/api/reel/reel-story/audio?t=abc123');
    await click([...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Tap to play')));
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
    expect(el.querySelector('canvas.reel-canvas')).not.toBeNull();
    await act(async () => { await Promise.resolve(); });
    expect(engines.length).toBe(1);
    let now = 6.1;
    Object.defineProperty(audio, 'currentTime', { get: () => now, set: (v: number) => { now = v; }, configurable: true });
    await frames();
    expect(el.querySelector('.reel-cap')!.textContent).toContain('Amazon');
    expect(el.querySelector('.reel-cap .hot')!.textContent).toBe('Amazon ');
    // the bar: sentence 4 is current, earlier ones full
    const segs = el.querySelectorAll('.reel-seg');
    expect(segs.length).toBe(10);
    expect(segs[3]!.getAttribute('aria-current')).toBe('true');
    // tap the stage: pause
    Object.defineProperty(audio, 'paused', { get: () => false, configurable: true });
    await click(el.querySelector('.reel-stage'));
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
    // a segment jumps there and tells the engine
    await click(segs[7]);
    expect(now).toBeCloseTo(14.01);
    expect(engines[0]!.play).toHaveBeenCalledWith(14.01);
  });

  it('after the first tap in a session, a reel that comes on screen starts by itself', async () => {
    const el = await mount(<ReelView story={withReel} active />);
    await act(async () => { await Promise.resolve(); });
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
    expect(el.querySelector('.reel-stage')).not.toBeNull();
  });

  it('the end: a two-answer poll, remembered; "Read the story" switches to Read on the short version', async () => {
    setMode('watch');
    const el = await mount(<ReelView story={withReel} active />);
    await act(async () => { fireEvent(el.querySelector('audio')!, new Event('ended')); });
    expect(el.querySelector('.reel-end-q')!.textContent).toBe(reel.sticker);
    const opts = [...el.querySelectorAll('.reel-opt')];
    expect(opts.map((o) => o.textContent)).toEqual(['Yes, pick for me', 'No, I choose']);
    await click(opts[1]);
    expect(opts[1]!.getAttribute('aria-pressed')).toBe('true');
    expect(JSON.parse(localStorage.getItem('pmds-poll')!)).toEqual({ 'reel-story': 'b' });
    await click(el.querySelector('.reel-end .reel-pill.solid'));
    expect(getMode()).toBe('read');
  });

  it('"Read the story" is always there at the top', async () => {
    setMode('watch');
    const el = await mount(<ReelView story={withReel} active={false} />);
    await click(el.querySelector('.reel-actions .reel-pill'));
    expect(getMode()).toBe('read');
  });
});
