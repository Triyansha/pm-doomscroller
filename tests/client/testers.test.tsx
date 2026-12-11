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

async function renderApp(role: 'owner' | 'tester') {
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
  const el = document.body.appendChild(document.createElement('div'));
  await act(async () => createRoot(el).render(<StoreProvider stories={[alpha]}><App stories={[alpha]} role={role} /></StoreProvider>));
  return el;
}

describe('tester view', () => {
  it('a tester has no add button, and their profile has no spending or testers link', async () => {
    const el = await renderApp('tester');
    expect(el.querySelector('[aria-label="Add an article or publication"]')).toBeNull();
    await act(async () => fireEvent.click(el.querySelector('.bar-stat.xp')!));
    expect(document.body.textContent).not.toContain('Spending this month');
    expect(document.body.textContent).not.toContain('Beta testers');
  });

  it('the owner keeps the add button and gets a Beta testers link in the profile', async () => {
    const el = await renderApp('owner');
    expect(el.querySelector('[aria-label="Add an article or publication"]')).not.toBeNull();
    await act(async () => fireEvent.click(el.querySelector('.bar-stat.xp')!));
    expect(document.body.textContent).toContain('Spending this month');
    expect(document.body.textContent).toContain('Beta testers');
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
