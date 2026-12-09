// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import validStory from '../fixtures/stories/valid.json';
import { ProfileSheet } from '../../prototype/src/components/Sheets';
import { StoreProvider, useStore } from '../../prototype/src/store';
import type { Story } from '../../prototype/src/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const story = validStory as unknown as Story;
let rec: ReturnType<typeof useStore>['record'];
const Probe = () => ((rec = useStore().record), null);
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
});
afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('Profile Time block', () => {
  it("profile shows today's minutes from dwell events", async () => {
    const el = document.body.appendChild(document.createElement('div'));
    await act(async () => createRoot(el).render(<StoreProvider stories={[story]}><Probe /><ProfileSheet stories={[story]} onClose={() => {}} onOpenStory={() => {}} /></StoreProvider>));
    const start = new Date().toISOString();
    await act(async () => rec('dwell', { ts: start, payload: { ms: 6 * 60_000 } }));
    const t = el.querySelector('section[aria-labelledby="time-h"]')!;
    expect(t.querySelector('.prof-stat strong')!.textContent).toBe('6');
    expect(t.textContent).toContain('min today');
    // accessible table equivalent: 7 rows, today's row has the minutes
    const rows = [...t.querySelectorAll('table tbody tr')];
    expect(rows).toHaveLength(7);
    expect(rows[6]!.querySelector('td')!.textContent).toBe('6');
    expect(t.querySelectorAll('svg rect')).toHaveLength(7);
  });
});

describe('Profile personalisation', () => {
  it('shows the rank reason, per-skill finished count with call accuracy, and Slide n of N', async () => {
    const el = document.body.appendChild(document.createElement('div'));
    await act(async () => createRoot(el).render(<StoreProvider stories={[story]}><Probe /><ProfileSheet stories={[story]} onClose={() => {}} onOpenStory={() => {}} /></StoreProvider>));
    expect(el.querySelector('.rank-reason')!.textContent).toMatch(/newest|expect more/);
    expect(el.textContent).toContain('0 cases, no calls yet');
    expect(el.textContent).toContain('Your weekly numbers need a connection.'); // fetch is stubbed offline
    await act(async () => rec('slide_done', { storyId: story.id, slideId: story.slides[0]!.id, payload: { idx: 0 } }));
    expect(el.textContent).toContain(`Slide 1 of ${story.slides.length}`);
  });
});
