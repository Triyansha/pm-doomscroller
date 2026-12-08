// The one parser for the Markdown library (library/companies, library/publications).
// Used by tools/build-companies.mjs (app timelines) and tools/seed-sources.ts (source registry).

export interface CompanyEvent {
  date: string;
  title: string;
  url: string;
  kind: 'decision' | 'coverage';
  publisher?: string;
}
export interface CompanyLink { label: string; url: string }
export interface ParsedCompany {
  mission?: string;
  missionUrl?: string;
  primary: CompanyLink[];
  events: CompanyEvent[];
}
export interface ParsedPost { title: string; url: string; date?: string }
export interface ParsedPublication {
  name: string;
  homepage: string;
  feed?: string;
  paywall: 'none' | 'partial' | 'full';
  embedPolicy: 'iframe' | 'reader' | 'external';
  imageReuse: 'press-kit' | 'credit-only' | 'no' | 'unknown';
  posts: ParsedPost[];
  /** True for a row of the write-back "User submissions" table (Task 22); the seed gives these origin 'user'. */
  userSubmitted?: boolean;
}
export interface ParseOpts {
  /** File name used in warnings. */
  file?: string;
  warn?: (msg: string) => void;
}

const unescapeHtml = (t: string) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/** First 12 `key: value` lines of the file, as the original build script read them. */
export function parseFrontmatter(md: string): Record<string, string> {
  return Object.fromEntries([...md.matchAll(/^(\w+):\s*(.*)$/gm)].slice(0, 12).map((m) => [m[1], m[2].trim()]));
}

export function parseCompanyFile(md: string, slug: string, opts: ParseOpts = {}): ParsedCompany {
  const s = md;
  const fm = parseFrontmatter(s);
  const warn = opts.warn ?? ((m: string) => console.warn(m));
  const file = opts.file ?? `${slug}.md`;
  const ml = (s.match(/^\*\*Mission[^*]*:\*\*\s*(.+)$/m) || [])[1] || '';
  const mq = ml.match(/"([^"]+)"/);
  const mu = ml.match(/\]\((https?:[^)\s]+)\)/);
  const primary: CompanyLink[] = [];
  const table = s.split(/## Primary sources/)[1] || '';
  for (const row of table.split('\n').filter((l) => l.startsWith('|') && !/^\|\s*-/.test(l)).slice(1, 9)) {
    const cells = row.split('|').map((c) => c.trim());
    const url = (cells[2] || '').match(/\((https?:[^)\s]+)\)|(https?:\/\/[^\s|)]+)/);
    if (url) primary.push({ label: cells[1].replace(/\*\*/g, ''), url: url[1] || url[2] });
  }
  const section = (h: string) => (s.split(new RegExp(`^## ${h}.*$`, 'm'))[1] || '').split(/^## /m)[0];
  const strip = (t: string) => t.replace(/\*\*/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\s+/g, ' ').trim();
  const events: CompanyEvent[] = [];
  for (const line of section('Decisions worth studying').split('\n').filter((l) => l.startsWith('- '))) {
    const d = line.match(/(\d{4}-\d{2}(?:-\d{2})?)/) || line.match(/\*\*(?:[A-Za-z]+ )?(\d{4})/);
    const bold = line.match(/\*\*(.+?)\*\*/);
    const url = line.match(/\]\((https?:[^)\s]+)\)/);
    if (!d || !url) {
      warn(`${file}: decision skipped (${!url ? 'no parseable URL' : 'no date'}): ${line.slice(0, 80)}`);
      continue;
    }
    const title = strip((bold ? bold[1] : line.slice(2)).replace(/^[^:]*\d{4}[^:]*:\s*/, '')).replace(/[.:]$/, '');
    events.push({ date: d[1], title: title.slice(0, 110), url: url[1], kind: 'decision' });
  }
  for (const line of section('Independent coverage').split('\n').filter((l) => l.startsWith('- '))) {
    for (const lk of line.matchAll(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g)) {
      const pub = strip(line.slice(2).split(/[,\[]/)[0]);
      const after = line.slice(line.indexOf(lk[0]) + lk[0].length, line.indexOf(lk[0]) + lk[0].length + 40);
      const d = after.match(/(\d{4}-\d{2}(?:-\d{2})?|\d{4})/);
      const generic = /^(tag page|coverage|.*stream|topic page|all coverage|archive|here|link)$/i.test(lk[1].trim()) || lk[1].trim().length < 8;
      const title = generic ? `${pub}: everything it has written on ${fm.name || slug}` : lk[1];
      // write-back escapes < and > as entities (Task 22); show them as written
      events.push({ date: d ? d[1] : '', title: unescapeHtml(title).slice(0, 110), url: lk[2], kind: 'coverage', publisher: unescapeHtml(pub).slice(0, 40) });
    }
  }
  const out: ParsedCompany = { primary, events };
  if (mq) {
    out.mission = mq[1];
    out.missionUrl = mu ? mu[1] : '';
  }
  return out;
}

const URL_RE = /https?:\/\/[^\s|)<>`]+/;
/** First https URL in a table cell, trailing punctuation trimmed. */
function firstHttps(cell: string | undefined): string | undefined {
  const m = cell?.match(URL_RE);
  if (!m) return undefined;
  const u = m[0].replace(/[.,;]+$/, '');
  return u.startsWith('https://') ? u : undefined;
}

function paywallOf(v: string): ParsedPublication['paywall'] {
  if (/^(partial|mostly paid)/i.test(v)) return 'partial';
  if (/^(paid|full)/i.test(v)) return 'full';
  return 'none';
}
function embedOf(v: string): ParsedPublication['embedPolicy'] {
  return /^no `?x-frame|will probably load/i.test(v) ? 'iframe' : 'external';
}
function imageOf(v: string): ParsedPublication['imageReuse'] {
  return /credit/i.test(v) ? 'credit-only' : 'unknown';
}

const USER_SUBMISSIONS = /^user submissions$/i;
const decodeSafe = (t: string) => {
  try { return decodeURIComponent(t); } catch { return t; }
};
const splitCells = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

/** One row of the "User submissions" table (columns matched by header name, as write-back writes them). */
function userSubmissionRow(header: string[], cells: string[], warn: (m: string) => void, where: string): ParsedPublication | null {
  const by = (re: RegExp) => cells[header.findIndex((h) => re.test(h))] ?? '';
  const link = by(/link|source|name|homepage/).match(/^\[(.*)\]\((\S+)\)$/);
  const homepage = link ? decodeSafe(link[2]!) : '';
  if (!link || !homepage.startsWith('https://')) {
    warn(`${where}: user submission has no parseable https link, skipped: ${cells.join(' | ').slice(0, 80)}`);
    return null;
  }
  const feedCell = decodeSafe(by(/feed|rss/));
  const pw = by(/paywall/), em = by(/embed/), im = by(/image/);
  return {
    name: unescapeHtml(link[1]!).trim() || new URL(homepage).hostname,
    homepage,
    ...(feedCell.startsWith('https://') ? { feed: feedCell } : {}),
    paywall: pw === 'partial' || pw === 'full' || pw === 'none' ? pw : paywallOf(pw),
    embedPolicy: em === 'iframe' || em === 'reader' || em === 'external' ? em : embedOf(em),
    imageReuse: im === 'press-kit' || im === 'credit-only' || im === 'no' || im === 'unknown' ? im : imageOf(im),
    posts: [],
    userSubmitted: true,
  };
}

/** One entry per `## Name` section that has a Field/Value table with a Homepage row. */
export function parsePublicationFile(md: string, _category: string, opts: ParseOpts = {}): ParsedPublication[] {
  const warn = opts.warn ?? ((m: string) => console.warn(m));
  const file = opts.file ?? `${_category}.md`;
  const lines = md.split('\n');
  const result: ParsedPublication[] = [];
  let cur: ParsedPublication | null = null;
  let fields: Record<string, string> = {};
  let inPosts = false;
  let userMode = false;
  let userHeader: string[] | null = null;
  const finish = () => {
    if (cur && fields.Homepage !== undefined) {
      const home = firstHttps(fields.Homepage);
      if (home) {
        cur.homepage = home;
        const feed = firstHttps(fields['RSS/Atom feed']);
        if (feed) cur.feed = feed;
        cur.paywall = paywallOf(fields.Paywall || '');
        cur.embedPolicy = embedOf(fields.Embedding || '');
        cur.imageReuse = imageOf(fields['Image reuse'] || '');
        result.push(cur);
      } else warn(`${file}: source "${cur.name}" has no parseable homepage URL; skipped`);
    }
    cur = null;
    fields = {};
    inPosts = false;
  };
  lines.forEach((line, i) => {
    const h = line.match(/^## (.+)$/);
    if (h) {
      finish();
      userMode = USER_SUBMISSIONS.test(h[1]!.trim());
      userHeader = null;
      if (userMode) return;
      cur = { name: h[1].trim(), homepage: '', paywall: 'none', embedPolicy: 'external', imageReuse: 'unknown', posts: [] };
      return;
    }
    if (userMode) {
      if (!line.startsWith('|')) return;
      const cells = splitCells(line);
      if (cells.every((c) => /^:?-+:?$/.test(c))) return;
      if (!userHeader) { userHeader = cells.map((c) => c.toLowerCase()); return; }
      const r = userSubmissionRow(userHeader, cells, warn, `${file}:${i + 1}`);
      if (r) result.push(r);
      return;
    }
    if (!cur) return;
    const row = line.match(/^\|\s*([^|]+?)\s*\|\s*(.*?)\s*\|?\s*$/);
    if (row && !/^-+$/.test(row[1]) && row[1] !== 'Field') fields[row[1]] = row[2];
    if (/^\*\*Start here:\*\*/.test(line)) {
      inPosts = true;
      return;
    }
    if (!inPosts) return;
    if (line.startsWith('- ')) {
      const m = line.match(/^- \[(.+?)\]\((https?:\/\/[^)\s]+)\)(?:\s*·\s*(\d{4}-\d{2}(?:-\d{2})?))?/);
      if (!m) {
        warn(`${file}:${i + 1}: post has no parseable URL, skipped: ${line.slice(0, 80)}`);
        return;
      }
      const post: ParsedPost = { title: m[1], url: m[2] };
      if (m[3]) post.date = m[3];
      cur.posts.push(post);
    } else if (line.trim() !== '') inPosts = false;
  });
  finish();
  return result;
}
