// Read or Watch (owner, 2026-12-20): Read is the slides; Watch plays each story's reel. One switch for the
// whole feed, kept in this browser; mounted views follow changes through the 'pmds-mode' event.
import { useEffect, useState } from 'react';

export type Mode = 'read' | 'watch';
const KEY = 'pmds-mode';
const EVENT = 'pmds-mode';

export function getMode(): Mode {
  try {
    return localStorage.getItem(KEY) === 'watch' ? 'watch' : 'read';
  } catch {
    return 'read';
  }
}

export function setMode(m: Mode): void {
  try {
    if (m === 'read') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, m);
  } catch {
    /* storage blocked: the choice lasts for this view only */
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: m }));
}

export function onMode(fn: (m: Mode) => void): () => void {
  const h = (e: Event) => fn((e as CustomEvent<Mode>).detail);
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
}

/** The current mode as React state. */
export function useMode(): Mode {
  const [m, setM] = useState<Mode>(getMode);
  useEffect(() => onMode(setM), []);
  return m;
}
