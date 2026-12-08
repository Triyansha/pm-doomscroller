// Story source links: '' means the source was deleted (a private PDF, Task 23); a relative URL
// (the owner-only /api/pdf/<hash>/file route) resolves against this origin.

/** Absolute href for a source URL, or null when there is none (deleted) or it cannot be parsed. */
export function sourceHref(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url, location.origin).href;
  } catch {
    return null;
  }
}
