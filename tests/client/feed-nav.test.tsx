// @vitest-environment jsdom
// Owner feedback 2026-12-15: tap left/right to move between slides, opening a story from a company page opens
// that story (not the one already on screen), Back from a filtered feed, slide-level bookmarks, newest first.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { fireEvent } from '@testing-library/dom';
import validStory from '../fixtures/stories/valid.json';
import App from '../../prototype/src/App';
import { StoreProvider } from '../../prototype/src/store';
import { newestFirstMerged, planOpen, savedKeyFor, savedSlides, tapTarget, tapZone, toggleKeyFor } from '../../prototype/src/feed-nav';
import type { Story } from '../../prototype/src/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const base = validStory as unknown as Story;
const mk = (id: string, date: string, over: Partial<Story> = {}) =>
  ({ ...base, id, ...over, source: { ...base.source, date, ...(over.source ?? {}) }, slides: base.slides.map((s, i) => (i === 0 ? { ...s, h: `Story ${id}` } : s)) }) as Story;

describe('tap zones', () => {
  const slide = document.createElement('div');
  const p = slide.appendChild(document.createElement('p'));
  const btn = slide.appendChild(document.createElement('button'));
  const word = btn.appendChild(document.createElement('span'));
  const tap = (x: number, target: Element = p, extra: Partial<Parameters<typeof tapTarget>[0]> = {}) =>
    tapTarget({ target, within: slide, clientX: x, clientY: 300, down: { x, y: 300 }, rect: { left: 0, width: 400 }, index: 3, count: 8, ...extra });

  it('left 30% goes back, the rest goes forward', () => {
    expect(tapZone(0)).toBe('prev');
    expect(tapZone(0.29)).toBe('prev');
    expect(tapZone(0.3)).toBe('next');
    expect(tapZone(0.5)).toBe('next');
    expect(tap(10)).toBe(2);
    expect(tap(119)).toBe(2);
    expect(tap(121)).toBe(4);
    expect(tap(200)).toBe(4); // the middle moves forward too
    expect(tap(395)).toBe(4);
  });

  it('never moves for a tap on something interactive, a swipe, a keyboard click or a text selection', () => {
    expect(tap(395, btn)).toBeNull();
    expect(tap(395, word)).toBeNull(); // a word inside a button (quiz option, branch, thread card)
    const a = slide.appendChild(document.createElement('a'));
    expect(tap(395, a)).toBeNull();
    const role = slide.appendChild(document.createElement('div'));
    role.setAttribute('role', 'button');
    expect(tap(10, role)).toBeNull();
    expect(tap(395, p, { down: { x: 370, y: 300 } })).toBeNull(); // a 25 px drag is a swipe
    expect(tap(0, p, { clientX: 0, clientY: 0 })).toBeNull();
    expect(tap(395, p, { selection: 'some words' })).toBeNull();
  });

  it('stops at the first and last slide', () => {
    expect(tap(10, p, { index: 0 })).toBeNull();
    expect(tap(395, p, { index: 7 })).toBeNull();
  });

  it('an interactive element around the slide (the track) does not count', () => {
    const outer = document.createElement('div');
    outer.setAttribute('role', 'button');
    outer.appendChild(slide);
    expect(tap(395)).toBe(4);
  });
});

describe('planOpen', () => {
  const co = mk('co', '2026-12-01', { subjects: ['figma'] });
  const blog = mk('blog', '2026-12-02', { subjects: ['acme'] });
  const laneOf = (s: Story) => (s.id === 'co' ? 'company' : 'blog');
  it('clears the lane or the filter that hides the story, and nothing else', () => {
    expect(planOpen('blog', [co, blog], { lane: 'company', filter: null }, laneOf)).toEqual({ clearLane: true, clearFilter: false });
    expect(planOpen('blog', [co, blog], { lane: null, filter: 'figma' }, laneOf)).toEqual({ clearLane: false, clearFilter: true });
    expect(planOpen('co', [co, blog], { lane: 'company', filter: 'figma' }, laneOf)).toEqual({ clearLane: false, clearFilter: false });
    expect(planOpen('gone', [co, blog], { lane: null, filter: null }, laneOf)).toBeNull();
  });
});

describe('newest first', () => {
  it('sorts by publish time when there is one, else article date; merges keep it sorted and drop repeats', () => {
    const a = mk('a', '2026-11-01');
    const b = mk('b', '2026-12-10');
    const c = mk('c', '2026-12-01');
    const undated = mk('u', 'not a date');
    const first = newestFirstMerged([a, undated, c, b]);
    expect(first.map((x) => x.id)).toEqual(['b', 'c', 'a', 'u']);
    const fresh = [mk('new', '2026-12-14'), mk('old', '2026-10-01'), mk('b', '2026-12-10')];
    expect(newestFirstMerged(first, fresh).map((x) => x.id)).toEqual(['new', 'b', 'c', 'a', 'old', 'u']);
    const pub = { ...mk('p', '2025-01-01'), publishedAt: '2026-12-15T08:00:00Z' };
    expect(newestFirstMerged(first, [pub]).map((x) => x.id)[0]).toBe('p');
  });
});

describe('slide bookmarks', () => {
  const st = mk('S', '2026-12-01');
  const [s0, s1] = [st.slides[0]!.id, st.slides[1]!.id];
  it('save a slide; an old story bookmark stands for the first slide and is the key that turns it off', () => {
    expect(savedKeyFor(['S'], st, 0)).toBe('S');
    expect(savedKeyFor(['S'], st, 1)).toBeNull();
    expect(toggleKeyFor(['S'], st, 0)).toBe('S');
    expect(toggleKeyFor(['S'], st, 1)).toBe(`S#${s1}`);
    expect(toggleKeyFor([], st, 0)).toBe(`S#${s0}`);
    expect(savedKeyFor([`S#${s1}`], st, 1)).toBe(`S#${s1}`);
  });
  it('the saved list has one row per slide, opening at that slide', () => {
    const rows = savedSlides([`S#${s1}`, 'S', `S#${s0}`, 'gone#x', 'S#deleted-slide'], (id) => (id === 'S' ? st : undefined));
    expect(rows.map((r) => [r.key, r.index])).toEqual([
      [`S#${s1}`, 1],
      ['S', 0], // the first-slide bookmark and the old story bookmark are one row
    ]);
  });
  it('a slide saved from the short version opens in the short version, at that slide', () => {
    const withShort = { ...st, short: [{ ...st.slides[0]!, id: 's-a' }, { ...st.slides[1]!, id: 's-b' }] } as Story;
    const rows = savedSlides(['S#s-b', `S#${s1}`], () => withShort);
    expect(rows.map((r) => [r.key, r.index, !!r.short])).toEqual([
      ['S#s-b', 1, true],
      [`S#${s1}`, 1, false],
    ]);
  });
});

// ---- App: opening a story from a company page opens that story ----

let posts: string[] = [];
beforeEach(() => {
  localStorage.clear();
  posts = [];
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} unobserve() {} });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    if (url === '/api/feedback' && init.method === 'POST') { posts.push(init.body as string); return new Response('{}', { status: 201 }); }
    throw new TypeError('offline');
  }));
  Element.prototype.scrollTo = (() => {}) as never;
});
afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

async function renderApp(stories: Story[]) {
  const el = document.body.appendChild(document.createElement('div'));
  await act(async () => createRoot(el).render(<StoreProvider stories={stories}><App stories={stories} role="owner" /></StoreProvider>));
  return el;
}
const click = (e: Element | null | undefined) => act(async () => { fireEvent.click(e!); });
/** The story on screen, as the duckling saves it with a note. */
async function onScreen(el: HTMLElement): Promise<string> {
  await click(el.querySelector('.fb-fab'));
  await act(async () => { fireEvent.change(document.querySelector('#fb-text')!, { target: { value: 'where am I' } }); });
  await act(async () => { fireEvent.submit(document.querySelector('.fb-form')!); });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  await act(async () => { fireEvent.keyDown(document.body, { key: 'Escape' }); });
  return JSON.parse(posts.at(-1)!).context.storyId;
}
const ids = (el: HTMLElement) => [...el.querySelectorAll('.feed-item[data-id]')].map((x) => (x as HTMLElement).dataset.id);

// these drive the whole app through several pages: slow on a busy machine
describe('opening a story from a company page', { timeout: 20_000 }, () => {
  // figma's own post (company lane) and a newsletter about figma (blog lane)
  const own = mk('figma-own', '2026-12-10', { subjects: ['figma'], source: { ...base.source, date: '2026-12-10', publisherSlug: 'figma', publisher: 'Figma Blog' } });
  const about = mk('about-figma', '2026-12-01', { subjects: ['figma'], source: { ...base.source, date: '2026-12-01', publisherSlug: undefined, publisher: 'Not Boring' } });
  const other = mk('other', '2026-12-05', { subjects: ['acme'], source: { ...base.source, date: '2026-12-05', publisherSlug: undefined, publisher: 'Stratechery' } });

  it('opens the story you tapped even when the Companies lane hides it (before: the story on screen stayed)', async () => {
    localStorage.setItem('pmds:lane', 'company');
    const el = await renderApp([own, about, other]);
    expect(ids(el)).toEqual(['figma-own']);
    expect(await onScreen(el)).toBe('figma-own');
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    // the company chip on the story opens Figma's page; tap the newsletter story on its timeline
    await click(el.querySelector('.company-chip'));
    const node = [...document.querySelectorAll('.cpage .sp-node')].find((b) => b.textContent?.includes('Story about-figma'));
    expect(node).toBeTruthy();
    await click(node);
    expect(document.querySelector('.cpage')).toBeNull();
    expect(ids(el)).toEqual(['figma-own', 'other', 'about-figma']); // the lane was cleared, newest first
    expect(await onScreen(el)).toBe('about-figma');
    // and Back returns to the company page
    expect(el.querySelector('.strip button[aria-label="Back to Figma"]')).not.toBeNull();
  });

  it('a story the company filter hides clears the filter and opens; Back from a filtered feed returns to Companies', async () => {
    const el = await renderApp([own, about, other]);
    await click(el.querySelector('.strip-menu'));
    await click([...document.querySelectorAll('.menu-row')].find((b) => b.textContent?.startsWith('Companies')));
    // the whole tile opens the company page, whose Back goes to Companies
    await click(document.querySelector('.co-tile[aria-label^="About Figma"]'));
    expect(document.querySelector('.cpage .strip button[aria-label="Back to Companies"]')).not.toBeNull();
    await click(document.querySelector('.cpage .strip button[aria-label="Back to Companies"]'));
    expect(document.querySelector('.gpage.companies-page')).not.toBeNull();
    // the funnel narrows the feed; Back in the strip returns to Companies and clears the filter
    await click(document.querySelector('button[aria-label="Filter feed to Figma"]'));
    expect(ids(el)).toEqual(['figma-own', 'about-figma']);
    expect(await onScreen(el)).toBe('figma-own');
    await click(el.querySelector('.strip button[aria-label="Back to Companies"]'));
    expect(document.querySelector('.gpage.companies-page')).not.toBeNull();
    expect(ids(el)).toEqual(['figma-own', 'other', 'about-figma']);
    // from the company page: only its stories in the feed, Back to the company page; opening a story it hides clears the filter
    await click(document.querySelector('.co-tile[aria-label^="About Figma"]'));
    await click(document.querySelector('.cpage-feed'));
    expect(ids(el)).toEqual(['figma-own', 'about-figma']);
    await click(el.querySelector('.strip button[aria-label="Back to Figma"]'));
    expect(document.querySelector('.cpage')).not.toBeNull();
    expect(ids(el)).toEqual(['figma-own', 'other', 'about-figma']);
  });
});

describe('the feed order', () => {
  it('is newest first on open and stays newest first when new stories arrive', async () => {
    const late = mk('late', '2026-12-14');
    const older = mk('older', '2026-09-01');
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.startsWith('/api/feed?since=')) return new Response(JSON.stringify({ stories: [older, late], lanes: {} }), { status: 200, headers: { 'content-type': 'application/json' } });
      throw new TypeError('offline');
    }));
    const el = await renderApp([mk('a', '2026-11-01'), mk('b', '2026-12-10'), mk('c', '2026-12-01')]);
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(ids(el)).toEqual(['late', 'b', 'c', 'a', 'older']);
  });
});
