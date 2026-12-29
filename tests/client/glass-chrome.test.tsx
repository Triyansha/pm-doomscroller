// @vitest-environment jsdom
// Glass chrome, direction D1 (docs/superpowers/plans/2026-12-12-glass-d1-midnight-volt.md): the strip, the menu,
// the Companies page, the lane tag, tapping the name, and the duckling on the feed.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { fireEvent } from '@testing-library/dom';
import { readFileSync } from 'node:fs';
import validStory from '../fixtures/stories/valid.json';
import App from '../../prototype/src/App';
import { StoreProvider } from '../../prototype/src/store';
import { tintOf } from '../../prototype/src/components/Chrome';
import type { Story } from '../../prototype/src/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const alpha = validStory as unknown as Story;
const co = { ...alpha, id: 'co-story', source: { ...alpha.source, publisherSlug: 'figma', publisher: 'Figma Blog' } } as Story;
const blog = { ...alpha, id: 'blog-story', source: { ...alpha.source, publisherSlug: undefined, publisher: 'Not Boring' } } as Story;
let scrolls: { el: Element; top?: number }[] = [];

beforeEach(() => {
  localStorage.clear();
  scrolls = [];
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} unobserve() {} });
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
  Element.prototype.scrollTo = function (this: Element, o?: ScrollToOptions | number) {
    scrolls.push({ el: this, top: typeof o === 'object' ? o.top : undefined });
  } as never;
});
afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

async function renderApp(role: 'owner' | 'tester' = 'owner', stories: Story[] = [co, blog]) {
  const el = document.body.appendChild(document.createElement('div'));
  await act(async () => createRoot(el).render(<StoreProvider stories={stories}><App stories={stories} role={role} /></StoreProvider>));
  return el;
}
const click = (e: Element | null | undefined) => act(async () => { fireEvent.click(e!); });
const esc = () => act(async () => { fireEvent.keyDown(document.body, { key: 'Escape' }); });
const menu = () => document.querySelector('[role="dialog"][aria-label="Menu"]');
const row = (text: string) => [...document.querySelectorAll('.menu-row')].find((b) => b.textContent?.startsWith(text));

describe('the top bar (Quick, owner 2026-12-29)', () => {
  it('shows the whole name, never cut, with the filter, All companies and menu buttons; no streak chip', async () => {
    const el = await renderApp();
    const strip = el.querySelector('.strip')!;
    expect(strip.querySelector('.strip-brand')!.textContent).toBe('Quick');
    expect(strip.querySelector('.strip-brand svg.strip-mark')).not.toBeNull();
    expect(strip.querySelector('.strip-streak')).toBeNull();
    expect(strip.querySelector('.strip-filter')!.getAttribute('aria-label')).toBe('Filter: everything');
    expect(strip.querySelector('.strip-cos')!.getAttribute('aria-label')).toBe('All companies');
    expect(strip.querySelector('.strip-menu')!.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('.bar, .lanes, .lanes-btn')).toBeNull();
    // the name is never truncated: it does not shrink, wrap or ellipsize, and nothing hides it on narrow phones
    const css = readFileSync('prototype/src/styles.css', 'utf8');
    const rule = css.match(/\.strip-brand \{([^}]*)\}/)![1]!;
    expect(rule).toContain('white-space: nowrap');
    expect(rule).toContain('flex: none');
    expect(rule).not.toContain('ellipsis');
    expect(css).not.toMatch(/\.strip-brand[^{]*\{[^}]*display: none/);
  });

  it('tapping the name jumps to the newest story', async () => {
    const el = await renderApp();
    scrolls = [];
    await click(el.querySelector('.strip-brand'));
    expect(scrolls.some((s) => s.el === el.querySelector('.feed') && s.top === 0)).toBe(true);
  });
});

describe('the filter list', () => {
  const list = () => document.querySelector('.filter-list');
  const pick = async (el: Element, label: string) => {
    await click(el.querySelector('.strip-filter'));
    await click([...document.querySelectorAll('.filter-list button')].find((b) => b.textContent === label));
  };

  it('opens from the filter button with Everything, Companies, Blogs and Research; Esc closes it', async () => {
    const el = await renderApp();
    await click(el.querySelector('.strip-filter'));
    expect([...list()!.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Everything', 'Companies', 'Blogs', 'Research']);
    expect(list()!.querySelector('button.on')!.textContent).toBe('Everything');
    await esc();
    expect(list()).toBeNull();
  });

  it('a pick filters the feed, is remembered, closes the list and names itself on the button', async () => {
    const el = await renderApp();
    await pick(el, 'Blogs');
    expect(list()).toBeNull();
    expect([...el.querySelectorAll('.feed-item[data-id]')].map((x) => (x as HTMLElement).dataset.id)).toEqual(['blog-story']);
    expect(localStorage.getItem('pmds:lane')).toBe('blog');
    const btn = el.querySelector('.strip-filter')!;
    expect(btn.classList.contains('on')).toBe(true);
    expect(btn.textContent).toBe('Blogs');
    expect(btn.getAttribute('aria-label')).toBe('Filter: Blogs only');
    await pick(el, 'Everything');
    expect(el.querySelectorAll('.feed-item[data-id]')).toHaveLength(2);
    expect(localStorage.getItem('pmds:lane')).toBeNull();
  });

  it('Research shows only research stories', async () => {
    const el = await renderApp();
    await pick(el, 'Research');
    expect(localStorage.getItem('pmds:lane')).toBe('research');
    expect(el.querySelectorAll('.feed-item[data-id]')).toHaveLength(0);
    expect(el.querySelector('.strip-filter')!.textContent).toBe('Research');
  });
});

describe('the menu', () => {
  it('owner: the two tiles, then Add, Spending and Beta testers, with no icons', async () => {
    const el = await renderApp('owner');
    await click(el.querySelector('.strip-menu'));
    const m = menu()!;
    expect([...m.querySelectorAll('.menu-stat')].map((b) => b.textContent)).toEqual(['0day streak', '0stories read']);
    expect([...m.querySelectorAll('.menu-row')].map((b) => b.textContent)).toEqual(['Add to library', 'Spending this month', 'Beta testers']);
    expect(m.querySelector('.menu-stats svg, .menu-rows svg')).toBeNull();
    expect(m.querySelector('.menu-seg')).toBeNull();
  });

  it('tester: only the streak and stories read', async () => {
    const el = await renderApp('tester');
    await click(el.querySelector('.strip-menu'));
    const m = menu()!;
    expect(m.querySelectorAll('.menu-stat')).toHaveLength(2);
    expect(m.querySelectorAll('.menu-row')).toHaveLength(0);
    expect(m.textContent).not.toContain('Spending');
  });

  it('a tile opens your progress as a page with Back in its bar', async () => {
    const el = await renderApp();
    await click(el.querySelector('.strip-menu'));
    await click(document.querySelector('.menu-stat'));
    const page = document.querySelector('.gpage[role="dialog"]')!;
    expect(page.getAttribute('aria-label')).toBe('Your progress');
    expect(page.querySelector('.strip-filter, .strip-cos')).toBeNull();
    await click(page.querySelector('button[aria-label="Back to the feed"]'));
    expect(document.querySelector('.gpage')).toBeNull();
  });

  it('Esc closes it, and so does a tap outside it', async () => {
    const el = await renderApp();
    await click(el.querySelector('.strip-menu'));
    expect(menu()).not.toBeNull();
    await esc();
    expect(menu()).toBeNull();
    await click(el.querySelector('.strip-menu'));
    await click(menu()!); // inside: stays
    expect(menu()).not.toBeNull();
    await click(document.querySelector('.menu-scrim'));
    expect(menu()).toBeNull();
  });

  it('opens Spending for the owner', async () => {
    const el = await renderApp();
    await click(el.querySelector('.strip-menu'));
    await click(row('Spending'));
    expect(menu()).toBeNull();
    expect(document.querySelector('[role="dialog"]')!.getAttribute('aria-label')).toBe("This month's spend");
  });
});

describe('All companies', () => {
  it('opens from the 4-block button with search and logo tiles; a tile opens the company page', async () => {
    const el = await renderApp();
    await click(el.querySelector('.strip-cos'));
    const page = document.querySelector('.gpage.companies-page')!;
    expect(page.getAttribute('aria-label')).toBe('All companies');
    expect(page.querySelector('.strip button[aria-label="Back to the feed"]')).not.toBeNull();
    const tiles = () => [...page.querySelectorAll('.co-tile')].map((b) => b.textContent);
    const input = page.querySelector<HTMLInputElement>('input[type="search"]')!;
    await act(async () => { fireEvent.change(input, { target: { value: 'figm' } }); });
    expect(tiles()).toEqual(['Figma']);
    await click(document.querySelector('.co-tile[aria-label="About Figma: its posts and coverage"]'));
    expect(document.querySelector('.cpage .strip button[aria-label="Back to Companies"]')).not.toBeNull();
  });
});

describe('the duckling', () => {
  it('floats on the feed and saves the note with the story and slide', async () => {
    const posts: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
      if (url === '/api/feedback' && init.method === 'POST') { posts.push(init.body as string); return new Response('{}', { status: 201 }); }
      throw new TypeError('offline');
    }));
    const el = await renderApp('tester', [alpha]);
    const duck = el.querySelector('.fb-fab')!;
    expect(duck.classList.contains('glass')).toBe(true);
    await click(duck);
    await act(async () => { fireEvent.change(document.querySelector('#fb-text')!, { target: { value: 'Love the glass' } }); });
    await act(async () => { fireEvent.submit(document.querySelector('.fb-form')!); });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(JSON.parse(posts[0]!).context).toMatchObject({ screen: 'feed', storyId: alpha.id, slideIndex: 0 });
  });
});

describe('glass tint', () => {
  it('is light over a light paper and dark over a dark one, in the paper hue', () => {
    expect(tintOf('oklch(92% 0.028 88)', 'oklch(18% 0.01 50)')).toEqual({ band: 'light', hue: 88 });
    expect(tintOf('oklch(12.5% 0.027 290)', 'oklch(96% 0.01 300)')).toEqual({ band: 'dark', hue: 290 });
    expect(tintOf('oklch(41% 0.100 154)', 'oklch(99% 0.005 90)').band).toBe('dark'); // squeeze: a mid paper with light ink
  });
});
