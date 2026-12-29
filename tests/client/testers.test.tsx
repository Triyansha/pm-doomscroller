// @vitest-environment jsdom
// Beta testers (docs/superpowers/specs/2026-12-10-beta-invites-design.md): testers don't see owner
// controls; the owner's Beta testers sheet lists, invites and turns off testers.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { fireEvent } from '@testing-library/dom';
import validStory from '../fixtures/stories/valid.json';
import App from '../../prototype/src/App';
import { StoreProvider } from '../../prototype/src/store';
import { TestersSheet, spent } from '../../prototype/src/components/TestersSheet';
import { shouldWelcome } from '../../prototype/src/components/Welcome';
import type { Story } from '../../prototype/src/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const alpha = validStory as unknown as Story;
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} unobserve() {} });
  Element.prototype.scrollTo = (() => {}) as never;
});
afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

async function renderApp(role: 'owner' | 'tester', welcome = false) {
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
  const el = document.body.appendChild(document.createElement('div'));
  await act(async () => createRoot(el).render(<StoreProvider stories={[alpha]}><App stories={[alpha]} role={role} welcome={welcome} viewerName="Ana" /></StoreProvider>));
  return el;
}

describe('tester view', () => {
  it('a tester has no Add in the menu, and their profile has no spending or testers link', async () => {
    const el = await renderApp('tester');
    await act(async () => fireEvent.click(el.querySelector('.strip-menu')!));
    expect(document.body.textContent).not.toContain('Add to library');
    await act(async () => fireEvent.keyDown(document.body, { key: 'Escape' }));
    await act(async () => fireEvent.click(el.querySelector('.strip-menu')!));
    await act(async () => fireEvent.click(document.querySelector('.menu-stat')!));
    expect(document.body.textContent).not.toContain('Spending this month');
    expect(document.body.textContent).not.toContain('Beta testers');
  });

  it('the owner keeps Add in the menu and gets a Beta testers link in the profile', async () => {
    const el = await renderApp('owner');
    await act(async () => fireEvent.click(el.querySelector('.strip-menu')!));
    expect(document.body.textContent).toContain('Add to library');
    await act(async () => fireEvent.keyDown(document.body, { key: 'Escape' }));
    await act(async () => fireEvent.click(el.querySelector('.strip-menu')!));
    await act(async () => fireEvent.click(document.querySelector('.menu-stat')!));
    expect(document.body.textContent).toContain('Spending this month');
    expect(document.body.textContent).toContain('Beta testers');
  });
});

describe('beta welcome', () => {
  it('shows after an invite link, and for a tester until they start once', () => {
    expect(shouldWelcome({ param: true, role: 'owner', seen: true })).toBe(true);
    expect(shouldWelcome({ param: false, role: 'tester', seen: false })).toBe(true);
    expect(shouldWelcome({ param: false, role: 'tester', seen: true })).toBe(false);
    expect(shouldWelcome({ param: false, role: 'owner', seen: false })).toBe(false);
  });

  it('greets the tester, explains the app and the duckling, and the start button closes it for good', async () => {
    const el = await renderApp('tester', true);
    const dlg = el.querySelector('.welcome')!;
    expect(dlg.textContent).toContain('Welcome Ana!');
    expect(dlg.textContent).toContain('Tap the duckling to tell us anything');
    expect(el.querySelector('[aria-label="Send feedback"]')).toBeNull();
    await act(async () => fireEvent.click([...el.querySelectorAll('button')].find((b) => b.textContent === "Let's scroll")!));
    expect(el.querySelector('.welcome')).toBeNull();
    expect(el.querySelector('[aria-label="Send feedback"]')).not.toBeNull();
    expect(localStorage.getItem('pmds:welcomed')).toBe('1');
    expect(shouldWelcome({ param: false, role: 'tester' })).toBe(false);
  });

  it('a tester has no Add a source button at the end of the feed', async () => {
    const el = await renderApp('tester');
    expect(el.textContent).not.toContain('Add a source for the next run');
  });
});

describe('TestersSheet', () => {
  it('lists testers with time, makes a link and copies it, and asks twice before turning off', async () => {
    const calls: { url: string; method: string; body?: string }[] = [];
    const row = { id: '11111111-1111-4111-8111-111111111111', name: 'Ana', createdAt: '2026-12-10T00:00:00Z', revokedAt: null, lastSeenAt: null, weekMs: 25 * 60_000, totalMs: 65 * 60_000, finished: 3, activeDays: 2 };
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push({ url, method: init.method ?? 'GET', body: init.body as string | undefined });
      const res = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
      if (url === '/api/testers' && init.method === 'POST') return res({ id: 'new', link: 'https://app.test/api/join?t=abc' }, 201);
      if (url === '/api/testers') return res({ testers: [row] });
      return res({ ok: true });
    }));
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const el = document.body.appendChild(document.createElement('div'));
    await act(async () => createRoot(el).render(<TestersSheet onClose={() => {}} />));
    await settle();
    expect(el.textContent).toContain('Ana');
    expect(el.textContent).toContain('25 min this week · 1 h 5 min in all');
    expect(el.textContent).toContain('3 stories finished · 2 days active · not opened yet');

    const input = el.querySelector<HTMLInputElement>('#tester-name')!;
    await act(async () => fireEvent.change(input, { target: { value: 'Ben' } }));
    await act(async () => fireEvent.submit(el.querySelector('form')!));
    await settle();
    expect(calls.find((c) => c.method === 'POST')!.body).toBe(JSON.stringify({ name: 'Ben' }));
    expect(writeText).toHaveBeenCalledWith('https://app.test/api/join?t=abc');
    expect(el.textContent).toContain("Copied Ben's link");

    const off = [...el.querySelectorAll('button')].find((b) => b.textContent === 'Turn off')!;
    await act(async () => fireEvent.click(off));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    await act(async () => fireEvent.click([...el.querySelectorAll('button')].find((b) => b.textContent === 'Tap again to turn off')!));
    await settle();
    expect(calls.find((c) => c.method === 'DELETE')!.url).toBe(`/api/testers/${row.id}`);
  });

  it('formats time spent', () => {
    expect([0, 20_000, 60_000, 59 * 60_000, 60 * 60_000, 125 * 60_000].map(spent)).toEqual(['none', '<1 min', '1 min', '59 min', '1 h', '2 h 5 min']);
  });
});

describe('takeWelcomeParam', () => {
  it("reads the tester's name from the invite redirect and clears it from the address bar", async () => {
    const { takeWelcomeParam } = await import('../../prototype/src/components/Welcome');
    history.replaceState(null, '', '/?welcome=Ankita%20R&x=1');
    expect(takeWelcomeParam()).toBe('Ankita R');
    expect(location.search).toBe('?x=1');
    expect(takeWelcomeParam()).toBeNull();
    history.replaceState(null, '', '/?welcome=1');
    expect(takeWelcomeParam()).toBe('');
  });
});

describe('Companies | Blogs filter (owner, 2026-12-12; set from the glass menu since D1)', () => {
  it('splits the feed into company reports and blogs, and remembers the choice', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    const co = { ...alpha, id: 'co-story', source: { ...alpha.source, publisherSlug: 'figma', publisher: 'Figma Blog' } } as Story;
    const blog = { ...alpha, id: 'blog-story', source: { ...alpha.source, publisherSlug: undefined, publisher: 'Not Boring' } } as Story;
    const el = document.body.appendChild(document.createElement('div'));
    await act(async () => createRoot(el).render(<StoreProvider stories={[co, blog]}><App stories={[co, blog]} /></StoreProvider>));
    const ids = () => [...el.querySelectorAll('.feed-item[data-id]')].map((x) => (x as HTMLElement).dataset.id);
    const pick = async (label: string) => {
      await act(async () => fireEvent.click(el.querySelector('.strip-filter')!));
      await act(async () => fireEvent.click([...document.querySelectorAll('.filter-list button')].find((b) => b.textContent === label)!));
    };
    expect(ids()).toEqual(['co-story', 'blog-story']);
    await pick('Companies');
    expect(ids()).toEqual(['co-story']);
    expect(localStorage.getItem('pmds:lane')).toBe('company');
    await pick('Blogs');
    expect(ids()).toEqual(['blog-story']);
    await pick('Everything');
    expect(ids()).toHaveLength(2);
    expect(localStorage.getItem('pmds:lane')).toBeNull();
  });
});

describe('duckling on the company page (owner, 2026-12-12)', () => {
  it('shows on a company page and saves the note against that company, then returns to it', async () => {
    const posts: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
      if (url === '/api/feedback' && init.method === 'POST') { posts.push(init.body as string); return new Response('{}', { status: 201 }); }
      throw new TypeError('offline');
    }));
    const el = document.body.appendChild(document.createElement('div'));
    await act(async () => createRoot(el).render(<StoreProvider stories={[alpha]}><App stories={[alpha]} /></StoreProvider>));
    await act(async () => fireEvent.click(el.querySelector('.company-chip')!));
    const duck = document.querySelector('.fb-fab.on-page') as HTMLElement;
    expect(duck).not.toBeNull();
    await act(async () => fireEvent.click(duck));
    expect(document.body.textContent).toContain(`the ${alpha.subjects[0]} page`);
    await act(async () => fireEvent.change(document.querySelector('#fb-text')!, { target: { value: 'Explain the ads line better' } }));
    await act(async () => fireEvent.submit(document.querySelector('.fb-form')!));
    await settle();
    expect(JSON.parse(posts[0]!).context).toEqual({ screen: `company:${alpha.subjects[0]}` });
    expect(document.querySelector('.cpage')).not.toBeNull(); // the company page stayed open under the sheet
  });
});
