// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { CostSheet } from '../../prototype/src/components/Sheets';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('cost sheet lines', () => {
  it('shows $0.00 for a spend line the server did not send (an older server without "ask")', async () => {
    const body = { mtd: 1, forecast: 2, cap: 100, byLine: { story: 1.5 }, runs: [] };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })));
    const el = document.body.appendChild(document.createElement('div'));
    await act(async () => createRoot(el).render(<CostSheet onClose={() => {}} />));
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    const row = [...el.querySelectorAll('tr')].find((tr) => tr.textContent?.includes('Ask by voice'));
    expect(row?.textContent).toContain('$0.00');
  });
});
