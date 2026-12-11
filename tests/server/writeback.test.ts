import { beforeEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { seedSources } from '../../tools/seed-sources';
import { eq } from 'drizzle-orm';
import { items, runs, sources, stories, submissions } from '../../server/db/schema';
import { advanceRun, makeRunCtx, startRun, defaultSteps } from '../../server/run';
import { urlsIn, writeBack } from '../../server/library/writeback';
import { parseCompanyFile, parsePublicationFile } from '../../server/library/parse';
import { fakeLlm } from '../helpers/fake-llm';
import { makeTestDb } from '../helpers/db';
import VALID from '../fixtures/stories/valid.json';
import type { Db } from '../../server/db/client';
import type { Story } from '../../shared/schema';

const NOW = new Date('2027-07-01T15:10:00Z');
// The curated part of a library file: runs append a '## User submissions' section to the real files,
// and these tests add their own, so any existing one is cut off.
const lib = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8').split(/\n## User submissions\n/)[0]!;
const ENV = { GITHUB_TOKEN: 't', GITHUB_REPO: 'o/r', LIBRARY_BRANCH: 'main' };

/** An in-memory GitHub contents API. */
function fakeGithub(files: Record<string, string>, opts: { conflicts?: number } = {}) {
  const store = new Map(Object.entries(files).map(([p, t]) => [p, { text: t, rev: 1 }]));
  let conflicts = opts.conflicts ?? 0;
  const calls: { method: string; path: string; query: string; body?: any }[] = [];
  const f = (async (input: any, init: any = {}) => {
    const u = new URL(String(input));
    const method = init.method ?? 'GET';
    const m = u.pathname.match(/^\/repos\/o\/r\/contents\/(.+)$/);
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method, path: m ? decodeURIComponent(m[1]!) : u.pathname, query: u.search, body });
    expect(init.headers.authorization).toBe('Bearer t');
    if (!m) return Response.json({ default_branch: 'main' });
    const path = decodeURIComponent(m[1]!);
    const file = store.get(path);
    if (method === 'GET') {
      if (!file) return new Response('{}', { status: 404 });
      return Response.json({ sha: `blob${file.rev}`, content: Buffer.from(file.text).toString('base64') });
    }
    if (conflicts > 0) { conflicts--; file!.rev++; return new Response('{}', { status: 409 }); }
    if (body.sha !== `blob${file!.rev}`) return new Response('{}', { status: 409 });
    file!.text = Buffer.from(body.content, 'base64').toString();
    file!.rev++;
    return Response.json({ commit: { sha: `commit${calls.filter((c) => c.method === 'PUT').length}` } });
  }) as unknown as typeof fetch;
  return { f, store, calls, puts: () => calls.filter((c) => c.method === 'PUT') };
}

let db: Db;
let runId: string;
beforeEach(async () => {
  db = await makeTestDb();
  runId = (await startRun(db, 'cron', NOW))!.runId;
});
const ctx = (f: typeof fetch) => makeRunCtx({ db, llm: fakeLlm({}), fetcher: f, runId, now: NOW });

async function pubSubmission(o: { slug: string; category?: string; kind?: string; home?: string }) {
  const [src] = await db.insert(sources).values({
    slug: o.slug, name: `Pub ${o.slug}`, kind: 'publication', homepageUrl: o.home ?? `https://${o.slug}.example.com`,
    feedUrl: `https://${o.slug}.example.com/feed`, origin: 'user', category: o.category ?? null,
  }).returning();
  const [sub] = await db.insert(submissions).values({ kind: o.kind ?? 'publication', status: 'ingested', normalizedUrl: src!.homepageUrl, sourceId: src!.id }).returning();
  return sub!;
}
async function articleSubmission(url: string, companySlugs: string[], opts: { itemStatus?: string; subjects?: string[]; vis?: string } = {}) {
  const [src] = await db.insert(sources).values({ slug: `s-${url.length}-${Math.random()}`, name: 'Acme Weekly', kind: 'publisher', origin: 'user', visibility: opts.vis ?? 'public' }).returning();
  const [item] = await db.insert(items).values({ sourceId: src!.id, kind: 'article', url, normalizedUrl: url, title: 'A [sharp] take | on pricing', companySlugs, status: opts.itemStatus ?? 'storied', origin: 'user', publishedAt: new Date('2027-06-30T00:00:00Z') }).returning();
  if (opts.subjects) await db.insert(stories).values({ itemId: item!.id, runId, json: { ...(structuredClone(VALID) as Story), id: `st-${Math.random()}` }, subjects: opts.subjects });
  const [sub] = await db.insert(submissions).values({ kind: 'article', status: 'ingested', normalizedUrl: url, itemId: item!.id, runId }).returning();
  return sub!;
}
const commitOf = async (id: string) => (await db.select().from(submissions).where(eq(submissions.id, id)))[0]!.commitSha;

describe('writeBack', () => {
  it('skips quietly without GITHUB_TOKEN', async () => {
    const gh = fakeGithub({});
    await pubSubmission({ slug: 'one' });
    const r = await writeBack(ctx(gh.f), 'k', {}, gh.f);
    expect(r).toEqual({ commits: [] });
    expect(gh.calls).toHaveLength(0);
  });

  it('appends a row using the file\'s existing table columns', async () => {
    const path = 'library/publications/newsletters-and-essays.md';
    const base = lib(path) + '\n## User submissions\n\n| Added | Link | Paywall | Notes |\n|---|---|---|---|\n| 2026-01-01 | [Old](https://old.example.com) | none | x |\n';
    const gh = fakeGithub({ [path]: base });
    const sub = await pubSubmission({ slug: 'one' });
    const r = await writeBack(ctx(gh.f), '2027-07-01-08', ENV, gh.f);
    expect(r.commits).toEqual([{ path, sha: 'commit1' }]);
    const lines = gh.store.get(path)!.text.trimEnd().split('\n');
    expect(lines.at(-1)).toBe('| ' + ['2027-07-01', '[Pub one](https://one.example.com)', 'none', ''].join(' | ') + ' |');
    expect(lines.at(-2)).toContain('old.example.com');
    expect(gh.puts()[0]!.body.message).toBe('library: add https://one.example.com (run 2027-07-01-08)');
    expect(gh.puts()[0]!.body.branch).toBe('main');
    expect(gh.calls.find((c) => c.method === 'GET')!.query).toBe('?ref=main');
    expect(await commitOf(sub.id)).toBe('commit1');
  });

  it('creates the heading if missing, and the file still parses (round trip)', async () => {
    const path = 'library/publications/venture-and-strategy.md';
    const before = lib(path);
    const gh = fakeGithub({ [path]: before });
    await pubSubmission({ slug: 'vc', category: 'venture-and-strategy' });
    await writeBack(ctx(gh.f), 'k', ENV, gh.f);
    const after = gh.store.get(path)!.text;
    expect(after).toContain('## User submissions');
    expect(after).toContain('| [Pub vc](https://vc.example.com) | https://vc.example.com/feed | none | external | unknown | 2027-07-01 |');
    const warn = () => {};
    expect(parsePublicationFile(after, 'venture-and-strategy', { warn }).map((p) => p.homepage)).toEqual([
      ...parsePublicationFile(before, 'venture-and-strategy', { warn }).map((p) => p.homepage),
      'https://vc.example.com',
    ]);
  });

  it('unknown category falls back to newsletters-and-essays', async () => {
    const path = 'library/publications/newsletters-and-essays.md';
    const gh = fakeGithub({ [path]: lib(path) });
    await pubSubmission({ slug: 'x', category: '../../etc/passwd' });
    const r = await writeBack(ctx(gh.f), 'k', ENV, gh.f);
    expect(r.commits[0]!.path).toBe(path);
  });

  it('company coverage goes under "Independent coverage to watch" and still parses', async () => {
    const path = 'library/companies/stripe.md';
    const before = lib(path);
    const gh = fakeGithub({ [path]: before });
    const sub = await articleSubmission('https://acme.example.com/p/stripe-take', [], { subjects: ['stripe'] });
    const r = await writeBack(ctx(gh.f), 'k', ENV, gh.f);
    expect(r.commits).toEqual([{ path, sha: 'commit1' }]);
    const after = gh.store.get(path)!.text;
    const bullet = '- Acme Weekly, [A sharp take on pricing](https://acme.example.com/p/stripe-take) (2027-06-30). Added from a submission.';
    expect(after).toContain(bullet);
    // the bullet is inside the coverage section, not past the next heading
    const sec = after.split(/^## Independent coverage to watch.*$/m)[1]!.split(/^## /m)[0]!;
    expect(sec).toContain(bullet);
    const warn = () => {};
    const ev = parseCompanyFile(after, 'stripe', { warn }).events;
    expect(ev.length).toBe(parseCompanyFile(before, 'stripe', { warn }).events.length + 1);
    expect(ev.find((e) => e.url.includes('stripe-take'))).toMatchObject({ kind: 'coverage', publisher: 'Acme Weekly', date: '2027-06-30' });
    expect(await commitOf(sub.id)).toBe('commit1');
  });

  it('creates the coverage heading when a company file lacks it', async () => {
    const path = 'library/companies/stripe.md';
    const gh = fakeGithub({ [path]: '---\nslug: stripe\nname: Stripe\n---\n# Stripe\n\n## Decisions worth studying\n- x\n' });
    await articleSubmission('https://acme.example.com/p/a', ['stripe']);
    await writeBack(ctx(gh.f), 'k', ENV, gh.f);
    expect(gh.store.get(path)!.text).toMatch(/## Independent coverage to watch\n\n- Acme Weekly, \[/);
  });

  it('409 then success commits once', async () => {
    const path = 'library/publications/newsletters-and-essays.md';
    const gh = fakeGithub({ [path]: lib(path) }, { conflicts: 1 });
    const sub = await pubSubmission({ slug: 'one' });
    const r = await writeBack(ctx(gh.f), 'k', ENV, gh.f);
    expect(gh.puts()).toHaveLength(2); // the conflicting attempt, then the retry
    expect(gh.calls.filter((c) => c.method === 'GET')).toHaveLength(2); // re-read before the retry
    expect(r.commits).toHaveLength(1);
    expect(await commitOf(sub.id)).toBe(r.commits[0]!.sha);
  });

  it('a second 409 gives up: logged, nothing stored, run not failed', async () => {
    const path = 'library/publications/newsletters-and-essays.md';
    const gh = fakeGithub({ [path]: lib(path) }, { conflicts: 2 });
    const sub = await pubSubmission({ slug: 'one' });
    const r = await writeBack(ctx(gh.f), 'k', ENV, gh.f);
    expect(r.commits).toEqual([]);
    expect(await commitOf(sub.id)).toBeNull();
  });

  it('pdf submissions are skipped', async () => {
    const gh = fakeGithub({ 'library/publications/newsletters-and-essays.md': lib('library/publications/newsletters-and-essays.md') });
    const sub = await pubSubmission({ slug: 'pdf', kind: 'pdf' });
    await db.insert(submissions).values({ kind: 'pdf', status: 'ingested', fileHash: 'abc', itemId: null });
    const r = await writeBack(ctx(gh.f), 'k', ENV, gh.f);
    expect(r).toEqual({ commits: [] });
    expect(gh.puts()).toHaveLength(0);
    expect(await commitOf(sub.id)).toBeNull();
  });

  it('private-source items are never written', async () => {
    const gh = fakeGithub({ 'library/companies/stripe.md': lib('library/companies/stripe.md') });
    await articleSubmission('https://priv.example.com/a', ['stripe'], { vis: 'private' });
    expect((await writeBack(ctx(gh.f), 'k', ENV, gh.f)).commits).toEqual([]);
  });

  it('two submissions to one file make one commit', async () => {
    const path = 'library/publications/newsletters-and-essays.md';
    const gh = fakeGithub({ [path]: lib(path) });
    const a = await pubSubmission({ slug: 'one' });
    const b = await pubSubmission({ slug: 'two' });
    const r = await writeBack(ctx(gh.f), 'k', ENV, gh.f);
    expect(r.commits).toHaveLength(1);
    expect(gh.puts()).toHaveLength(1);
    expect(gh.puts()[0]!.body.message).toBe('library: add https://one.example.com and 1 more (run k)');
    expect(gh.store.get(path)!.text).toContain('two.example.com');
    expect(await commitOf(a.id)).toBe('commit1');
    expect(await commitOf(b.id)).toBe('commit1');
  });

  it('is idempotent: a second call writes nothing', async () => {
    const path = 'library/publications/newsletters-and-essays.md';
    const gh = fakeGithub({ [path]: lib(path) });
    await pubSubmission({ slug: 'one' });
    await writeBack(ctx(gh.f), 'k', ENV, gh.f);
    const again = await writeBack(ctx(gh.f), 'k', ENV, gh.f);
    expect(again.commits).toEqual([]);
    expect(gh.puts()).toHaveLength(1);
  });

  it('discovered sources seen in 3+ items are written; fewer are not', async () => {
    const path = 'library/publications/newsletters-and-essays.md';
    const gh = fakeGithub({ [path]: lib(path) });
    const mk = async (slug: string, n: number) => {
      const [s] = await db.insert(sources).values({ slug, name: slug, kind: 'publisher', homepageUrl: `https://${slug}.example.com`, origin: 'discovered' }).returning();
      for (let i = 0; i < n; i++) await db.insert(items).values({ sourceId: s!.id, kind: 'article', url: `https://${slug}.example.com/${i}`, normalizedUrl: `https://${slug}.example.com/${i}`, title: 't' });
      return s!;
    };
    const three = await mk('three', 3);
    await mk('two', 2);
    const r = await writeBack(ctx(gh.f), 'k', ENV, gh.f);
    expect(r.commits).toHaveLength(1);
    const text = gh.store.get(path)!.text;
    expect(text).toContain('three.example.com');
    expect(text).not.toContain('two.example.com');
    expect((await db.select().from(sources).where(eq(sources.id, three.id)))[0]!.libraryPath).toBe(path);
    expect((await writeBack(ctx(gh.f), 'k', ENV, gh.f)).commits).toEqual([]);
  });

  it('a GitHub failure is logged and never thrown', async () => {
    await pubSubmission({ slug: 'one' });
    const boom = (async () => { throw new Error('network down'); }) as unknown as typeof fetch;
    await expect(writeBack(ctx(boom), 'k', ENV, boom)).resolves.toEqual({ commits: [] });
  });

  it('runs once when a run reaches done, and a missing token does not fail it', async () => {
    delete process.env.GITHUB_TOKEN;
    await db.update(runs).set({ status: 'collecting' }).where(eq(runs.id, runId));
    const steps = { ...defaultSteps, collecting: async () => 'done' as const };
    expect(await advanceRun(ctx(fetch), steps)).toBe('done');
    const [r] = await db.select().from(runs).where(eq(runs.id, runId));
    expect(r!.log).toContain('write-back skipped: no GITHUB_TOKEN');
    expect(r!.log!.match(/write-back skipped/g)).toHaveLength(1);
  });

  it('hostile names and URLs make one valid row that still parses', async () => {
    const path = 'library/publications/newsletters-and-essays.md';
    const header = '\n## User submissions\n\n| Link | Feed | Paywall | Embedding | Image reuse | Added |\n|---|---|---|---|---|---|\n| [Old](https://old.example.com) | n | none | external | unknown | 2026-01-01 |\n';
    const before = lib(path) + header;
    const gh = fakeGithub({ [path]: before });
    await pubSubmission({ slug: 'evil', home: 'https://evil.example.com/a|b(c)\u00a0d' });
    await db.update(sources).set({ name: 'Ev|il <script>alert(1)</script> [x]' }).where(eq(sources.slug, 'evil'));
    await writeBack(ctx(gh.f), 'k', ENV, gh.f);
    const after = gh.store.get(path)!.text;
    const rows = after.split('\n').filter((l) => l.includes('evil.example.com'));
    expect(rows).toHaveLength(1);
    const row = rows[0]!;
    expect(row).not.toContain('<script>');
    expect(row).toContain('https://evil.example.com/a%7Cb%28c%29%C2%A0d');
    const cells = splitCells(row);
    expect(cells).toHaveLength(6); // pipes did not add columns
    // read the row back the way a reader (or a later parse) would: name and decoded target
    const m = cells[0]!.trim().match(/^\[(.*)\]\((.*)\)$/)!;
    expect(m).toBeTruthy();
    expect(m[1]).not.toMatch(/[|<>\[\]]/);
    expect(m[1]).toContain('&lt;script&gt;');
    expect(decodeURIComponent(m[2]!)).toBe('https://evil.example.com/a|b(c)\u00a0d');
    // Round trip: the parser now returns the row as a publication (decoded homepage, display name).
    const warns: string[] = [];
    const parse = (t: string) => parsePublicationFile(t, 'n', { warn: (w) => warns.push(w) });
    const hostile = 'https://evil.example.com/a|b(c)\u00a0d';
    expect(parse(after).map((p) => p.homepage)).toEqual([...parse(before).map((p) => p.homepage), hostile]);
    const got = parse(after).at(-1)!;
    expect(got).toMatchObject({ homepage: hostile, feed: 'https://evil.example.com/feed', paywall: 'none', embedPolicy: 'external', imageReuse: 'unknown', userSubmitted: true });
    expect(got.name).not.toMatch(/[|\[\]]/);
    expect(warns).toEqual([]);
  });

  it('write-back -> parse -> seedSources: a hostile publication row becomes exactly one source', async () => {
    const path = 'library/publications/newsletters-and-essays.md';
    const gh = fakeGithub({ [path]: lib(path) });
    await pubSubmission({ slug: 'evil', home: 'https://evil.example.com/a|b(c)\u00a0d' });
    await db.update(sources).set({ name: 'Ev|il <script>alert(1)</script> [x]' }).where(eq(sources.slug, 'evil'));
    await writeBack(ctx(gh.f), 'k', ENV, gh.f);
    const root = mkdtempSync(join(tmpdir(), 'wb-'));
    mkdirSync(join(root, 'library/publications'), { recursive: true });
    mkdirSync(join(root, 'library/companies'));
    writeFileSync(join(root, path), gh.store.get(path)!.text);
    const fresh = await makeTestDb(); // a rebuild from the repo
    await seedSources(fresh, root, { warn: () => {} });
    await seedSources(fresh, root, { warn: () => {} }); // idempotent
    const rows = await fresh.select().from(sources).where(eq(sources.origin, 'user'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ slug: 'user-example-com', kind: 'publication', homepageUrl: 'https://evil.example.com/a|b(c)\u00a0d', feedUrl: 'https://evil.example.com/feed', category: 'newsletters-and-essays' });
    expect(rows[0]!.name).toBe('Ev il <script>alert(1)</script> x');
  });

  it('write-back -> parse -> seedSources: a coverage bullet becomes a coverage item for its company', async () => {
    const path = 'library/companies/stripe.md';
    const gh = fakeGithub({ [path]: lib(path) });
    await articleSubmission('https://acme.example.com/p/stripe-take', [], { subjects: ['stripe'] });
    await writeBack(ctx(gh.f), 'k', ENV, gh.f);
    const root = mkdtempSync(join(tmpdir(), 'wb-'));
    mkdirSync(join(root, 'library/companies'), { recursive: true });
    writeFileSync(join(root, path), gh.store.get(path)!.text);
    const fresh = await makeTestDb();
    await seedSources(fresh, root, { warn: () => {} });
    const [it] = await fresh.select().from(items).where(eq(items.normalizedUrl, 'https://acme.example.com/p/stripe-take'));
    expect(it).toMatchObject({ kind: 'coverage', companySlugs: ['stripe'], title: 'A sharp take on pricing' });
  });

  it('urlsIn finds link targets and bare URLs, trimmed, decoded and normalised', () => {
    const md = [
      '| [A](https://a.example.com/x_(y)) | https://feed.example.com/rss. |',
      '- [B](https://b.example.com/p%28q%29) (2026-01-01).',
      'see https://c.example.com/z, and <https://d.example.com/>',
    ].join('\n');
    const got = urlsIn(md);
    for (const u of ['https://a.example.com/x_(y)', 'https://feed.example.com/rss', 'https://b.example.com/p(q)', 'https://c.example.com/z'])
      expect(got.has(keyOfTest(u)), u).toBe(true);
    expect(got.has(keyOfTest('https://a.example.com/x_(y))'))).toBe(false); // untrimmed form not added
    expect(got.has(keyOfTest('https://feed.example.com/rss.'))).toBe(false);
    expect(got.has(keyOfTest('https://a.example.com'))).toBe(false); // a prefix is not a match
  });

  it('a prefix homepage is appended when a longer URL is present; an escaped URL already present is skipped', async () => {
    const path = 'library/publications/newsletters-and-essays.md';
    const base = lib(path) + '\n## User submissions\n\n| Link | Feed | Paywall | Embedding | Image reuse | Added |\n|---|---|---|---|---|---|\n| [Old](https://x.com/post) | n | none | external | unknown | 2026-01-01 |\n| [Paren](https://p.example.com/a%28b%29) | n | none | external | unknown | 2026-01-01 |\n';
    const gh = fakeGithub({ [path]: base });
    await pubSubmission({ slug: 'xcom', home: 'https://x.com' });
    const paren = await pubSubmission({ slug: 'paren', home: 'https://p.example.com/a(b)' });
    const r = await writeBack(ctx(gh.f), 'k', ENV, gh.f);
    expect(r.commits).toHaveLength(1);
    const text = gh.store.get(path)!.text;
    expect(text).toContain('[Pub xcom](https://x.com)');
    expect(text.match(/p\.example\.com/g)).toHaveLength(1);
    expect(await commitOf(paren.id)).toBe('commit1'); // marked, not double-appended
  });

  it('coverage bullets escape titles and publishers', async () => {
    const path = 'library/companies/stripe.md';
    const gh = fakeGithub({ [path]: lib(path) });
    await articleSubmission('https://acme.example.com/p/a_(1)', ['stripe']);
    await db.update(items).set({ title: '<b>Hi</b> [x]' });
    await writeBack(ctx(gh.f), 'k', ENV, gh.f);
    const t = gh.store.get(path)!.text;
    expect(t).toContain('[&lt;b&gt;Hi&lt;/b&gt; x](https://acme.example.com/p/a_%281%29)');
  });
});

const splitCells = (row: string) => row.trim().replace(/^\||\|$/g, '').split('|');

import { normalizeUrl } from '../../shared/url-normalize';
const keyOfTest = (u: string) => normalizeUrl(u) ?? u;
