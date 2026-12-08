// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { StaleBanner } from '../../prototype/src/components/StaleBanner';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const MSG = "The 8 a.m. run hasn't finished. Last good run: yesterday 6 p.m.";
afterEach(() => {
  document.body.innerHTML = '';
  sessionStorage.clear();
});

describe('StaleBanner', () => {
  it('renders a status line and can be dismissed for the session', async () => {
    const el = document.body.appendChild(document.createElement('div'));
    const root = createRoot(el);
    await act(async () => root.render(<StaleBanner message={MSG} />));
    expect(el.querySelector('[role="status"]')?.textContent).toContain(MSG);
    await act(async () => el.querySelector<HTMLButtonElement>('button[aria-label="Dismiss"]')!.click());
    expect(el.querySelector('[role="status"]')).toBeNull();
    // a re-mount in the same session stays dismissed
    const el2 = document.body.appendChild(document.createElement('div'));
    await act(async () => createRoot(el2).render(<StaleBanner message={MSG} />));
    expect(el2.querySelector('[role="status"]')).toBeNull();
  });
});
