// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import validStory from '../fixtures/stories/valid.json';
import { ReaderSheet } from '../../prototype/src/components/Sheets';
import { Cite } from '../../prototype/src/components/Slides';
import { sourceHref } from '../../prototype/src/source-url';
import { StoreProvider } from '../../prototype/src/store';
import type { Story } from '../../prototype/src/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
beforeEach(() => {
  vi.stubGlobal('open', vi.fn(() => ({})));
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

const HASH = 'a'.repeat(64);
const base = validStory as unknown as Story;
const withSource = (source: Partial<Story['source']>): Story => ({ ...base, source: { ...base.source, ...source } });

async function render(node: React.ReactNode) {
  const el = document.body.appendChild(document.createElement('div'));
  await act(async () => createRoot(el).render(<StoreProvider stories={[base]}>{node}</StoreProvider>));
  return el;
}

describe('stories whose source was deleted or is a private route', () => {
  it('an empty source url renders without throwing and shows "Source deleted", with no link', async () => {
    const story = withSource({ url: '', publisher: 'Your PDF (source deleted)', embedPolicy: 'external' });
    const el = await render(<ReaderSheet story={story} onClose={() => {}} />);
    expect(el.textContent).toContain('Source deleted');
    expect(el.querySelector('a')).toBeNull();
    expect(el.querySelector('iframe')).toBeNull();
  });

  it('an empty source url with an iframe policy still shows "Source deleted"', async () => {
    const el = await render(<ReaderSheet story={withSource({ url: '', embedPolicy: 'iframe' })} onClose={() => {}} />);
    expect(el.textContent).toContain('Source deleted');
    expect(el.querySelector('iframe')).toBeNull();
  });

  it('a relative /api/pdf/<hash>/file url resolves against this origin and is framed without a sandbox', async () => {
    const route = `/api/pdf/${HASH}/file`;
    expect(sourceHref(route)).toBe(`${location.origin}${route}`);
    const el = await render(<ReaderSheet story={withSource({ url: route, publisher: 'Your PDF', embedPolicy: 'iframe' })} onClose={() => {}} />);
    const frame = el.querySelector('iframe')!;
    expect(frame.getAttribute('src')).toBe(`${location.origin}${route}`);
    expect(frame.hasAttribute('sandbox')).toBe(false);
    expect(el.querySelector('a.pill')!.getAttribute('href')).toBe(`${location.origin}${route}`);
  });

  it('a relative url with an external policy renders the host instead of throwing', async () => {
    const el = await render(<ReaderSheet story={withSource({ url: `/api/pdf/${HASH}/file`, embedPolicy: 'external' })} onClose={() => {}} />);
    expect(el.textContent).toContain(`Read on ${location.hostname}`);
  });

  it('Cite is a plain label when the url is empty, a link otherwise', async () => {
    const el = await render(<Cite cite={{ label: 'Your PDF', url: '' }} />);
    expect(el.querySelector('a')).toBeNull();
    expect(el.textContent).toBe('Your PDF');
    const el2 = await render(<Cite cite={{ label: 'Acme', url: `/api/pdf/${HASH}/file` }} />);
    expect(el2.querySelector('a')!.getAttribute('href')).toBe(`${location.origin}/api/pdf/${HASH}/file`);
  });
});
