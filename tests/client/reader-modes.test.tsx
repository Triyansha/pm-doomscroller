// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import validStory from '../fixtures/stories/valid.json';
import { ReaderSheet, FRAME_FALLBACK_MS } from '../../prototype/src/components/Sheets';
import { StoreProvider } from '../../prototype/src/store';
import { pending } from '../../prototype/src/sync';
import type { Story } from '../../prototype/src/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const base = validStory as unknown as Story;
const story = (source: Partial<Story['source']>): Story => ({ ...base, source: { ...base.source, url: 'https://acme.test/post', publisher: 'Acme', ...source } });
const open = vi.fn();
beforeEach(() => {
  vi.stubGlobal('open', open.mockReturnValue({}));
  localStorage.clear();
});
afterEach(() => {
  document.body.innerHTML = '';
  open.mockReset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function render(s: Story) {
  const el = document.body.appendChild(document.createElement('div'));
  await act(async () => createRoot(el).render(<StoreProvider stories={[s]}><ReaderSheet story={s} onClose={() => {}} /></StoreProvider>));
  await act(async () => {});
  return el;
}
const reply = (status: number, body: unknown = {}) => vi.fn(async (..._a: unknown[]) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
const queued = () => JSON.stringify(pending().map((e) => e.type));
const opened = () => pending().filter((e) => e.type === 'opened_external').length;

describe('reader modes', () => {
  it('reader: renders sanitised html, author, date, paywall tag and a Read on button', async () => {
    const f = reply(200, { title: 'T', author: 'Ann', publisher: 'Acme', date: '2026-11-20T00:00:00.000Z', canonical: 'https://acme.test/post', html: '<p>Body text</p>', paywall: 'partial' });
    vi.stubGlobal('fetch', f);
    const el = await render(story({ embedPolicy: 'reader', author: 'Ann' }));
    expect(String(f.mock.calls[0]![0])).toBe('/api/reader?url=' + encodeURIComponent('https://acme.test/post'));
    expect(el.querySelector('.reader-body')!.innerHTML).toBe('<p>Body text</p>');
    expect(el.textContent).toContain('Ann');
    expect(el.textContent).toContain('Partly paywalled');
    expect(el.textContent).toContain('Read on Acme');
    expect(open).not.toHaveBeenCalled();
  });

  it.each([403, 404, 410])('reader: a %s falls back to a new tab', async (status) => {
    vi.stubGlobal('fetch', reply(status, { error: 'x' }));
    const el = await render(story({ embedPolicy: 'reader' }));
    expect(open).toHaveBeenCalledWith('https://acme.test/post', '_blank');
    expect(el.querySelector('.reader-body')).toBeNull();
    expect(queued()).toContain('opened_external');
  });

  it('external: opens a tab once and records opened_external', async () => {
    vi.stubGlobal('fetch', reply(500));
    const n = opened();
    await render(story({ embedPolicy: 'external' }));
    expect(open).toHaveBeenCalledTimes(1);
    expect(opened()).toBe(n + 1);
  });

  it('external: a blocked popup records the event on the button click instead', async () => {
    open.mockReturnValue(null);
    const n = opened();
    const el = await render(story({ embedPolicy: 'external' }));
    expect(opened()).toBe(n);
    el.querySelector<HTMLAnchorElement>('.reader-blocked a')!.addEventListener('click', (e) => e.preventDefault());
    await act(async () => el.querySelector<HTMLAnchorElement>('.reader-blocked a')!.click());
    expect(opened()).toBe(n + 1);
  });

  it('iframe: shows the open-original fallback after 4 s without load, and has Open original always', async () => {
    vi.useFakeTimers();
    const el = await render(story({ embedPolicy: 'iframe' }));
    expect(el.textContent).toContain('Open original');
    expect(el.querySelector('.reader-slow')).toBeNull();
    await act(async () => void vi.advanceTimersByTime(FRAME_FALLBACK_MS + 10));
    expect(el.querySelector('.reader-slow')).not.toBeNull();
    expect(el.querySelector('iframe')!.getAttribute('sandbox')).toContain('allow-scripts');
  });

  it('iframe: no fallback once load fires', async () => {
    vi.useFakeTimers();
    const el = await render(story({ embedPolicy: 'iframe' }));
    await act(async () => void el.querySelector('iframe')!.dispatchEvent(new Event('load')));
    await act(async () => void vi.advanceTimersByTime(FRAME_FALLBACK_MS + 10));
    expect(el.querySelector('.reader-slow')).toBeNull();
  });
});
