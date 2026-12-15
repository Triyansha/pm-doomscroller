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

describe('the strip', () => {
  it('shows the whole name, never cut, with the streak chip and the menu button; the old bar is gone', async () => {
    const el = await renderApp();
    const strip = el.querySelector('.strip')!;
    expect(strip.querySelector('.strip-brand')!.textContent).toBe('PM Doomscroller');
    expect(strip.querySelector('.strip-streak')).not.toBeNull();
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

  it('the streak chip opens Profile as a page with Back in its strip', async () => {
    const el = await renderApp();
    await click(el.querySelector('.strip-streak'));
    const page = document.querySelector('.gpage[role="dialog"]')!;
    expect(page.getAttribute('aria-label')).toBe('Your progress');
    expect(page.querySelector('.strip button[aria-label="Back to the feed"]')).not.toBeNull();
    await click(page.querySelector('button[aria-label="Back to the feed"]'));
    expect(document.querySelector('.gpage')).toBeNull();
  });

  it('tapping the name jumps to the newest story', async () => {
    const el = await renderApp();
    scrolls = [];
    await click(el.querySelector('.strip-brand'));
    expect(scrolls.some((s) => s.el === el.querySelector('.feed') && s.top === 0)).toBe(true);
  });
});

describe('the menu', () => {
  it('owner: profile, the lane switch, Feed, Companies, Add, then Spending and Beta testers', async () => {
    const el = await renderApp('owner');
    await click(el.querySelector('.strip-menu'));
    const m = menu()!;
    expect(m).not.toBeNull();
    expect([...m.querySelectorAll('.menu-seg button')].map((b) => b.textContent)).toEqual(['All', 'Companies', 'Blogs', 'Research']);
    expect([...m.querySelectorAll('.menu-row')].map((b) => b.firstChild && (b.querySelector('.rt')!.firstChild!.textContent))).toEqual(['Feed', 'Companies', 'Add to library', 'Spending this month', 'Beta testers']);
    expect(m.querySelector('.menu-prof')).not.toBeNull();
  });

  it('tester: no Add and no owner rows', async () => {
    const el = await renderApp('tester');
    await click(el.querySelector('.strip-menu'));
    const m = menu()!;
    expect([...m.querySelectorAll('.menu-row .rt')].map((r) => r.firstChild!.textContent)).toEqual(['Feed', 'Companies']);
    expect(m.textContent).not.toContain('Spending');
    expect(m.textContent).not.toContain('Beta testers');
    expect(m.textContent).not.toContain('Owner');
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

  it('the lane switch filters the feed and is remembered', async () => {
    const el = await renderApp();
    await click(el.querySelector('.strip-menu'));
    await click([...document.querySelectorAll('.menu-seg button')].find((b) => b.textContent === 'Blogs'));
    expect(document.querySelector('.menu-seg button.on')!.textContent).toBe('Blogs');
    expect([...el.querySelectorAll('.feed-item[data-id]')].map((x) => (x as HTMLElement).dataset.id)).toEqual(['blog-story']);
    expect(localStorage.getItem('pmds:lane')).toBe('blog');
  });

  it('the Research lane shows only research stories and its tag reads "Research only"', async () => {
    const el = await renderApp();
    await click(el.querySelector('.strip-menu'));
    await click([...document.querySelectorAll('.menu-seg button')].find((b) => b.textContent === 'Research'));
    expect(document.querySelector('.menu-seg button.on')!.textContent).toBe('Research');
    expect(localStorage.getItem('pmds:lane')).toBe('research');
    expect(el.querySelectorAll('.feed-item[data-id]')).toHaveLength(0);
    expect(document.body.textContent).toContain('Research only');
  });

  it('opens Spending and Beta testers for the owner', async () => {
    const el = await renderApp();
    await click(el.querySelector('.strip-menu'));
    await click(row('Spending'));
    expect(menu()).toBeNull();
    expect(document.querySelector('[role="dialog"]')!.getAttribute('aria-label')).toBe("This month's spend");
  });
});

describe('the lane tag', () => {
  it('reads "Companies only" under the strip, and its x clears the lane', async () => {
    localStorage.setItem('pmds:lane', 'company');
    const el = await renderApp();
    const tag = el.querySelector('.under-strip .gtag')!;
    expect(tag.textContent).toContain('Companies only');
    expect([...el.querySelectorAll('.feed-item[data-id]')]).toHaveLength(1);
    await click(tag.querySelector('.gtag-x'));
    expect(el.querySelector('.under-strip .gtag')).toBeNull();
    expect([...el.querySelectorAll('.feed-item[data-id]')]).toHaveLength(2);
    expect(localStorage.getItem('pmds:lane')).toBeNull();
  });
});

describe('the Companies page', () => {
  it('opens from the menu with search and tiles; the funnel filters the feed and shows a tag; the tile opens the company page', async () => {
    const el = await renderApp();
    await click(el.querySelector('.strip-menu'));
    await click(row('Companies'));
    const page = document.querySelector('.gpage.companies-page')!;
    expect(page.getAttribute('aria-label')).toBe('Companies');
    expect(page.querySelector('.strip button[aria-label="Back to the feed"]')).not.toBeNull();
    const tiles = () => [...page.querySelectorAll('.co-tile')].map((b) => b.textContent);
    expect(tiles()[0]).toBe('Everything');
    const input = page.querySelector<HTMLInputElement>('input[type="search"]')!;
    await act(async () => { fireEvent.change(input, { target: { value: 'figm' } }); });
    expect(tiles()).toEqual(['Figma']);
    await click(page.querySelector('button[aria-label="Filter feed to Figma"]'));
    expect(document.querySelector('.gpage')).toBeNull();
    expect(el.querySelector('.under-strip .gtag')!.textContent).toContain('Figma only');
    expect([...el.querySelectorAll('.feed-item[data-id]')].map((x) => (x as HTMLElement).dataset.id)).toEqual(['co-story']);
    await click(el.querySelector('button[aria-label="Clear the Figma filter"]'));
    expect([...el.querySelectorAll('.feed-item[data-id]')]).toHaveLength(2);
    // the company page from its tile, with Back to the Companies page it came from
    await click(el.querySelector('.strip-menu'));
    await click(row('Companies'));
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
