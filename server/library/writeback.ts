// Library write-back (TD §4.9, Task 22): accepted submissions and discovered sources are appended
// to the Markdown library through the GitHub contents API, one commit per file per run, so the
// repo stays the durable, human-reviewable source of truth.
//
//  - publication submissions + discovered sources -> library/publications/<category>.md,
//    "## User submissions" table (created when missing)
//  - article submissions whose item became a story about a known company
//    -> library/companies/<slug>.md, "## Independent coverage to watch" bullet
//  - private PDFs (kind = 'pdf') and private sources are never written.
//
// Env: GITHUB_TOKEN (contents read/write PAT; absent -> skipped), GITHUB_REPO (default
// Triyansha/pm-doomscroller), LIBRARY_BRANCH (default: the repo's default branch, looked up once).
// Never throws: it runs after a run reaches `done` and must not fail it.
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { items, sources, stories, submissions } from '../db/schema.js';
import type { RunCtx } from '../run.js';
import { normalizeUrl } from '../../shared/url-normalize.js';

export const DEFAULT_REPO = 'Triyansha/pm-doomscroller';
export const DEFAULT_CATEGORY = 'newsletters-and-essays';
export const DISCOVERED_MIN_ITEMS = 3;
export const USER_SUBMISSIONS_HEADING = 'User submissions';
export const COVERAGE_HEADING = 'Independent coverage to watch';
export const ALREADY_PRESENT = 'already-present';
const TIMEOUT_MS = 15_000;

export type WriteBackResult = { commits: { path: string; sha: string }[] };
type Env = Record<string, string | undefined>;

/** One row to add to one file, plus what to record in the database once it is committed. */
interface Entry {
  url: string; // for the commit message and the duplicate check
  line: () => string; // the formatted company bullet
  pub?: () => PubRow; // publication entries: the row data (formatted against the file's own columns)
  cands?: string[]; // article entries: candidate company slugs, best first
  done: (sha: string) => Promise<void>;
}

// ---- Markdown ---------------------------------------------------------------------------------

// One escape for every untrusted string that lands in a table cell or link text: no pipes, newlines
// or brackets (they would break the row or the link), and raw HTML neutralised.
const esc = (s: string | null | undefined) =>
  (s ?? '').replace(/[|\[\]\r\n]+/g, ' ').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\s+/g, ' ').trim();
const cell = esc;
const linkText = esc;
/** Link target: percent-encode everything that could end the target, split the row or open HTML. */
const linkUrl = (u: string) =>
  // encodeURIComponent writes the UTF-8 bytes (a no-break space becomes %C2%A0); it leaves ( ) ! * ' alone, so those are done by hand
  u.replace(/[\s|()<>\[\]]/gu, (c) => encodeURIComponent(c)).replace(/[()]/g, (c) => (c === '(' ? '%28' : '%29'));
const day = (d: Date) => d.toISOString().slice(0, 10);

export interface PubRow { name: string; homepage: string; feed?: string | null; paywall: string; embed: string; imageReuse: string; added: string }

/** Row for the "User submissions" table, in the table's own column order (matched by header name). */
export function publicationRow(headerCells: string[], p: PubRow): string {
  const val = (h: string): string => {
    const k = h.toLowerCase();
    if (/link|source|name|homepage/.test(k)) return `[${linkText(p.name)}](${linkUrl(p.homepage)})`;
    if (/feed|rss/.test(k)) return p.feed ? linkUrl(p.feed) : 'Not found';
    if (/paywall/.test(k)) return cell(p.paywall);
    if (/embed/.test(k)) return cell(p.embed);
    if (/image/.test(k)) return cell(p.imageReuse);
    if (/added|date/.test(k)) return p.added;
    return '';
  };
  return `| ${headerCells.map(val).join(' | ')} |`;
}

const DEFAULT_HEADER = ['Link', 'Feed', 'Paywall', 'Embedding', 'Image reuse', 'Added'];
const splitRow = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

function sectionRange(lines: string[], heading: string): { start: number; end: number } | null {
  const start = lines.findIndex((l) => new RegExp(`^## ${heading}\\s*$`, 'i').test(l));
  if (start < 0) return null;
  let end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  if (end < 0) end = lines.length;
  return { start, end };
}

/** Inserts `rows` after the last non-blank line of the section, or creates the section at the end. */
function insertInSection(md: string, heading: string, rows: string[], newSection: string[]): string {
  const lines = md.split('\n');
  const r = sectionRange(lines, heading);
  if (!r) {
    const base = md.replace(/\s+$/, '');
    return `${base}\n\n## ${heading}\n\n${newSection.concat(rows).join('\n')}\n`;
  }
  let last = r.end - 1;
  while (last > r.start && lines[last]!.trim() === '') last--;
  lines.splice(last + 1, 0, ...rows);
  return lines.join('\n');
}

export function appendPublicationRows(md: string, mk: (header: string[]) => string[]): string {
  const lines = md.split('\n');
  const r = sectionRange(lines, USER_SUBMISSIONS_HEADING);
  if (r) {
    const hi = lines.findIndex((l, i) => i > r.start && i < r.end && /^\|/.test(l));
    if (hi >= 0) return insertInSection(md, USER_SUBMISSIONS_HEADING, mk(splitRow(lines[hi]!)), []);
    // heading but no table yet: add one under it
    return insertInSection(md, USER_SUBMISSIONS_HEADING, mk(DEFAULT_HEADER), tableHead());
  }
  return insertInSection(md, USER_SUBMISSIONS_HEADING, mk(DEFAULT_HEADER), tableHead());
}
const tableHead = () => [`| ${DEFAULT_HEADER.join(' | ')} |`, `|${DEFAULT_HEADER.map(() => '---').join('|')}|`];

export function appendCoverageBullets(md: string, bullets: string[]): string {
  return insertInSection(md, COVERAGE_HEADING, bullets, []);
}

/** `- Publisher, [Title](url) (2026-12-08). Added from a submission.` (parseCompanyFile reads it as coverage). */
export function coverageBullet(publisher: string, title: string, url: string, date: string): string {
  const pub = linkText(publisher).replace(/[,]/g, '') || 'Reader submission';
  return `- ${pub}, [${linkText(title) || url}](${linkUrl(url)}) (${date}). Added from a submission.`;
}

// ---- GitHub -----------------------------------------------------------------------------------

class Gh {
  constructor(private f: typeof fetch, private token: string, readonly repo: string, public branch = '') {}
  private async call(path: string, init: RequestInit = {}): Promise<Response> {
    return this.f(`https://api.github.com/repos/${this.repo}${path}`, {
      ...init,
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${this.token}`,
        'content-type': 'application/json',
        'x-github-api-version': '2022-11-28',
        'user-agent': 'pm-doomscroller',
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  }
  async defaultBranch(): Promise<string> {
    const res = await this.call('');
    if (!res.ok) throw new Error(`GET repo -> ${res.status}`);
    return ((await res.json()) as { default_branch: string }).default_branch;
  }
  private enc = (p: string) => p.split('/').map(encodeURIComponent).join('/');
  /** null when the file does not exist. */
  async get(path: string): Promise<{ sha: string; text: string } | null> {
    const res = await this.call(`/contents/${this.enc(path)}?ref=${encodeURIComponent(this.branch)}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`GET ${path} -> ${res.status}`);
    const j = (await res.json()) as { sha: string; content: string };
    return { sha: j.sha, text: Buffer.from(j.content, 'base64').toString('utf8') };
  }
  /** Returns the commit sha, or 'conflict' on a 409. */
  async put(path: string, text: string, sha: string, message: string): Promise<string | 'conflict'> {
    const res = await this.call(`/contents/${this.enc(path)}`, {
      method: 'PUT',
      body: JSON.stringify({ message, content: Buffer.from(text, 'utf8').toString('base64'), sha, branch: this.branch }),
    });
    if (res.status === 409) return 'conflict';
    if (!res.ok) throw new Error(`PUT ${path} -> ${res.status}`);
    return ((await res.json()) as { commit: { sha: string } }).commit.sha;
  }
}

// ---- Collecting what to write ------------------------------------------------------------------

const safeSlug = (s: string | null | undefined) => (s && /^[a-z0-9][a-z0-9-]*$/.test(s) ? s : null);
const categoryPath = (c: string | null | undefined) => `library/publications/${safeSlug(c) ?? DEFAULT_CATEGORY}.md`;

type Collected = Map<string, Entry[]>;
const push = (m: Collected, path: string, e: Entry) => m.set(path, [...(m.get(path) ?? []), e]);

function pubEntry(s: typeof sources.$inferSelect, done: (sha: string) => Promise<void>, now: Date): Entry {
  const row = (): PubRow => ({
    name: s.name, homepage: s.homepageUrl ?? `https://${s.domain}`, feed: s.feedUrl,
    paywall: s.paywall, embed: s.embedPolicy, imageReuse: s.imageReuse, added: day(now),
  });
  return { url: s.homepageUrl ?? s.feedUrl ?? s.slug, line: () => '', pub: row, done };
}

async function collect(ctx: RunCtx): Promise<{ pubs: Collected; articles: { entry: Entry }[] }> {
  const { db, now } = ctx;
  const pubs: Collected = new Map();
  const articles: { entry: Entry }[] = [];

  // 1. publication submissions that became sources (public only; PDFs never)
  const subs = await db
    .select({ sub: submissions, src: sources })
    .from(submissions)
    .innerJoin(sources, eq(sources.id, submissions.sourceId))
    .where(and(eq(submissions.kind, 'publication'), eq(submissions.status, 'ingested'), isNull(submissions.commitSha), eq(sources.visibility, 'public')));
  for (const { sub, src } of subs) {
    push(pubs, categoryPath(src.category), pubEntry(src, async (sha) => {
      await db.update(submissions).set({ commitSha: sha }).where(eq(submissions.id, sub.id));
    }, now));
  }

  // 2. discovered sources: a publisher seen in 3+ items, not written yet (library_path marks "written").
  //    Task 22 note: nothing in the pipeline creates origin='discovered' sources yet; this is the query.
  const disc = await db
    .select({ src: sources, n: sql<number>`count(${items.id})::int` })
    .from(sources)
    .innerJoin(items, eq(items.sourceId, sources.id))
    .where(and(eq(sources.origin, 'discovered'), eq(sources.visibility, 'public'), isNull(sources.libraryPath)))
    .groupBy(sources.id)
    .having(sql`count(${items.id}) >= ${DISCOVERED_MIN_ITEMS}`);
  for (const { src } of disc) {
    const path = categoryPath(src.category);
    push(pubs, path, pubEntry(src, async () => {
      await db.update(sources).set({ libraryPath: path }).where(eq(sources.id, src.id));
    }, now));
  }

  // 3. article submissions whose item reached a story: candidate company slugs, in order
  const arts = await db
    .select({ sub: submissions, item: items, pub: sources.name, vis: sources.visibility })
    .from(submissions)
    .innerJoin(items, eq(items.id, submissions.itemId))
    .innerJoin(sources, eq(sources.id, items.sourceId))
    .where(and(eq(submissions.kind, 'article'), inArray(submissions.status, ['ingested']), isNull(submissions.commitSha), inArray(items.status, ['storied', 'ingested'])));
  for (const { sub, item, pub, vis } of arts) {
    if (vis !== 'public' || item.kind === 'pdf' || item.origin === 'pdf') continue;
    const st = await db.select({ subjects: stories.subjects }).from(stories).where(eq(stories.itemId, item.id));
    const cands = [...item.companySlugs, ...st.flatMap((s) => s.subjects)].map(safeSlug).filter((x): x is string => !!x);
    const url = item.url || sub.normalizedUrl || '';
    if (!cands.length || !url) continue;
    const uniq = [...new Set(cands)];
    articles.push({ entry: {
      url,
      cands: uniq,
      line: () => coverageBullet(pub, item.title === item.url ? '' : item.title, url, day(item.publishedAt ?? now)),
      done: async (sha) => { await db.update(submissions).set({ commitSha: sha }).where(eq(submissions.id, sub.id)); },
    } });
  }
  return { pubs, articles };
}

// ---- The write ---------------------------------------------------------------------------------

export async function writeBack(ctx: RunCtx, runKey: string, env: Env = process.env, fetcher: typeof fetch = ctx.fetcher): Promise<WriteBackResult> {
  const out: WriteBackResult = { commits: [] };
  const say = async (l: string) => {
    try { await ctx.log(l); } catch (e) { console.error('write-back: log failed', e); }
  };
  try {
    const token = env.GITHUB_TOKEN;
    if (!token) {
      await say('write-back skipped: no GITHUB_TOKEN');
      return out;
    }
    const { pubs, articles } = await collect(ctx);
    if (!pubs.size && !articles.length) return out;
    const gh = new Gh(fetcher, token, env.GITHUB_REPO || DEFAULT_REPO, env.LIBRARY_BRANCH || '');
    if (!gh.branch) gh.branch = await gh.defaultBranch();

    // Resolve each article to the first candidate company that has a library file.
    const byFile: Collected = new Map(pubs);
    for (const a of articles) {
      const cands = a.entry.cands ?? [];
      let placed = false;
      for (const slug of cands) {
        const path = `library/companies/${slug}.md`;
        if (await gh.get(path)) { push(byFile, path, a.entry); placed = true; break; }
      }
      if (!placed) await say(`write-back: no company file for ${a.entry.url}, left for later`);
    }

    for (const [path, entries] of byFile) {
      try {
        const sha = await commitFile(gh, path, entries, runKey);
        if (sha === null) continue;
        if (sha !== ALREADY_PRESENT) out.commits.push({ path, sha });
        await say(sha === ALREADY_PRESENT ? `write-back: ${path} already lists ${entries.length} row(s)` : `write-back: ${path} -> ${sha.slice(0, 7)} (${entries.length} row${entries.length > 1 ? 's' : ''})`);
        for (const e of entries) await e.done(sha);
      } catch (e) {
        await say(`write-back: ${path} failed: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  } catch (e) {
    await say(`write-back failed: ${e instanceof Error ? e.message : String(e)}`);
  }
  return out;
}

const keyOf = (u: string): string => {
  let d = u;
  try { d = decodeURI(u); } catch { /* keep as is */ }
  return normalizeUrl(d) ?? d;
};
/** Every URL the file already holds (link targets and bare URLs), decoded and normalised, so an
 *  escaped URL matches its written form and a prefix of a longer URL does not match it. */
export function urlsIn(md: string): Set<string> {
  const out = new Set<string>();
  for (const m of md.matchAll(/https?:\/\/[^\s|<>\]]+/g)) {
    let t = m[0];
    // the closing paren of a [text](url) link, or trailing punctuation, is not part of the URL
    while (/[).,;:]$/.test(t)) {
      if (t.endsWith(')') && (t.match(/\(/g) ?? []).length >= (t.match(/\)/g) ?? []).length) break;
      t = t.slice(0, -1);
    }
    out.add(keyOf(t));
  }
  return out;
}

/**
 * GET, append, PUT; one retry from a fresh read on 409. Returns the commit sha, ALREADY_PRESENT, or null (file missing). */
// Commit message: one commit per file per run. With several rows the message names the first URL:
// `library: add <first-url> and N more (run <key>)`.
async function commitFile(gh: Gh, path: string, entries: Entry[], runKey: string): Promise<string | null> {
  const message = entries.length === 1
    ? `library: add ${entries[0]!.url} (run ${runKey})`
    : `library: add ${entries[0]!.url} and ${entries.length - 1} more (run ${runKey})`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const file = await gh.get(path);
    if (!file) throw new Error('file does not exist');
    const have = urlsIn(file.text);
    const fresh = entries.filter((e) => !have.has(keyOf(e.url)));
    if (!fresh.length) return ALREADY_PRESENT;
    let text: string;
    if (path.startsWith('library/publications/')) {
      text = appendPublicationRows(file.text, (header) =>
        fresh.map((e) => publicationRow(header, e.pub!())));
    } else {
      text = appendCoverageBullets(file.text, fresh.map((e) => e.line()));
    }
    const r = await gh.put(path, text, file.sha, message);
    if (r !== 'conflict') return r;
  }
  throw new Error('409 conflict twice');
}
