import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { DIGEST_ISSUES_PER_RUN, digestTag, expandDigest, parseDigestIssue, stripTracking } from '../../server/pipeline/digest';
import { fingerprint, type ItemCandidate } from '../../server/pipeline/dedupe';

const ISSUE = fs.readFileSync(fileURLToPath(new URL('../fixtures/digest/tldr-ai-issue.html', import.meta.url)), 'utf8');
const NOW = new Date('2026-12-10T02:00:00Z');
const publicDns = async () => [{ address: '93.184.216.34', family: 4 }];

describe('digestTag', () => {
  it('names the TLDR edition from its feed URL, and nothing else is a digest', () => {
    expect(digestTag('https://tldr.tech/api/rss/ai')).toBe('tldrai');
    expect(digestTag('https://tldr.tech/api/rss/fintech')).toBe('tldrfintech');
    expect(digestTag('https://tldr.tech/api/rss/hardware/')).toBe('tldrhardware');
    expect(digestTag('https://www.lennysnewsletter.com/feed')).toBeNull();
    expect(digestTag('https://evil.example.com/tldr.tech/api/rss/ai')).toBeNull();
    expect(digestTag(null)).toBeNull();
  });
});

describe('stripTracking', () => {
  it('drops utm_* parameters and keeps the rest', () => {
    expect(stripTracking('https://a.example.com/p?utm_source=tldrai&ref=x&UTM_medium=n')).toBe('https://a.example.com/p?ref=x');
    expect(stripTracking('javascript:alert(1)')).toBeNull();
    expect(stripTracking('not a url')).toBeNull();
  });
});

describe('parseDigestIssue', () => {
  it("keeps only the edition's own picks: no sponsors, social posts, TLDR pages, other editions or repeats", () => {
    const picks = parseDigestIssue(ISSUE, 'tldrai');
    expect(picks.map((p) => p.url)).toEqual([
      'https://blog.example.com/models/nano-banana-3/',
      'https://research.example.com/blog/muse-ember?ref=x',
      'https://github.com/org/agent',
    ]);
    expect(picks[0]).toEqual({
      url: 'https://blog.example.com/models/nano-banana-3/',
      title: 'Nano Banana 3',
      blurb: 'Google released Nano Banana 3, an image model built for precise editing & layers.',
    });
    expect(picks[2]!.title).toBe('Hermes Agent');
  });
  it('finds nothing in a page without picks', () => {
    expect(parseDigestIssue('<html><body><p>No articles</p></body></html>', 'tldrai')).toEqual([]);
  });
});

const issue = (url: string, day: string): ItemCandidate => ({
  sourceId: 'tldr-src', kind: 'article', companySlugs: [], url, normalizedUrl: url, title: day, author: null,
  publishedAt: new Date(`${day}T00:00:00Z`), fetchedAt: NOW, excerpt: null, text: null, textExpiresAt: null,
  paywalled: false, origin: 'library', ...fingerprint(null),
});

describe('expandDigest', () => {
  it('opens the newest issues only, and each pick becomes a discovered article dated like its issue', async () => {
    const asked: string[] = [];
    const fetcher = (async (input: RequestInfo | URL) => {
      const u = String(input instanceof Request ? input.url : input);
      asked.push(u);
      if (u === 'https://tldr.tech/ai/2026-12-09') return new Response(ISSUE, { status: 200, headers: { 'content-type': 'text/html' } });
      return new Response('gone', { status: 404 });
    }) as typeof fetch;
    const logs: string[] = [];
    const out = await expandDigest(
      { fetcher, lookup: publicDns, now: NOW, sourceFor: async (u) => `src:${new URL(u).hostname}`, log: async (l) => void logs.push(l) },
      'tldrai',
      [issue('https://tldr.tech/ai/2026-12-07', '2026-12-07'), issue('https://tldr.tech/ai/2026-12-09', '2026-12-09'), issue('https://tldr.tech/ai/2026-12-08', '2026-12-08')],
    );
    expect(asked).toHaveLength(DIGEST_ISSUES_PER_RUN);
    expect(asked).toEqual(['https://tldr.tech/ai/2026-12-09', 'https://tldr.tech/ai/2026-12-08']);
    expect(out).toHaveLength(3);
    expect(out[0]).toMatchObject({
      sourceId: 'src:blog.example.com', origin: 'discovered', kind: 'article', title: 'Nano Banana 3',
      url: 'https://blog.example.com/models/nano-banana-3/', excerpt: expect.stringMatching(/^Google released/),
    });
    expect(out[0]!.publishedAt?.toISOString()).toBe('2026-12-09T00:00:00.000Z');
    expect(logs.join('\n')).toMatch(/2026-12-08 not loaded: HTTP 404/);
  });
});
