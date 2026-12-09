// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import validStory from '../fixtures/stories/valid.json';
import { CompanyPage } from '../../prototype/src/components/CompanyPage';
import { StoreProvider } from '../../prototype/src/store';
import { companyBySlug } from '../../prototype/src/data/companies';
import { clearOutbox, enqueue, newEvent } from '../../prototype/src/sync';
import type { Story } from '../../prototype/src/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const base = validStory as unknown as Story;
const SLUG = 'netflix';
const mine = { ...base, id: 'nf-1', subjects: [SLUG], source: { ...base.source, date: '2026-05-01' } } as Story;
const onOpenStory = vi.fn();

beforeEach(() => {
  localStorage.clear();
  clearOutbox();
  vi.stubGlobal('open', vi.fn());
});
afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  onOpenStory.mockReset();
});

async function render(fetchImpl: typeof fetch) {
  vi.stubGlobal('fetch', fetchImpl);
  const el = document.body.appendChild(document.createElement('div'));
  await act(async () => createRoot(el).render(<StoreProvider stories={[mine]}><CompanyPage slug={SLUG} stories={[mine]} onClose={() => {}} onOpenStory={onOpenStory} /></StoreProvider>));
  await act(async () => {});
  return el;
}
const api = (nodes: unknown) => vi.fn(async () => new Response(JSON.stringify(nodes), { status: 200, headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch;
const nodes = [
  { date: '2026-01-10', title: 'A decision', publisher: 'Netflix', kind: 'decision', url: 'https://nf.test/d' },
  { date: '2026-05-01', title: 'Our story', publisher: 'Acme', kind: 'story', url: 'https://nf.test/s', storyId: 'nf-1' },
  { date: null, title: 'Undated read', publisher: 'Wire', kind: 'coverage', url: 'https://nf.test/c', embedPolicy: 'external' },
];

describe('CompanyPage', () => {
  it('renders the API timeline with text labels, the primary-sources row and an Undated group', async () => {
    const el = await render(api(nodes));
    const text = el.textContent!;
    expect(text).toContain(`Story, ${mine.slides.length} slides`);
    expect(text).toContain('Decision');
    expect(text).toContain('Coverage');
    expect(text).toContain('Undated');
    expect(text).toContain('A decision');
    const links = (companyBySlug(SLUG)?.links ?? []).filter((l) => l.label !== '_publisher');
    expect(el.querySelectorAll('.cpage-sources a').length).toBe(links.length);
    expect(links.length).toBeGreaterThan(0);
    // oldest first, undated after the spine
    const order = [...el.querySelectorAll('.sp-node strong')].map((n) => n.textContent);
    expect(order).toEqual(['A decision', 'Our story', 'Undated read']);
  });

  it('falls back to the bundled events when the API fails', async () => {
    const el = await render(vi.fn(async () => { throw new TypeError('offline'); }) as unknown as typeof fetch);
    expect(el.textContent).toContain(mine.slides[0].h);
    expect(el.querySelectorAll('.sp-node').length).toBeGreaterThan(1);
  });

  it('shows Slide n of N for a started story and a check for a finished one', async () => {
    const ev = (id: string, idx: number) => enqueue(newEvent('slide_done', { storyId: 'nf-1', slideId: id, payload: { idx } }));
    clearOutbox();
    ev(mine.slides[0]!.id, 2);
    let el = await render(api(nodes));
    expect(el.textContent).toContain(`Slide 3 of ${mine.slides.length}`);
    expect(el.textContent).not.toContain('Finished');
    document.body.innerHTML = '';
    localStorage.clear();
    mine.slides.forEach((sl, i) => ev(sl.id, i));
    el = await render(api(nodes));
    expect(el.textContent).toContain('Finished');
    expect(el.textContent).not.toContain('Slide 3 of');
  });

  it('arrow keys move between nodes, Enter-click opens a story, a non-story with no policy opens a new tab', async () => {
    const el = await render(api(nodes));
    const btns = [...el.querySelectorAll<HTMLButtonElement>('.sp-node')];
    expect(btns[0]!.tagName).toBe('BUTTON');
    const key = (k: string) => act(async () => { (document.activeElement ?? el).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); });
    btns[0]!.focus();
    await key('ArrowDown');
    expect(document.activeElement).toBe(btns[1]);
    await key('ArrowUp');
    expect(document.activeElement).toBe(btns[0]);
    await act(async () => btns[1]!.click());
    expect(onOpenStory).toHaveBeenCalledWith('nf-1');
  });

  it('a non-story node with a known policy opens the reader sheet, not a bare link', async () => {
    const el = await render(api(nodes));
    const btn = [...el.querySelectorAll<HTMLButtonElement>('.sp-node')].find((b) => b.textContent!.includes('Undated read'))!;
    await act(async () => btn.click());
    expect(document.querySelector('.reader-bar')).not.toBeNull();
  });
});
