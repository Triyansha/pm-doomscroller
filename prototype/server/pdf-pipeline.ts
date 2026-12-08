// Prototype PDF -> story pipeline, served by the Vite dev server on your Mac.
// Send a PDF from the app -> stored privately in prototype/.private -> Claude Code (headless `claude -p`)
// writes a Story from it using specs/story-writing-brief.md -> validated with the editorial rules -> appears in the feed.
// The full build swaps `claude -p` for the cloud generator (Anthropic API, Batch) described in specs/tech-design.md.
import type { Plugin, Connect } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '..', '..'); // project root
const PRIV = path.resolve(__dirname, '..', '.private');
const DIRS = { pdfs: path.join(PRIV, 'pdfs'), jobs: path.join(PRIV, 'jobs'), stories: path.join(PRIV, 'stories') };
const LEDGER = path.join(PRIV, 'ledger.json');
Object.values(DIRS).forEach((d) => fs.mkdirSync(d, { recursive: true }));

type State = 'queued' | 'reading' | 'writing' | 'checking' | 'ready' | 'failed';
interface Job {
  hash: string;
  title: string;
  name: string;
  pages: number;
  words: number;
  pdfDate?: string;
  state: State;
  note: string;
  createdAt: string;
  updatedAt: string;
  storyId?: string;
  slides?: number;
  costUsd?: number;
  attempts: number;
}

const THEMES = ['newsprint', 'lumen', 'midnight', 'blueprint', 'console', 'editorial', 'almanac', 'darkroom'];
const ICONS =
  'cart megaphone scales shield trend-up trend-down users robot money lock lightning target compass eye handshake clock map database gauge warning gift storefront car film search brain plug stack crown ticket flask chat tag fence door puzzle rocket anchor funnel sliders question trophy globe buildings code heart x-circle'.split(
    ' ',
  );
const KINDS = ['text', 'mindmap', 'timeline', 'paths', 'flow', 'screenshot', 'evidence', 'callit', 'metric', 'opinion'];
const BANNED = [/the article describes/i, /the author explores/i, /\bPM tension\b/i, /AI-assisted concept/i, /a question for product strategy/i, /\bdelve/i, /\blandscape\b/i, /game[- ]changer/i, /fast-paced/i, /it'?s important to note/i, /\bin this article\b/i, /\bthe post\b/i, /\bAced\b/i, /\bExponent\b/];

const jobPath = (h: string) => path.join(DIRS.jobs, `${h}.json`);
const readJob = (h: string): Job | null => (fs.existsSync(jobPath(h)) ? JSON.parse(fs.readFileSync(jobPath(h), 'utf8')) : null);
const writeJob = (j: Job) => {
  j.updatedAt = new Date().toISOString();
  fs.writeFileSync(jobPath(j.hash), JSON.stringify(j, null, 1));
};
const companySlugs = () => {
  try {
    const s = fs.readFileSync(path.join(ROOT, 'prototype/src/data/companies.generated.ts'), 'utf8');
    return [...s.matchAll(/"slug": "([^"]+)"/g)].map((m) => m[1]);
  } catch {
    return [];
  }
};
const storyIds = () =>
  fs
    .readdirSync(path.join(ROOT, 'prototype/src/data/stories'))
    .filter((f) => f.endsWith('.ts') && !f.startsWith('index'))
    .map((f) => f.replace('.ts', ''));

function body(req: Connect.IncomingMessage): Promise<string> {
  return new Promise((res, rej) => {
    let d = '';
    req.setEncoding('utf8');
    req.on('data', (c) => (d += c));
    req.on('end', () => res(d));
    req.on('error', rej);
  });
}
const send = (res: import('node:http').ServerResponse, code: number, obj: unknown) => {
  res.statusCode = code;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(obj));
};

// ---------- validation (same rules as tools/lint-stories.ts) ----------
const words = (s = '') => s.trim().split(/\s+/).filter(Boolean).length;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function validate(st: any): string[] {
  const out: string[] = [];
  if (!Array.isArray(st?.slides) || st.slides.length < 10) return ['need at least 10 slides in "slides"'];
  const ids = new Set(st.slides.map((s: { id: string }) => s.id));
  if (ids.size !== st.slides.length) out.push('slide ids must be unique');
  const text = JSON.stringify(st);
  BANNED.forEach((b) => b.test(text) && out.push(`banned phrase ${b}`));
  st.slides.forEach((s: Record<string, any>, i: number) => {
    if (!KINDS.includes(s.kind)) out.push(`#${i} unknown kind ${s.kind}`);
    if (!s.id || !s.h) out.push(`#${i} needs id and h`);
    if (words(s.h) > (i === 0 ? 9 : 11)) out.push(`#${i} heading over the word limit`);
    if (s.p && words(s.p) > 60) out.push(`#${i} paragraph over 60 words`);
    if (s.kind === 'text') {
      if (!s.hook || !s.icon) out.push(`#${i} text slide needs hook and icon`);
      if (s.icon && !ICONS.includes(s.icon)) out.push(`#${i} icon "${s.icon}" is not a CueIcon`);
      if (s.basis === 'interpretation' && s.p && !/^(my read|here's the catch|i think|my take|i'd|i would)/i.test(s.p.trim())) out.push(`#${i} interpretation must start with "My read:"`);
      if (s.basis === 'test' && s.p && !/^(try this|to find out|test it|run )/i.test(s.p.trim())) out.push(`#${i} test must start with "Try this:"`);
    }
    if (s.kind === 'mindmap') {
      if (!Array.isArray(s.branches)) out.push(`#${i} mindmap needs branches`);
      else s.branches.forEach((b: Record<string, string>) => (!ids.has(b.target) ? out.push(`#${i} branch target ${b.target} missing`) : !b.gist && out.push(`#${i} branch ${b.label} needs gist`)));
      if (words(s.center) > 10) out.push(`#${i} mindmap center over 10 words`);
    }
    if (s.kind === 'callit' && !(s.options || []).some((o: { correct: boolean }) => o.correct)) out.push(`#${i} callit needs one correct option`);
    if (s.kind === 'paths' && (!s.a || !s.b)) out.push(`#${i} paths needs a and b`);
    if (s.kind === 'flow' && (!s.nodes || !s.edges)) out.push(`#${i} flow needs nodes and edges`);
    if (s.kind === 'screenshot') out.push(`#${i} no screenshot slides for PDFs`);
  });
  if (st.slides[1]?.kind !== 'mindmap') out.push('slide 2 must be the core-idea mindmap');
  if (st.slides[st.slides.length - 1]?.kind !== 'opinion') out.push('last slide must be the opinion');
  return out;
}

function extractJson(s: string) {
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('no JSON object in the reply');
  return JSON.parse(s.slice(a, b + 1));
}

function runClaude(prompt: string): Promise<{ result: string; cost: number }> {
  return new Promise((resolve, reject) => {
    const p = spawn('claude', ['-p', prompt, '--output-format', 'json', '--model', 'sonnet', '--allowedTools', 'Read WebSearch WebFetch'], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    let err = '';
    const t = setTimeout(() => p.kill('SIGTERM'), 20 * 60 * 1000);
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => {
      clearTimeout(t);
      try {
        const j = JSON.parse(out);
        if (j.is_error) return reject(new Error(j.result || 'claude reported an error'));
        resolve({ result: j.result as string, cost: Number(j.total_cost_usd) || 0 });
      } catch {
        reject(new Error(`claude exited ${code}: ${(err || out).slice(0, 300)}`));
      }
    });
  });
}

function prompt(job: Job, textFile: string, fix?: { previous: string; errors: string[] }) {
  const base = `You are writing one PM Doomscroller story from a private PDF the reader uploaded ("${job.title}", ${job.pages} pages).

Read first, in this order:
1. specs/story-writing-brief.md — follow it exactly (core-idea mind map at slide 2, memory cues on every text slide, attribution in the wording, Aced-style practice moves without ever naming the course, length decided by the material).
2. guide/pm-case-study-guide.md — sections 3, 4, 6 and 7.
3. prototype/src/types.ts — the Story/Slide types and the CueIcon list.
4. prototype/src/data/stories/exa-pricing.ts — one finished story, for tone and density.
5. ${textFile} — the PDF's extracted text. This is your only source for facts about its subject.

Rules for a private PDF:
- Every fact about the PDF's subject must come from the PDF. Name it in the sentence as "this report says…" or by the author/organisation if the PDF names one. Never invent numbers, quotes, dates or names.
- Outside examples are welcome only with a real URL you have checked with WebFetch; put it in "cite".
- No "screenshot" slides. Use "cite" only for outside links.
- Company slugs you may use in "subjects" and "mentions" (only if the PDF is about or mentions them): ${companySlugs().join(', ')}.
- "related" may list ids from: ${storyIds().join(', ')} where the idea genuinely rhymes; otherwise [].
- "theme": one of ${THEMES.join(', ')}.

Output ONLY one JSON object (no markdown fences, no commentary) with keys: theme, subjects, mentions, competencies, related, slides. Do not include id or source; they are filled in for you.`;
  if (!fix) return base;
  return `${base}

Your previous attempt failed these checks; fix every one and output the full corrected JSON object:
- ${fix.errors.slice(0, 40).join('\n- ')}

Previous attempt:
${fix.previous.slice(0, 120000)}`;
}

function ledger(row: { cat: string; usd: number; run: string; note: string }) {
  const rows = fs.existsSync(LEDGER) ? JSON.parse(fs.readFileSync(LEDGER, 'utf8')) : [];
  rows.unshift(row);
  fs.writeFileSync(LEDGER, JSON.stringify(rows, null, 1));
}

let running = false;
async function pump() {
  if (running) return;
  const next = fs
    .readdirSync(DIRS.jobs)
    .filter((f) => f.endsWith('.json'))
    .map((f) => readJob(f.replace('.json', ''))!)
    .filter((j) => j && j.state === 'queued')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  if (!next) return;
  running = true;
  const job = next;
  try {
    const textFile = path.relative(ROOT, path.join(DIRS.jobs, `${job.hash}.txt`));
    job.state = 'reading';
    job.note = 'Reading the PDF and the writing guide';
    writeJob(job);
    job.state = 'writing';
    job.note = 'Writing your story (a few minutes)';
    writeJob(job);
    let { result, cost } = await runClaude(prompt(job, textFile));
    job.attempts = 1;
    let total = cost;
    let story = (() => {
      try {
        return extractJson(result);
      } catch {
        return null;
      }
    })();
    job.state = 'checking';
    job.note = 'Checking it against the editorial rules';
    writeJob(job);
    let errors = story ? validate(story) : ['reply was not a JSON object'];
    if (errors.length) {
      job.state = 'writing';
      job.note = `Fixing ${errors.length} issue${errors.length > 1 ? 's' : ''} the checks found`;
      job.attempts = 2;
      writeJob(job);
      ({ result, cost } = await runClaude(prompt(job, textFile, { previous: result, errors })));
      total += cost;
      story = (() => {
        try {
          return extractJson(result);
        } catch {
          return null;
        }
      })();
      job.state = 'checking';
      job.note = 'Checking again';
      writeJob(job);
      errors = story ? validate(story) : ['reply was not a JSON object'];
    }
    job.costUsd = +total.toFixed(4);
    ledger({ cat: 'PDF stories (Sonnet via Claude Code)', usd: job.costUsd, run: new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }), note: `${job.title}: ${story?.slides?.length || 0} slides` });
    if (errors.length) throw new Error(`still failing checks: ${errors.slice(0, 3).join('; ')}`);
    const id = `pdf-${job.hash.slice(0, 10)}`;
    const full = {
      ...story,
      id,
      theme: THEMES.includes(story.theme) ? story.theme : THEMES[parseInt(job.hash.slice(0, 2), 16) % THEMES.length],
      subjects: (story.subjects || []).filter((s: string) => companySlugs().includes(s)),
      mentions: (story.mentions || []).filter((s: string) => companySlugs().includes(s)),
      competencies: story.competencies?.length ? story.competencies : ['strategy'],
      related: (story.related || []).filter((r: string) => storyIds().includes(r)),
      private: true,
      source: {
        title: job.title,
        url: `/api/pdf/${job.hash}/file`,
        publisher: 'Your PDF',
        date: job.pdfDate || job.createdAt.slice(0, 10),
        embedPolicy: 'iframe',
        paywall: 'free',
      },
    };
    fs.writeFileSync(path.join(DIRS.stories, `${id}.json`), JSON.stringify(full, null, 1));
    Object.assign(job, { state: 'ready', note: 'Ready in your feed', storyId: id, slides: full.slides.length });
    writeJob(job);
  } catch (e) {
    job.state = 'failed';
    job.note = String((e as Error).message || e).slice(0, 240);
    writeJob(job);
  } finally {
    running = false;
    pump();
  }
}

// Stories written before the zod contract carry `source.embeddable: boolean`; map it to `embedPolicy`.
function migrateLegacy(st: { source?: { embeddable?: boolean; embedPolicy?: string } }) {
  const src = st.source;
  if (src && !src.embedPolicy && typeof src.embeddable === 'boolean') {
    src.embedPolicy = src.embeddable ? 'iframe' : 'external';
    delete src.embeddable;
  }
  return st;
}

export function pdfPipeline(): Plugin {
  return {
    name: 'pmds-pdf-pipeline',
    configureServer(server) {
      // resume anything interrupted by a server restart
      for (const f of fs.readdirSync(DIRS.jobs).filter((f) => f.endsWith('.json'))) {
        const j = readJob(f.replace('.json', ''));
        if (j && ['reading', 'writing', 'checking'].includes(j.state)) {
          j.state = 'queued';
          j.note = 'Resuming after a restart';
          writeJob(j);
        }
      }
      pump();
      server.middlewares.use(async (req, res, next) => {
        const url = (req.url || '').split('?')[0];
        if (!url.startsWith('/api/')) return next();
        try {
          if (url === '/api/pdf' && req.method === 'POST') {
            const b = JSON.parse(await body(req));
            if (!/^[a-f0-9]{64}$/.test(b.hash) || typeof b.fileBase64 !== 'string') return send(res, 400, { error: 'bad upload' });
            const existing = readJob(b.hash);
            if (existing && existing.state !== 'failed') return send(res, 200, { job: existing, duplicate: true });
            fs.writeFileSync(path.join(DIRS.pdfs, `${b.hash}.pdf`), Buffer.from(b.fileBase64, 'base64'));
            fs.writeFileSync(path.join(DIRS.jobs, `${b.hash}.txt`), String(b.text || '').slice(0, 400000));
            const now = new Date().toISOString();
            const job: Job = { hash: b.hash, title: String(b.title).slice(0, 140), name: String(b.name).slice(0, 140), pages: +b.pages || 0, words: +b.words || 0, pdfDate: b.pdfDate, state: 'queued', note: 'Queued', createdAt: now, updatedAt: now, attempts: 0 };
            writeJob(job);
            pump();
            return send(res, 200, { job });
          }
          if (url === '/api/pdf' && req.method === 'GET') {
            const jobs = fs.readdirSync(DIRS.jobs).filter((f) => f.endsWith('.json')).map((f) => readJob(f.replace('.json', '')));
            return send(res, 200, { jobs: jobs.sort((a, b) => b!.createdAt.localeCompare(a!.createdAt)) });
          }
          const m = url.match(/^\/api\/pdf\/([a-f0-9]{64})(\/file|\/retry)?$/);
          if (m && m[2] === '/file') {
            const f = path.join(DIRS.pdfs, `${m[1]}.pdf`);
            if (!fs.existsSync(f)) return send(res, 404, { error: 'not found' });
            res.setHeader('content-type', 'application/pdf');
            return fs.createReadStream(f).pipe(res);
          }
          if (m && m[2] === '/retry' && req.method === 'POST') {
            const j = readJob(m[1]);
            if (!j) return send(res, 404, { error: 'not found' });
            Object.assign(j, { state: 'queued', note: 'Queued again', attempts: 0 });
            writeJob(j);
            pump();
            return send(res, 200, { job: j });
          }
          if (m) return send(res, 200, { job: readJob(m[1]) });
          if (url === '/api/stories') {
            const stories = fs.readdirSync(DIRS.stories).filter((f) => f.endsWith('.json')).map((f) => migrateLegacy(JSON.parse(fs.readFileSync(path.join(DIRS.stories, f), 'utf8'))));
            return send(res, 200, { stories });
          }
          if (url === '/api/ledger') return send(res, 200, { rows: fs.existsSync(LEDGER) ? JSON.parse(fs.readFileSync(LEDGER, 'utf8')) : [] });
          return next();
        } catch (e) {
          return send(res, 500, { error: String(e) });
        }
      });
    },
  };
}
