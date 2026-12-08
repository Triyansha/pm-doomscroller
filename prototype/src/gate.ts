// What a browser sees on open. Without the owner cookie, a visitor sees only the private card;
// bundled stories are a fallback for the owner's own (unlocked) browsers and for vite dev.

/** Outcome of GET /api/feed: answered with stories, 401, or anything else (network, timeout, 5xx, empty). */
export type FeedOutcome = 'ok' | 'locked' | 'failed';
export type Gate = 'app' | 'offline' | 'private';

export function gateDecision({ feed, markerPresent, dev }: { feed: FeedOutcome; markerPresent: boolean; dev: boolean }): Gate {
  if (feed === 'ok') return 'app';
  if (feed === 'locked') return 'private';
  return markerPresent || dev ? 'offline' : 'private';
}

/** True when document.cookie carries the pmds_unlocked=1 marker set by /api/unlock. */
export function hasUnlockMarker(cookie: string): boolean {
  return cookie.split(';').some((c) => c.trim() === 'pmds_unlocked=1');
}
