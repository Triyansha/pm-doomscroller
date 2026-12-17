// Pure helpers for moving around the feed: tap zones on a slide, opening a story that a filter or lane
// hides, the feed's newest-first order, and slide-level bookmarks. No React, so tests run them directly.
import type { Story } from './types';

// ---- tap zones (owner, 2026-12-15: "tap is for left-right, scroll is for top-bottom") ----

/** The left part of a slide that goes back; a tap anywhere else goes forward. */
export const TAP_PREV = 0.3;
/** A pointer that moved this far between down and up was a swipe or a scroll, not a tap. */
export const TAP_SLOP = 10;
/** What a tap on these keeps for itself (quiz options, links, tappable words, the map's branches). */
export const INTERACTIVE = 'a, button, summary, input, textarea, select, label, details, [role="button"], [role="link"], [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

/** Where a tap at `fraction` (0 = left edge, 1 = right edge) of the slide goes. */
export const tapZone = (fraction: number): 'prev' | 'next' => (fraction < TAP_PREV ? 'prev' : 'next');

/**
 * The slide to go to after a tap, or null when the tap is not a navigation tap: it landed on something
 * interactive, came from the keyboard, the pointer moved (a swipe), or text is being selected.
 */
export function tapTarget(a: {
  target: Element | null;
  /** the element the tap handler sits on: interactive ancestors above it do not count */
  within: Element;
  clientX: number;
  clientY: number;
  down: { x: number; y: number } | null;
  rect: { left: number; width: number };
  index: number;
  count: number;
  selection?: string;
}): number | null {
  const hit = a.target?.closest(INTERACTIVE);
  if (hit && a.within.contains(hit)) return null;
  if (a.clientX === 0 && a.clientY === 0) return null; // a synthesized click (keyboard), not a tap
  if (a.down && Math.hypot(a.clientX - a.down.x, a.clientY - a.down.y) >= TAP_SLOP) return null;
  if (a.selection) return null;
  if (!a.rect.width) return null;
  const to = tapZone((a.clientX - a.rect.left) / a.rect.width) === 'prev' ? a.index - 1 : a.index + 1;
  return to < 0 || to >= a.count ? null : to;
}

// ---- opening a story ----

export type FeedView = { lane: string | null; filter: string | null };

/** Does the company filter let this story through (subject, mention or publisher)? */
export const matchesFilter = (st: Story, filter: string | null) =>
  !filter || st.subjects.includes(filter) || !!st.mentions?.includes(filter) || st.source.publisherSlug === filter;

/**
 * What has to change for story `id` to be on screen: null when it is not loaded at all (the caller opens
 * the source instead). Opening a story the lane or the filter hides clears that lane or filter; before,
 * only the filter was cleared, so a story in the other lane never opened and the one on screen stayed
 * (owner, 2026-12-15: "I click on some article and some other article opens").
 */
export function planOpen(id: string, all: Story[], view: FeedView, laneOf: (st: Story) => string): { clearLane: boolean; clearFilter: boolean } | null {
  const st = all.find((x) => x.id === id);
  if (!st) return null;
  return { clearLane: !!view.lane && laneOf(st) !== view.lane, clearFilter: !matchesFilter(st, view.filter) };
}

// ---- feed order ----

type Dated = Pick<Story, 'id'> & { source: Pick<Story['source'], 'date'>; publishedAt?: string };
const when = (st: Dated) => {
  const v = Date.parse(st.publishedAt ?? st.source.date);
  return Number.isNaN(v) ? -Infinity : v;
};

/**
 * The feed, newest first (owner, 2026-12-15): by the time the story was published when the server sends
 * it, else the article's date. Undated stories go last; ties keep the order they came in. A story id that
 * appears twice is kept once (its first copy).
 */
export function newestFirstMerged<T extends Dated>(...lists: T[][]): T[] {
  const seen = new Set<string>();
  const all: { st: T; i: number }[] = [];
  for (const l of lists) for (const st of l) if (!seen.has(st.id)) (seen.add(st.id), all.push({ st, i: all.length }));
  return all.sort((a, b) => when(b.st) - when(a.st) || a.i - b.i).map((x) => x.st);
}

// ---- slide-level bookmarks (owner, 2026-12-15) ----
// A bookmark key is `${storyId}#${slideId}`. Keys saved before slide bookmarks are a bare story id: they
// stand for the story's first slide. Nothing is rewritten on the server: the key stays as it is until it is
// toggled off, so older devices keep working.

export const slideKey = (storyId: string, slideId: string) => `${storyId}#${slideId}`;

/** The bookmark key that saves this slide right now, or null when it is not saved. */
export function savedKeyFor(bookmarks: string[], story: Pick<Story, 'id' | 'slides'>, index: number): string | null {
  const sl = story.slides[index];
  if (sl && bookmarks.includes(slideKey(story.id, sl.id))) return slideKey(story.id, sl.id);
  if (index === 0 && bookmarks.includes(story.id)) return story.id;
  return null;
}

/** The key to toggle for the bookmark button on slide `index`: the saved key (to remove it) or a new slide key. */
export function toggleKeyFor(bookmarks: string[], story: Pick<Story, 'id' | 'slides'>, index: number): string {
  return savedKeyFor(bookmarks, story, index) ?? slideKey(story.id, story.slides[index]?.id ?? story.slides[0]!.id);
}

/** Has any slide of this story (or the story, in an old bookmark) been saved? */
export const storySaved = (bookmarks: string[], storyId: string) => bookmarks.some((b) => b === storyId || b.startsWith(`${storyId}#`));

/** `short`: the saved slide is in the story's short version (story.short), so it opens there. */
export type SavedSlide = { key: string; story: Story; index: number; short?: boolean };

/** The saved list, newest first: one row per saved slide; a slide that no longer exists opens the story's first. */
export function savedSlides(bookmarks: string[], storyOf: (id: string) => Story | undefined | null): SavedSlide[] {
  const out: SavedSlide[] = [];
  const seen = new Set<string>();
  for (const key of bookmarks) {
    const [sid, slideId] = key.split('#') as [string, string | undefined];
    const story = storyOf(sid);
    if (!story) continue;
    const at = slideId ? story.slides.findIndex((x) => x.id === slideId) : 0;
    const inShort = at < 0 && slideId ? (story.short ?? []).findIndex((x) => x.id === slideId) : -1;
    const index = inShort >= 0 ? inShort : Math.max(0, at);
    const dedupe = `${sid}#${inShort >= 0 ? 's' : ''}${index}`;
    if (seen.has(dedupe)) continue; // an old story bookmark and a new first-slide bookmark are one row
    seen.add(dedupe);
    out.push(inShort >= 0 ? { key, story, index, short: true } : { key, story, index });
  }
  return out;
}
