// @vitest-environment jsdom
// Owner rule 2026-12-13: every added link gets a small button in the ingestion log that lists the stories it led to.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { fireEvent } from '@testing-library/dom';
import { SubmitSheet } from '../../prototype/src/components/Sheets';
import { StoreProvider } from '../../prototype/src/store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const row = (id: string, stories: { id: string; title: string }[]) => ({
  id, url: `https://ex.com/${id}`, rawUrl: `https://ex.com/${id}`, kind: 'article', status: 'ingested', reason: null, commitSha: null, createdAt: '2026-12-13T10:00:00Z', stories,
});

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async (u: string) => {
    if (String(u).includes('/api/submissions')) return new Response(JSON.stringify({ submissions: [row('a', [{ id: 's1', title: 'First story' }, { id: 's2', title: 'Second story' }]), row('b', [])] }));
    return new Response(JSON.stringify({ jobs: [] }));
  }));
});
afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('stories from an added link', () => {
  it('shows a stories button only on links that made stories, lists them on tap, and opens one', async () => {
    const opened: string[] = [];
    const el = document.body.appendChild(document.createElement('div'));
    await act(async () => createRoot(el).render(<StoreProvider stories={[]}><SubmitSheet onClose={() => {}} onOpenStory={(id) => opened.push(id)} /></StoreProvider>));
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    const buttons = [...el.querySelectorAll<HTMLButtonElement>('button.log-stories')];
    expect(buttons).toHaveLength(1);
    expect(buttons[0]!.getAttribute('aria-label')).toBe('Show 2 stories from this link');
    expect(el.textContent).not.toContain('First story');
    await act(async () => { fireEvent.click(buttons[0]!); });
    expect(buttons[0]!.getAttribute('aria-expanded')).toBe('true');
    const rows = [...el.querySelectorAll<HTMLButtonElement>('.log-rows .story-row')];
    expect(rows.map((b) => b.textContent)).toEqual(['First story', 'Second story']);
    await act(async () => { fireEvent.click(rows[1]!); });
    expect(opened).toEqual(['s2']);
  });
});
