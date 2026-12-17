// Which version of a story the reader is on (owner, 2026-12-16): the short one (at most 10 slides,
// story.short) or the deep dive (story.slides). Stories open short by default when they have one.
// Kept per story in this browser; a mounted StoryView follows changes through the 'pmds-depth' event.
export type Depth = 'short' | 'deep';
const KEY = 'pmds-depth';
const EVENT = 'pmds-depth';

function load(): Record<string, Depth> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') as Record<string, Depth>;
  } catch {
    return {};
  }
}

export function getDepth(storyId: string): Depth {
  return load()[storyId] === 'deep' ? 'deep' : 'short';
}

export function setDepth(storyId: string, d: Depth): void {
  const all = load();
  if (d === 'short') delete all[storyId];
  else all[storyId] = d;
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage blocked: the choice lasts for this view only */
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { storyId, depth: d } }));
}

export function onDepth(fn: (storyId: string, d: Depth) => void): () => void {
  const h = (e: Event) => {
    const { storyId, depth } = (e as CustomEvent<{ storyId: string; depth: Depth }>).detail;
    fn(storyId, depth);
  };
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
}
