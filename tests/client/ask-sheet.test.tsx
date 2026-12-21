// @vitest-environment jsdom
// Ask by voice (research/voice-ask-plan.md, Task 6): the owner's mic in the strip and the ask sheet.
// Testers and the audit mode never see it; dictation is the browser's own and falls back to a text box;
// a match opens the story; a new topic becomes an ask job the sheet polls until its quick story is ready.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { fireEvent } from '@testing-library/dom';
import validStory from '../fixtures/stories/valid.json';
import App from '../../prototype/src/App';
import { StoreProvider } from '../../prototype/src/store';
import { dictationSupported } from '../../prototype/src/ask';
import type { Story } from '../../prototype/src/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const alpha = validStory as unknown as Story;
const titled = (id: string, h: string, date = '2026-11-01', extra: Partial<Story> = {}) =>
  ({ ...alpha, id, ...extra, source: { ...alpha.source, date }, slides: [{ ...alpha.slides[0]!, h }, ...alpha.slides.slice(1)] }) as Story;
const older = titled('older-story', 'Figma ships branching', '2026-10-01');
const newer = titled('newer-story', 'Netflix drops the ad tier', '2026-11-20');

type Body = unknown;
type Handler = (url: string, init: RequestInit) => Body | { status: number; body: Body };
let calls: { url: string; method: string; body?: string }[] = [];
let scrolls: number[] = [];

function mockFetch(handler: Handler) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? 'GET';
      calls.push({ url, method, body: typeof init.body === 'string' ? init.body : undefined });
      const out = handler(url, { ...init, method });
      if (out === undefined) throw new TypeError('offline');
      const r = out && typeof out === 'object' && 'status' in out && 'body' in out ? (out as { status: number; body: Body }) : { status: 200, body: out };
      return { ok: r.status < 400, status: r.status, headers: new Headers({ 'content-type': 'application/json' }), json: async () => r.body } as unknown as Response;
    }),
  );
}

beforeEach(() => {
  localStorage.clear();
  calls = [];
  scrolls = [];
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} unobserve() {} });
  // the store's big toast checks reduced motion (no confetti here)
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} }));
  // each feed item sits 1000 px below the one before it, so a jump to a story is a scroll to its index * 1000
  Object.defineProperty(HTMLElement.prototype, 'offsetTop', {
    configurable: true,
    get(this: HTMLElement) {
      return this.classList.contains('feed-item') && this.parentElement ? [...this.parentElement.children].indexOf(this) * 1000 : 0;
    },
  });
  Element.prototype.scrollTo = function (o?: ScrollToOptions | number) {
    if (typeof o === 'object' && typeof o.top === 'number') scrolls.push(o.top);
  } as never;
});
afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (HTMLElement.prototype as { offsetTop?: number }).offsetTop;
  delete (window as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
});

async function renderApp(o: { role?: 'owner' | 'tester'; audit?: boolean; stories?: Story[] } = {}) {
  const stories = o.stories ?? [older, newer];
  const el = document.body.appendChild(document.createElement('div'));
  await act(async () => createRoot(el).render(<StoreProvider stories={stories}><App stories={stories} role={o.role ?? 'owner'} audit={o.audit} /></StoreProvider>));
  await flush();
  return el;
}
const flush = () => act(async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
  if (vi.isFakeTimers()) await vi.advanceTimersByTimeAsync(0);
  else await new Promise((r) => setTimeout(r, 0));
});
const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const mic = () => document.querySelector<HTMLButtonElement>('.strip button[aria-label="Ask for a story"]');
const sheet = () => document.querySelector('[role="dialog"][aria-label="Ask for a story"]');
const box = () => sheet()?.querySelector<HTMLInputElement>('input[type="text"], textarea') ?? null;
const buttonNamed = (name: RegExp) => [...(sheet()?.querySelectorAll('button') ?? [])].find((b) => name.test(b.textContent ?? '') || name.test(b.getAttribute('aria-label') ?? ''));
const feedIndex = (id: string) => [...document.querySelectorAll('#feed > .feed-item')].findIndex((x) => (x as HTMLElement).dataset.id === id);
const toasts = () => document.querySelector('.toasts')!.textContent ?? '';

async function ask(q: string) {
  await act(async () => fireEvent.click(mic()!));
  await flush();
  await act(async () => fireEvent.change(box()!, { target: { value: q } }));
  await act(async () => fireEvent.submit(box()!.closest('form')!));
  await flush();
}

const feedOnly = (extra: Handler = () => undefined): Handler => (url, init) => {
  if (url.startsWith('/api/feed')) return { stories: [] };
  if (url === '/api/ask' && init.method === 'GET') return { job: null };
  return extra(url, init);
};

describe('the mic', { timeout: 20_000 }, () => {
  it('testers see no mic', async () => {
    mockFetch(feedOnly());
    await renderApp({ role: 'tester' });
    expect(document.querySelector('.strip')).not.toBeNull();
    expect(mic()).toBeNull();
  });

  it('the audit mode shows no mic', async () => {
    mockFetch(feedOnly());
    await renderApp({ audit: true });
    expect(mic()).toBeNull();
  });

  it('owner sees the mic and the sheet opens', async () => {
    mockFetch(feedOnly());
    await renderApp();
    const m = mic()!;
    expect(m).not.toBeNull();
    // left of the menu button
    expect(m.nextElementSibling?.classList.contains('strip-menu')).toBe(true);
    await act(async () => fireEvent.click(m));
    await flush();
    expect(sheet()).not.toBeNull();
    expect(sheet()!.textContent).toContain('Say a topic or a headline');
    // it looks for a job still running from before (a reload)
    expect(calls.some((c) => c.url === '/api/ask' && c.method === 'GET')).toBe(true);
  });
});

describe('dictation', { timeout: 20_000 }, () => {
  it('no dictation → text box only', async () => {
    expect(dictationSupported()).toBe(false);
    mockFetch(feedOnly());
    await renderApp();
    await act(async () => fireEvent.click(mic()!));
    await flush();
    expect(box()).not.toBeNull();
    expect(buttonNamed(/listen|speak/i)).toBeUndefined();
    expect(sheet()!.querySelector('[role="alert"]')).toBeNull();
    expect(sheet()!.textContent).not.toMatch(/error|not supported|microphone/i);
  });

  it('with dictation, the words show live as they are heard', async () => {
    const recs: FakeRec[] = [];
    class FakeRec {
      interimResults = false;
      lang = '';
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start = vi.fn();
      stop = vi.fn(() => this.onend?.());
      abort = vi.fn();
      constructor() {
        recs.push(this);
      }
    }
    (window as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition = FakeRec;
    expect(dictationSupported()).toBe(true);
    mockFetch(feedOnly());
    await renderApp();
    await act(async () => fireEvent.click(mic()!));
    await flush();
    const rec = recs[0]!;
    expect(rec.interimResults).toBe(true);
    expect(rec.start).toHaveBeenCalled();
    const result = (t: string) => Object.assign([{ transcript: t }], { isFinal: false });
    await act(async () => rec.onresult!({ resultIndex: 0, results: [result('nvidia china')] }));
    expect(box()!.value).toBe('nvidia china');
    await act(async () => rec.onresult!({ resultIndex: 0, results: [result('nvidia china'), result(' export halt')] }));
    expect(box()!.value).toBe('nvidia china export halt');
  });

  it('permission denied → text box only, no error', async () => {
    const recs: { onerror: ((e: unknown) => void) | null; onend: (() => void) | null }[] = [];
    (window as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition = class {
      interimResults = false;
      onresult = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {}
      stop() {}
      abort() {}
      constructor() {
        recs.push(this);
      }
    };
    mockFetch(feedOnly());
    await renderApp();
    await act(async () => fireEvent.click(mic()!));
    await flush();
    await act(async () => {
      recs[0]!.onerror!({ error: 'not-allowed' });
      recs[0]!.onend?.();
    });
    expect(box()).not.toBeNull();
    expect(buttonNamed(/listen|speak/i)).toBeUndefined();
    expect(sheet()!.textContent).not.toMatch(/error|not-allowed|denied/i);
  });
});

describe('asking', { timeout: 20_000 }, () => {
  it('a match opens the story, the others listed under it', async () => {
    mockFetch(feedOnly((url, init) => (url === '/api/ask' && init.method === 'POST' ? { match: ['older-story', 'newer-story'] } : undefined)));
    await renderApp();
    await ask('figma branching');
    const post = calls.find((c) => c.url === '/api/ask' && c.method === 'POST')!;
    expect(JSON.parse(post.body!)).toEqual({ q: 'figma branching' });
    expect(scrolls).toContain(feedIndex('older-story') * 1000);
    expect(feedIndex('older-story')).toBeGreaterThan(0);
    expect(sheet()!.textContent).toContain('Figma ships branching');
    expect(sheet()!.textContent).toContain('Also about this:');
    const also = buttonNamed(/Netflix drops the ad tier/)!;
    scrolls = [];
    await act(async () => fireEvent.click(also));
    expect(scrolls).toContain(feedIndex('newer-story') * 1000);
    expect(sheet()).toBeNull();
  });

  it('one match opens the story and closes the sheet', async () => {
    mockFetch(feedOnly((url, init) => (url === '/api/ask' && init.method === 'POST' ? { match: ['older-story'] } : undefined)));
    await renderApp();
    await ask('figma branching');
    expect(scrolls).toContain(feedIndex('older-story') * 1000);
    expect(sheet()).toBeNull();
  });

  it('a job polls until ready and opens the story', async () => {
    vi.useFakeTimers();
    const askStory = titled('ask-0001', 'Nvidia halts China chip sales', '2026-11-10', { private: true } as Partial<Story>);
    const steps = [
      { job: { id: 'j1', status: 'writing', article: { url: 'https://news.example/nvidia', title: 'Nvidia halts China sales', publisher: 'Reuters' } } },
      { job: { id: 'j1', status: 'ready', storyId: 'ask-0001', article: { url: 'https://news.example/nvidia', title: 'Nvidia halts China sales', publisher: 'Reuters' } } },
    ];
    let ready = false;
    mockFetch((url, init) => {
      if (url.startsWith('/api/feed')) return { stories: ready ? [askStory] : [] };
      if (url === '/api/ask' && init.method === 'GET') return { job: null };
      if (url === '/api/ask' && init.method === 'POST') return { job: { id: 'j1', status: 'finding' } };
      if (url === '/api/ask/j1/step') {
        const s = steps.shift()!;
        if (s.job.status === 'ready') ready = true;
        return s;
      }
      return undefined;
    });
    await renderApp();
    await act(async () => fireEvent.click(mic()!));
    await tick(0);
    await act(async () => fireEvent.change(box()!, { target: { value: 'nvidia china' } }));
    await act(async () => fireEvent.submit(box()!.closest('form')!));
    await tick(0);
    expect(calls.filter((c) => c.url === '/api/ask/j1/step')).toHaveLength(0);
    await tick(3000);
    expect(calls.filter((c) => c.url === '/api/ask/j1/step')).toHaveLength(1);
    expect(sheet()!.textContent).toContain('Found: Nvidia halts China sales — Reuters');
    expect(sheet()!.textContent).toContain('Writing a quick version…');
    await tick(3000);
    expect(calls.filter((c) => c.url === '/api/ask/j1/step')).toHaveLength(2);
    await tick(0);
    expect(feedIndex('ask-0001')).toBeGreaterThanOrEqual(0);
    expect(scrolls).toContain(feedIndex('ask-0001') * 1000);
    expect(sheet()).toBeNull();
    expect(toasts()).toContain('Quick version; the full story comes with the next run');
    expect(toasts()).not.toContain('New story from your PDF');
    // no more polling once it is ready
    await tick(9000);
    expect(calls.filter((c) => c.url === '/api/ask/j1/step')).toHaveLength(2);
  });

  it('a ready job whose story is gone says so and keeps the sheet open', async () => {
    mockFetch(feedOnly((url, init) => {
      if (url === '/api/ask' && init.method === 'POST') return { job: { id: 'j2', status: 'ready', storyId: 'ask-gone' } };
      return undefined;
    }));
    await renderApp();
    await ask('something old');
    expect(sheet()).not.toBeNull();
    expect(sheet()!.textContent).toContain('That quick version was replaced by the full story');
  });

  it('a failed job shows the reason, the article link and Try other words', async () => {
    mockFetch(feedOnly((url, init) => {
      if (url === '/api/ask' && init.method === 'POST')
        return { job: { id: 'j3', status: 'failed', reason: 'The story did not pass the checks twice.', article: { url: 'https://news.example/a', title: 'A thing', publisher: 'AP' } } };
      return undefined;
    }));
    await renderApp();
    await ask('a thing');
    expect(sheet()!.textContent).toContain('The story did not pass the checks twice.');
    const link = sheet()!.querySelector<HTMLAnchorElement>('a[href="https://news.example/a"]')!;
    expect(link).not.toBeNull();
    expect(link.rel).toContain('noopener');
    await act(async () => fireEvent.click(buttonNamed(/Try other words/)!));
    expect(sheet()!.textContent).toContain('Say a topic or a headline');
    expect(box()).not.toBeNull();
  });

  it('a refusal (daily limit) shows the server text', async () => {
    mockFetch(feedOnly((url, init) => (url === '/api/ask' && init.method === 'POST' ? { status: 429, body: { error: '10 new topics today already; try tomorrow' } } : undefined)));
    await renderApp();
    await ask('one more');
    expect(sheet()!.textContent).toContain('10 new topics today already; try tomorrow');
  });

  it('resumes a job still running when the sheet opens', async () => {
    vi.useFakeTimers();
    mockFetch((url, init) => {
      if (url.startsWith('/api/feed')) return { stories: [] };
      if (url === '/api/ask' && init.method === 'GET') return { job: { id: 'j4', status: 'finding' } };
      if (url === '/api/ask/j4/step') return { job: { id: 'j4', status: 'writing', article: { url: 'https://x.example/', title: 'X news', publisher: 'X' } } };
      return undefined;
    });
    await renderApp();
    await act(async () => fireEvent.click(mic()!));
    await tick(0);
    await tick(3000);
    expect(calls.some((c) => c.url === '/api/ask/j4/step')).toBe(true);
    expect(sheet()!.textContent).toContain('Found: X news — X');
  });
});

describe('the job after the sheet closes', { timeout: 20_000 }, () => {
  const close = () => act(async () => fireEvent.click(sheet()!.querySelector('button[aria-label="Close"]')!));
  const steps = () => calls.filter((c) => c.url === '/api/ask/j5/step').length;

  it('keeps stepping after the sheet closes, toasts when ready without moving the feed, and the sheet offers Open it', async () => {
    vi.useFakeTimers();
    const askStory = titled('ask-0005', 'Nvidia halts China chip sales', '2026-11-10', { private: true } as Partial<Story>);
    const queue = [{ id: 'j5', status: 'writing' }, { id: 'j5', status: 'ready', storyId: 'ask-0005' }];
    let ready = false;
    mockFetch((url, init) => {
      if (url.startsWith('/api/feed')) return { stories: ready ? [askStory] : [] };
      if (url === '/api/ask' && init.method === 'GET') return { job: null };
      if (url === '/api/ask' && init.method === 'POST') return { job: { id: 'j5', status: 'finding' } };
      if (url === '/api/ask/j5/step') {
        const j = queue.shift()!;
        if (j.status === 'ready') ready = true;
        return { job: j };
      }
      return undefined;
    });
    await renderApp();
    await act(async () => fireEvent.click(mic()!));
    await tick(0);
    await act(async () => fireEvent.change(box()!, { target: { value: 'nvidia china' } }));
    await act(async () => fireEvent.submit(box()!.closest('form')!));
    await tick(0);
    await close();
    expect(sheet()).toBeNull();
    scrolls = [];
    await tick(3000);
    expect(steps()).toBe(1);
    await tick(3000);
    expect(steps()).toBe(2);
    await tick(0);
    expect(feedIndex('ask-0005')).toBeGreaterThanOrEqual(0);
    expect(toasts()).toContain('Your quick story is ready: Nvidia halts China chip sales');
    expect(toasts()).not.toContain('New story from your PDF');
    // no jump to it while you are reading something else
    expect(scrolls.filter((t) => t > 0)).toEqual([]);
    // stepping stops at ready
    await tick(9000);
    expect(steps()).toBe(2);
    // the sheet shows it with Open it, which opens it
    await act(async () => fireEvent.click(mic()!));
    await tick(0);
    expect(sheet()!.textContent).toContain('Your quick story is ready: Nvidia halts China chip sales');
    await act(async () => fireEvent.click(buttonNamed(/^Open it$/)!));
    await tick(0);
    expect(scrolls).toContain(feedIndex('ask-0005') * 1000);
    expect(sheet()).toBeNull();
  });

  it('a failure while the sheet is closed is a toast, and the sheet shows why', async () => {
    vi.useFakeTimers();
    mockFetch((url, init) => {
      if (url.startsWith('/api/feed')) return { stories: [] };
      if (url === '/api/ask' && init.method === 'GET') return { job: null };
      if (url === '/api/ask' && init.method === 'POST') return { job: { id: 'j5', status: 'finding' } };
      if (url === '/api/ask/j5/step') return { job: { id: 'j5', status: 'failed', reason: "Couldn't find a solid article on that." } };
      return undefined;
    });
    await renderApp();
    await act(async () => fireEvent.click(mic()!));
    await tick(0);
    await act(async () => fireEvent.change(box()!, { target: { value: 'something obscure' } }));
    await act(async () => fireEvent.submit(box()!.closest('form')!));
    await tick(0);
    await close();
    await tick(3000);
    await tick(0);
    expect(toasts()).toContain("Couldn't make that story; open the mic to see why");
    await tick(9000);
    expect(steps()).toBe(1);
    await act(async () => fireEvent.click(mic()!));
    await tick(0);
    expect(sheet()!.textContent).toContain("Couldn't find a solid article on that.");
  });

  it('a job running at load is stepped without opening the sheet', async () => {
    vi.useFakeTimers();
    mockFetch((url, init) => {
      if (url.startsWith('/api/feed')) return { stories: [] };
      if (url === '/api/ask' && init.method === 'GET') return { job: { id: 'j5', status: 'writing' } };
      if (url === '/api/ask/j5/step') return { job: { id: 'j5', status: 'writing' } };
      return undefined;
    });
    await renderApp();
    await tick(3000);
    expect(steps()).toBe(1);
  });

  it('testers never ask the server about a job', async () => {
    mockFetch(feedOnly());
    await renderApp({ role: 'tester' });
    expect(calls.some((c) => c.url.startsWith('/api/ask'))).toBe(false);
  });

  it('the audit mode never asks the server about a job', async () => {
    mockFetch(feedOnly());
    await renderApp({ audit: true });
    expect(calls.some((c) => c.url.startsWith('/api/ask'))).toBe(false);
  });
});

describe('small things', { timeout: 20_000 }, () => {
  it('typing while listening is not overwritten by a late speech result', async () => {
    const recs: { onresult: ((e: unknown) => void) | null; abort: () => void }[] = [];
    (window as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition = class {
      interimResults = false;
      onresult: ((e: unknown) => void) | null = null;
      onerror = null;
      onend = null;
      start() {}
      stop() {}
      abort = vi.fn();
      constructor() {
        recs.push(this);
      }
    };
    mockFetch(feedOnly());
    await renderApp();
    await act(async () => fireEvent.click(mic()!));
    await flush();
    const rec = recs[0]!;
    await act(async () => rec.onresult!({ results: [Object.assign([{ transcript: 'nvidia' }], { isFinal: false })] }));
    await act(async () => fireEvent.change(box()!, { target: { value: 'nvidia export rules' } }));
    expect(rec.abort).toHaveBeenCalled();
    await act(async () => rec.onresult!({ results: [Object.assign([{ transcript: 'nvidia china' }], { isFinal: true })] }));
    expect(box()!.value).toBe('nvidia export rules');
  });

  it('"Also about this:" shows only when one of the other matches is in the feed', async () => {
    mockFetch(feedOnly((url, init) => (url === '/api/ask' && init.method === 'POST' ? { match: ['older-story', 'not-loaded'] } : undefined)));
    await renderApp();
    await ask('figma branching');
    expect(scrolls).toContain(feedIndex('older-story') * 1000);
    expect(sheet()?.textContent ?? '').not.toContain('Also about this:');
  });
});

describe('final review fixes', { timeout: 20_000 }, () => {
  const close = () => act(async () => fireEvent.click(sheet()!.querySelector('button[aria-label="Close"]')!));
  const stepsOf = (id: string) => calls.filter((c) => c.url === `/api/ask/${id}/step`).length;
  async function typeAndSend(q: string) {
    await act(async () => fireEvent.click(mic()!));
    await tick(0);
    await act(async () => fireEvent.change(box()!, { target: { value: q } }));
    await act(async () => fireEvent.submit(box()!.closest('form')!));
    await tick(0);
  }

  it('stops stepping after 5 errors in a row, says so, and starts again when the sheet opens', async () => {
    vi.useFakeTimers();
    let down = true;
    mockFetch((url, init) => {
      if (url.startsWith('/api/feed')) return { stories: [] };
      if (url === '/api/ask' && init.method === 'GET') return { job: null };
      if (url === '/api/ask' && init.method === 'POST') return { job: { id: 'j6', status: 'finding' } };
      if (url === '/api/ask/j6/step') return down ? { status: 500, body: { error: 'step failed; try again' } } : { job: { id: 'j6', status: 'writing' } };
      return undefined;
    });
    await renderApp();
    await typeAndSend('nvidia china');
    for (let i = 0; i < 5; i++) await tick(3000);
    expect(stepsOf('j6')).toBe(5);
    expect(sheet()!.textContent).toContain("Couldn't reach the server; open the mic to try again");
    await tick(15000);
    expect(stepsOf('j6')).toBe(5);
    await close();
    down = false;
    await act(async () => fireEvent.click(mic()!));
    await tick(0);
    await tick(3000);
    expect(stepsOf('j6')).toBe(6);
    expect(sheet()!.textContent).not.toContain("Couldn't reach the server");
  });

  it('closing the sheet while "Looking…" still follows the job', async () => {
    vi.useFakeTimers();
    let release!: (v: unknown) => void;
    const pending = new Promise((r) => (release = r));
    mockFetch((url, init) => {
      if (url.startsWith('/api/feed')) return { stories: [] };
      if (url === '/api/ask' && init.method === 'GET') return { job: null };
      if (url === '/api/ask' && init.method === 'POST') return pending;
      if (url === '/api/ask/j7/step') return { job: { id: 'j7', status: 'writing' } };
      return undefined;
    });
    await renderApp();
    await typeAndSend('nvidia china');
    expect(sheet()!.textContent).toContain('Looking in your stories…');
    await close();
    await act(async () => release({ job: { id: 'j7', status: 'finding' } }));
    await tick(0);
    await tick(3000);
    expect(stepsOf('j7')).toBe(1);
  });

  it('a ready job with no story id says something went wrong, not "replaced"', async () => {
    mockFetch(feedOnly((url, init) => (url === '/api/ask' && init.method === 'POST' ? { job: { id: 'j8', status: 'ready' } } : undefined)));
    await renderApp();
    await ask('something');
    expect(sheet()!.textContent).toContain('Something went wrong opening that story');
    expect(sheet()!.textContent).not.toContain('replaced');
  });

  it('a ready job whose existing (not ask-) story is missing says something went wrong', async () => {
    mockFetch(feedOnly((url, init) => (url === '/api/ask' && init.method === 'POST' ? { job: { id: 'j9', status: 'ready', storyId: 'have-it' } } : undefined)));
    await renderApp();
    await ask('something');
    expect(sheet()!.textContent).toContain('Something went wrong opening that story');
    expect(sheet()!.textContent).not.toContain('replaced');
  });
});
