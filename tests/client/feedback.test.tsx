// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { FeedbackButton, FeedbackSheet } from '../../prototype/src/components/Feedback';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => {
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});
const mount = async (node: React.ReactNode) => {
  const el = document.body.appendChild(document.createElement('div'));
  await act(async () => createRoot(el).render(node));
  return el;
};
const type = async (el: HTMLElement, v: string) => {
  const ta = el.querySelector('textarea')!;
  const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
  await act(async () => {
    set.call(ta, v);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const CTX = { screen: 'feed', storyId: 's1', slideId: 'x3', slideIndex: 2, theme: 'ink' };

describe('feedback button and sheet', () => {
  it('the button has an accessible name and hides while a sheet is open', async () => {
    const el = await mount(<FeedbackButton hidden={false} onOpen={() => {}} />);
    expect(el.querySelector('button[aria-label="Send feedback"]')).not.toBeNull();
    const el2 = await mount(<FeedbackButton hidden onOpen={() => {}} />);
    expect(el2.querySelector('button')).toBeNull();
  });
  it('sends the note with its context, then confirms', async () => {
    const f = vi.fn(async () => new Response('{"id":"1"}', { status: 201 }));
    vi.stubGlobal('fetch', f);
    const el = await mount(<FeedbackSheet context={CTX} onClose={() => {}} />);
    expect(el.textContent).toContain('story slide 3');
    await type(el, 'make the chart bigger');
    await act(async () => el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click());
    expect(f).toHaveBeenCalledOnce();
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/feedback');
    expect(JSON.parse(init.body as string)).toEqual({ text: 'make the chart bigger', context: CTX });
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Got it');
    expect(localStorage.getItem('pmds-feedback-draft')).toBeNull();
  });
  it('keeps the draft and shows an error when sending fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    const el = await mount(<FeedbackSheet context={CTX} onClose={() => {}} />);
    await type(el, 'offline note');
    await act(async () => el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click());
    expect(el.querySelector('[role="alert"]')).not.toBeNull();
    expect(localStorage.getItem('pmds-feedback-draft')).toBe('offline note');
    expect(el.querySelector('textarea')!.value).toBe('offline note');
  });
  it('Send is disabled for an empty note', async () => {
    const el = await mount(<FeedbackSheet context={CTX} onClose={() => {}} />);
    expect(el.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
  });
});
