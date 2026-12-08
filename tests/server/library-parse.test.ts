import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { count } from 'drizzle-orm';
import { parseCompanyFile, parsePublicationFile } from '../../server/library/parse';
import { seedSources } from '../../tools/seed-sources';
import { items, sources } from '../../server/db/schema';
import { normalizeUrl } from '../../shared/url';
import { makeTestDb } from '../helpers/db';

const ROOT = path.resolve(__dirname, '../..');
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const pubFiles = () => fs.readdirSync(path.join(ROOT, 'library/publications')).filter((f) => f.endsWith('.md') && f !== 'README.md');

function allSources() {
  return pubFiles().flatMap((f) => parsePublicationFile(read(`library/publications/${f}`), f.replace('.md', ''), { file: f, warn: () => {} }));
}

describe('library parser', () => {
  it('parses netflix.md decisions with dates', () => {
    const c = parseCompanyFile(read('library/companies/netflix.md'), 'netflix');
    const decisions = c.events.filter((e) => e.kind === 'decision');
    expect(decisions.length).toBeGreaterThanOrEqual(1);
    expect(decisions[0].date).toMatch(/^\d{4}-\d{2}/);
    expect(c.primary.length).toBeGreaterThan(0);
    expect(c.mission).toBeTruthy();
  });

  it('parses every library/publications file without throwing and finds >= 80 sources', () => {
    const warn = vi.fn();
    let n = 0;
    for (const f of pubFiles()) n += parsePublicationFile(read(`library/publications/${f}`), f.replace('.md', ''), { file: f, warn }).length;
    expect(n).toBeGreaterThanOrEqual(80);
  });

  it('feeds are absolute https URLs', () => {
    const feeds = allSources().filter((s) => s.feed);
    expect(feeds.length).toBeGreaterThan(50);
    for (const s of feeds) expect(s.feed).toMatch(/^https:\/\/[^\s]+$/);
  });

  it('warns with file and line for a post without a URL, and skips it', () => {
    const md = '## X\n\n| Field | Value |\n|---|---|\n| Homepage | https://x.test |\n| Paywall | Free |\n\n**Start here:**\n\n- [ok](https://x.test/a) · 2026-01-02\n- no link here\n';
    const warn = vi.fn();
    const [s] = parsePublicationFile(md, 'cat', { file: 'f.md', warn });
    expect(s.posts).toEqual([{ title: 'ok', url: 'https://x.test/a', date: '2026-01-02' }]);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/f\.md:11/));
  });

  it('normalizeUrl keeps its rules', () => {
    expect(normalizeUrl('http://www.Example.com/a/?utm_source=x&id=1#h')).toBe('https://example.com/a/?id=1');
    expect(normalizeUrl('http://www.Example.com/a/?utm_source=x#h')).toBe('https://example.com/a');
    expect(normalizeUrl('ftp://x')).toBeNull();
  });
});

describe('seedSources', () => {
  it('seeds the registry and twice leaves counts unchanged', async () => {
    const db = await makeTestDb();
    const a = await seedSources(db, ROOT, { warn: () => {} });
    expect(a.sources).toBeGreaterThanOrEqual(80);
    expect(a.items).toBeGreaterThan(100);
    const counts = async () => [(await db.select({ n: count() }).from(sources))[0].n, (await db.select({ n: count() }).from(items))[0].n];
    const first = await counts();
    const b = await seedSources(db, ROOT, { warn: () => {} });
    expect(await counts()).toEqual(first);
    expect(b).toEqual(a);
    expect(first[0]).toBe(a.sources);
    expect(first[1]).toBe(a.items);
  }, 60000);
});
