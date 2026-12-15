// Editorial lint for stories: the one gate every story passes before a reader sees it.
// Used by tools/lint-stories.ts (CI on hand-written stories), the feed generator's collect step
// (server/pipeline/collect.ts) and the PDF story job (server/pdf/job.ts).
//
// Rule ids are fixed strings: the generator prompt and the retry-with-errors flow quote them.
//   content:   banned, emoji, middot, eyebrow, word-limit, quote-length, attribution, grounding-url, grounding-number
//   structure: length, slide1, mindmap-slot, mindmap-center, mindmap-target, cue, cue-stack, hook-repeat,
//              dup-id, last-opinion, closing-repeat, callit, timeline, evidence, flow
//   metadata:  basis, related (a warning; the caller drops the unknown id)
//
// Sources: specs/PRD-v2.md (Global Constraints, S1-S5, E1-E2, L1) and specs/tech-design.md §4.7.
// The input is assumed to have passed parseStory (shared/schema.ts) already: this checks rules, not shape.
import type { Slide, Story } from './schema.js';
import BANNED from './banned-phrases.json' with { type: 'json' };

export interface LintIssue {
  rule: string;
  slideId?: string;
  text: string;
}
export interface LintReport {
  ok: boolean;
  errors: LintIssue[];
  warnings: LintIssue[];
}
export interface LintContext {
  /** Extracted source text. When given, numbers on `reported` slides must appear in it. */
  sourceText?: string;
  /** When given, every cite/source URL must be in this set (the story's own source URL always is). */
  allowedUrls?: Set<string>;
  /** When given, `related` ids outside this set produce a warning. */
  knownStoryIds?: Set<string>;
  /** Extra banned patterns, matched against normalised text. */
  bannedExtra?: RegExp[];
}

// ---------- limits (PRD-v2 Global Constraints) ----------
export const LIMITS = {
  slides: [8, 60],
  firstHeading: 9,
  firstParagraph: 40,
  heading: 10,
  paragraph: 55,
  center: 10,
  label: 4,
  gist: 18,
  branches: [5, 7],
  hook: 9,
  flowLabel: 5,
  edgeLabel: 3,
  flowNodes: [4, 8],
  flowRange: [10, 90],
  flowSpacing: 22,
  why: 45,
  stance: 35,
  debate: [3, 4],
  quote: 25,
  pathBullet: 9,
  timeline: [4, 7],
  evidence: [3, 5],
  callitOptions: 3,
} as const;

// ---------- text helpers ----------
/** NFKC, curly -> straight quotes, collapsed whitespace. Runs before every string rule. */
export function normalizeText(s: string): string {
  return normalizeKeepLines(s).replace(/\s+/g, ' ').trim();
}
function normalizeKeepLines(s: string): string {
  return s
    .normalize('NFKC')
    .replace(/[‘’‚‛′`´]/g, "'")
    .replace(/[“”„‟″]/g, '"');
}
export const wordCount = (s = '') => normalizeText(s).split(' ').filter(Boolean).length;

interface BannedEntry {
  text: string;
  caseSensitive?: boolean;
  prefix?: boolean;
}
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Word-boundary regex for a banned phrase; hyphens and spaces inside the phrase match each other. */
export function bannedRegex(e: BannedEntry): RegExp {
  // apostrophes are optional so "its important to note" is caught too
  const body = normalizeText(e.text).split(/[\s-]+/).map((w) => escapeRe(w).replace(/'/g, "'?")).join('[\\s-]+');
  return new RegExp(`(?<![\\w])${body}${e.prefix ? '\\w*' : '(?![\\w])'}`, e.caseSensitive ? '' : 'i');
}
const BANNED_RES: { re: RegExp; text: string }[] = (BANNED.phrases as BannedEntry[]).map((e) => ({ re: bannedRegex(e), text: e.text }));

const EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}️/u;
const MIDDOT = /\S\s*[·•∙⋅]\s*\S/;

/** A short ALL-CAPS or Title-Case first line followed by a line break (a kicker over the real text). */
function isEyebrow(raw: string): boolean {
  const lines = normalizeKeepLines(raw).split(/\r?\n/);
  if (lines.length < 2) return false;
  const first = lines[0].trim();
  const rest = lines.slice(1).join(' ').trim();
  if (!first || !rest || /[.!?]$/.test(first)) return false;
  const ws = first.replace(/:$/, '').split(/\s+/).filter(Boolean);
  if (ws.length > 5) return false;
  const letters = first.replace(/[^A-Za-z]/g, '');
  const allCaps = letters.length >= 2 && letters === letters.toUpperCase();
  const titleCase = ws.every((w) => /^[^a-z]/.test(w));
  return allCaps || titleCase;
}

// Attribution lead-ins (PRD-v2 L1 AC2). Text slides also keep the prototype's softer first-person
// openers for interpretation, which the old lint accepted.
const INTERP_ITEM = /^(my read\b|here's the catch\b|i think\b)/i;
const INTERP_SLIDE = /^(my read\b|here's the catch\b|i think\b|my take\b|i'd\b|i would\b)/i;
const TEST_LEAD = /^(try this\b|to find out\b)/i;
const REPORT_VERB =
  /\b(says?|said|tells?|told|reports?|reported|reporting|argues?|argued|writes?|wrote|according to|announced?|announces|claims?|claimed|notes?|noted|explains?|explained|describes?|described|estimates?|estimated|disclosed|confirm(s|ed)?|filings?|shows?|showed)\b/i;

/** Does this sentence name its source: publisher, author, a subject/mention company, or a reporting verb? */
function namesSource(text: string, story: Story): boolean {
  const t = normalizeText(text).toLowerCase();
  if (REPORT_VERB.test(t)) return true;
  const names = new Set<string>();
  const add = (n?: string) => {
    const v = (n || '').trim().toLowerCase();
    if (v.length >= 2) names.add(v);
  };
  add(story.source.publisher);
  for (const a of (story.source.author || '').split(/,|\band\b|&/)) {
    const parts = a.trim().split(/\s+/);
    add(a);
    if (parts.length > 1) add(parts[parts.length - 1]);
  }
  for (const slug of [...story.subjects, ...(story.mentions || [])]) {
    add(slug);
    add(slug.replace(/-/g, ' '));
    add(slug.replace(/-/g, ''));
  }
  for (const n of names) if (new RegExp(`(?<![\\w])${escapeRe(n)}`).test(t)) return true;
  return false;
}

const NUM_TOKEN = /\$?\d[\d,.]*%?[KMB]?/g;
/** "$1,200.", "12.5%", "$7B" -> "1200", "12.5", "7". */
function coreNumber(tok: string): string {
  return tok.replace(/^\$/, '').replace(/[KMB]$/, '').replace(/%$/, '').replace(/[.,]+$/, '').replace(/,/g, '');
}
function normalizeSource(s: string): string {
  return normalizeText(s).replace(/(\d),(?=\d{3}\b)/g, '$1');
}
function numberInSource(core: string, src: string): boolean {
  if (!core) return true;
  return new RegExp(`(?<!\\d)(?<!\\d\\.)${escapeRe(core)}(?!\\d)(?!\\.\\d)`).test(src);
}

const normUrl = (u: string) => u.trim().replace(/#.*$/, '').replace(/\/+$/, '');
const bare = (s: string) => normalizeText(s).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();

// Content words: the words that carry meaning, with a crude plural/-ing/-ed fold so "limits" and "limit" match.
const STOP = new Set('the a an of to and in on for is are was were it its this that with your you be by at as or from not but they their them our we his her so if do does did has have had can will just more most less than then into out up off over what who how why when'.split(' '));
const stem = (w: string) => w.replace(/(ing|ed|es|s)$/, '');
const contentWords = (s: string) => new Set(bare(s).split(' ').filter((w) => w.length > 2 && !STOP.has(w)).map(stem));
/**
 * The takeaway line (hook) restates the heading when most of its meaning words are the heading's
 * (owner, 2026-12-12: the heading summarises or opens a question; the hook is the PM "so what").
 */
export function restates(hook: string, heading: string): boolean {
  const h = contentWords(hook);
  const t = contentWords(heading);
  const shared = [...h].filter((w) => t.has(w)).length;
  return shared >= 2 && shared / Math.min(h.size, t.size) >= 0.5;
}

// Keys whose string values are identifiers, enums or links, not reader-facing copy.
const NON_COPY = new Set(['id', 'kind', 'type', 'basis', 'icon', 'tone', 'target', 'url', 'img', 'creditUrl', 'from', 'to', 'theme', 'chose']);

/** Every reader-facing string in a value, with the key path it came from. */
function strings(v: unknown, path: string, out: { path: string; text: string }[] = []) {
  if (typeof v === 'string') out.push({ path, text: v });
  else if (Array.isArray(v)) v.forEach((x, i) => strings(x, `${path}[${i}]`, out));
  else if (v && typeof v === 'object')
    for (const [k, x] of Object.entries(v)) if (!NON_COPY.has(k)) strings(x, path ? `${path}.${k}` : k, out);
  return out;
}

const clip = (s: string, n = 80) => {
  const t = normalizeText(s);
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

// ---------- the lint ----------
export function lintStory(story: Story, ctx: LintContext = {}): LintReport {
  const errors: LintIssue[] = [];
  const warnings: LintIssue[] = [];
  const err = (rule: string, slideId: string | undefined, text: string) => errors.push({ rule, slideId, text });
  const warn = (rule: string, slideId: string | undefined, text: string) => warnings.push({ rule, slideId, text });
  const slides = story.slides;
  const ids = new Set(slides.map((s) => s.id));

  // --- content rules on every reader-facing string ---
  // The source ref is the original's own metadata (its real title), so only the story's copy is checked.
  const copy = [
    ...strings({ simulated: story.simulated }, '').map((x) => ({ ...x, slideId: undefined as string | undefined })),
    ...slides.flatMap((s) => strings(s, '').map((x) => ({ ...x, slideId: s.id as string | undefined }))),
  ];
  const extra = ctx.bannedExtra || [];
  for (const { path, text, slideId } of copy) {
    const t = normalizeText(text);
    for (const b of BANNED_RES) if (b.re.test(t)) err('banned', slideId, `"${b.text}" in ${path}: "${clip(text)}"`);
    for (const re of extra) if (re.test(t)) err('banned', slideId, `${re} in ${path}: "${clip(text)}"`);
    if (EMOJI.test(t)) err('emoji', slideId, `emoji in ${path}: "${clip(text)}"`);
    if (MIDDOT.test(t)) err('middot', slideId, `middle-dot meta string in ${path}: "${clip(text)}"`);
    if (isEyebrow(text)) err('eyebrow', slideId, `eyebrow line in ${path}: "${clip(text)}"`);
  }

  // --- story-level structure ---
  const [lo, hi] = LIMITS.slides;
  if (slides.length < lo || slides.length > hi) err('length', undefined, `${slides.length} slides; a story has ${lo}-${hi}`);

  const seen = new Set<string>();
  for (const s of slides) {
    if (seen.has(s.id)) err('dup-id', s.id, `slide id "${s.id}" is used more than once`);
    seen.add(s.id);
  }

  const first = slides[0];
  if (!first || first.kind !== 'text') err('slide1', first?.id, 'slide 1 must be a text slide');
  else {
    if (!first.p) err('slide1', first.id, 'slide 1 needs a paragraph with the central idea');
    if (!first.hook || !first.icon) err('slide1', first.id, 'slide 1 needs a hook and an icon');
  }

  const second = slides[1];
  if (!second || second.kind !== 'mindmap') err('mindmap-slot', second?.id, 'slide 2 must be the core-idea mindmap');
  else {
    const n = second.branches.length;
    const [bmin, bmax] = LIMITS.branches;
    if (n < bmin || n > bmax) err('mindmap-slot', second.id, `core-idea map has ${n} branches; it needs ${bmin}-${bmax}`);
  }

  const last = slides[slides.length - 1];
  if (!last || last.kind !== 'opinion') err('last-opinion', last?.id, 'the last slide must be the opinion');
  else {
    const [dmin, dmax] = LIMITS.debate;
    if (last.debate.length < dmin || last.debate.length > dmax) err('last-opinion', last.id, `${last.debate.length} debate prompts; the opinion needs ${dmin}-${dmax}`);
    // The closing takeaway must add something new, never restate the opening (owner, 2026-12-15).
    if (first && first.kind === 'text') {
      const opening = [first.h, first.hook, first.p].filter((x): x is string => !!x);
      if (opening.some((o) => restates(last.stance, o)))
        err('closing-repeat', last.id, `the closing stance restates slide 1; end on a new insight: "${clip(last.stance)}"`);
    }
  }

  if (ctx.knownStoryIds)
    for (const r of story.related || []) if (!ctx.knownStoryIds.has(r)) warn('related', undefined, `related story "${r}" does not exist; it will be dropped`);

  // --- grounding ---
  const allowed = ctx.allowedUrls ? new Set([...ctx.allowedUrls, story.source.url].map(normUrl)) : null;
  const checkUrl = (url: string | undefined, slideId: string, where: string) => {
    if (allowed && url && !allowed.has(normUrl(url))) err('grounding-url', slideId, `${where} URL is not in the source item or the library: ${url}`);
  };
  const src = ctx.sourceText !== undefined ? normalizeSource(ctx.sourceText) : null;
  const checkNumbers = (text: string | undefined, slideId: string, where: string) => {
    if (src === null || !text) return;
    for (const tok of normalizeText(text).match(NUM_TOKEN) || []) {
      const core = coreNumber(tok);
      if (!numberInSource(core, src)) err('grounding-number', slideId, `${where}: "${tok}" does not appear in the source text`);
    }
  };

  // --- per slide ---
  slides.forEach((s: Slide, i) => {
    const id = s.id;
    const hMax = i === 0 ? LIMITS.firstHeading : LIMITS.heading;
    const pMax = i === 0 ? LIMITS.firstParagraph : LIMITS.paragraph;
    const limit = (text: string | undefined, max: number, what: string) => {
      const n = wordCount(text);
      if (text && n > max) err('word-limit', id, `${what} is ${n} words (max ${max}): "${clip(text)}"`);
    };
    limit(s.h, hMax, 'heading');
    limit(s.p, pMax, 'paragraph');
    checkUrl(s.cite?.url, id, 'cite');

    if (i > 0 && (s.kind === 'text' || s.kind === 'metric' || s.kind === 'paths') && !s.basis)
      err('basis', id, `${s.kind} slide needs a basis (reported, interpretation or test)`);

    if (s.basis === 'reported') {
      // the slide's own claims; link labels, quote speakers and per-item/per-event text are handled apart
      const { cite: _c, ...own } = s as Slide & { events?: unknown; items?: unknown; quote?: { text: string } };
      void _c;
      const claims = { ...own, events: undefined, items: undefined, quote: 'quote' in own ? own.quote?.text : undefined };
      for (const { path, text } of strings(claims, '')) checkNumbers(text, id, path);
    }

    switch (s.kind) {
      case 'text': {
        if (i > 0 && (!s.icon || !s.hook)) err('cue', id, 'every text slide after slide 1 needs an icon and a hook');
        limit(s.hook, LIMITS.hook, 'hook');
        if (s.hook && s.h) {
          const a = bare(s.hook);
          const b = bare(s.h);
          if (a === b || (a.split(' ').length >= 3 && b.includes(a)) || (b.split(' ').length >= 3 && a.includes(b)) || restates(s.hook, s.h))
            err('hook-repeat', id, `hook repeats the heading; it should be the PM "so what": "${clip(s.hook)}"`);
        }
        const cues = [s.quote && 'quote', s.compare && 'compare', (s.big || s.bigLabel) && 'big'].filter(Boolean);
        if (cues.length > 1) err('cue-stack', id, `one cue per slide; this has ${cues.join(' + ')}`);
        if (s.quote) {
          const n = wordCount(s.quote.text);
          if (n > LIMITS.quote) err('quote-length', id, `quote is ${n} words (max ${LIMITS.quote})`);
          if (!s.quote.who.trim()) err('attribution', id, 'quote needs who said it');
        }
        if (s.p) {
          const p = normalizeText(s.p);
          if (s.basis === 'interpretation' && !INTERP_SLIDE.test(p)) err('attribution', id, `interpretation should open with "My read:", "Here's the catch:" or "I think": "${clip(p, 50)}"`);
          if (s.basis === 'test' && !TEST_LEAD.test(p)) err('attribution', id, `test should open with "Try this:" or "To find out": "${clip(p, 50)}"`);
          if (s.basis === 'reported' && !namesSource(`${s.h} ${s.p} ${s.quote?.who || ''}`, story))
            warn('attribution', id, 'reported slide does not name its source in the wording');
        }
        break;
      }
      case 'mindmap': {
        limit(s.center, LIMITS.center, 'mind map center');
        if (!centerIsClaim(s.center)) err('mindmap-center', id, `center "${s.center}" is a topic, not a claim; write a short claim with a verb`);
        s.branches.forEach((b, j) => {
          if (!ids.has(b.target)) err('mindmap-target', id, `branch "${b.label}" points to missing slide "${b.target}"`);
          if (!b.gist.trim()) err('mindmap-slot', id, `branch "${b.label}" needs a gist`);
          limit(b.label, LIMITS.label, 'branch label');
          limit(b.gist, LIMITS.gist, 'branch gist');
          for (const l of b.links || []) if (l === j || l < 0 || l >= s.branches.length) err('mindmap-slot', id, `branch "${b.label}" links to missing branch ${l}`);
        });
        break;
      }
      case 'callit': {
        const correct = s.options.filter((o) => o.correct).length;
        if (s.options.length !== LIMITS.callitOptions) err('callit', id, `${s.options.length} options; a callit has exactly ${LIMITS.callitOptions}`);
        if (correct !== 1) err('callit', id, `${correct} correct options; a callit has exactly 1`);
        s.options.forEach((o) => limit(o.why, LIMITS.why, 'option why'));
        break;
      }
      case 'timeline': {
        const [a, b] = LIMITS.timeline;
        if (s.events.length < a || s.events.length > b) err('timeline', id, `${s.events.length} events; a timeline has ${a}-${b}`);
        s.events.forEach((e) => {
          checkUrl(e.source?.url, id, 'event source');
          if (e.basis === 'reported') {
            checkNumbers(e.label, id, 'event label');
            checkNumbers(e.detail, id, 'event detail');
          }
        });
        break;
      }
      case 'evidence': {
        const [a, b] = LIMITS.evidence;
        if (s.items.length < a || s.items.length > b) err('evidence', id, `${s.items.length} items; evidence has ${a}-${b}`);
        s.items.forEach((it) => {
          const t = normalizeText(it.text);
          checkUrl(it.source?.url, id, 'evidence source');
          if (it.basis === 'interpretation' && !INTERP_ITEM.test(t)) err('attribution', id, `interpretation item must open with "My read:", "Here's the catch:" or "I think": "${clip(t, 50)}"`);
          if (it.basis === 'test' && !TEST_LEAD.test(t)) err('attribution', id, `test item must open with "Try this:" or "To find out": "${clip(t, 50)}"`);
          if (it.basis === 'reported') {
            if (!namesSource(t, story)) err('attribution', id, `reported item names no source: "${clip(t, 50)}"`);
            checkNumbers(it.text, id, 'evidence item');
          }
        });
        break;
      }
      case 'flow': {
        const [a, b] = LIMITS.flowNodes;
        const [rlo, rhi] = LIMITS.flowRange;
        if (s.nodes.length < a || s.nodes.length > b) err('flow', id, `${s.nodes.length} nodes; a flow has ${a}-${b}`);
        const nodeIds = new Set(s.nodes.map((n) => n.id));
        s.nodes.forEach((n, j) => {
          limit(n.label, LIMITS.flowLabel, 'flow node label');
          if (n.x < rlo || n.x > rhi || n.y < rlo || n.y > rhi) err('flow', id, `node "${n.label}" at (${n.x}, ${n.y}) is outside ${rlo}-${rhi}`);
          for (const m of s.nodes.slice(j + 1)) {
            const d = Math.hypot(n.x - m.x, n.y - m.y);
            if (d < LIMITS.flowSpacing) err('flow', id, `nodes "${n.label}" and "${m.label}" are ${d.toFixed(1)} units apart (min ${LIMITS.flowSpacing})`);
          }
        });
        s.edges.forEach((e) => {
          limit(e.label, LIMITS.edgeLabel, 'edge label');
          if (!nodeIds.has(e.from) || !nodeIds.has(e.to)) err('flow', id, `edge ${e.from} -> ${e.to} points to a missing node`);
        });
        break;
      }
      case 'paths': {
        for (const opt of [s.a, s.b]) for (const bullet of [...opt.benefits, ...opt.costs, ...opt.favoredWhen]) limit(bullet, LIMITS.pathBullet, 'path bullet');
        break;
      }
      case 'opinion': {
        limit(s.stance, LIMITS.stance, 'stance');
        break;
      }
      default:
        break;
    }
  });

  return { ok: errors.length === 0, errors, warnings };
}

// A center of 1-2 words with no verb is a topic word ("Agentic commerce"), not a claim (PRD-v2 S4 AC1).
const COMMON_VERBS = new Set(
  'is are was were be been am has have had do does did can could will would should may might must wins win owns own beats beat pays pay sells sell buys buy needs need eats eat kills kill moves move works work breaks break matters matter'.split(' '),
);
function centerIsClaim(center: string): boolean {
  const ws = bare(center).split(' ').filter(Boolean);
  if (ws.length > 2) return true;
  if (ws.length < 2) return false;
  return ws.some((w) => COMMON_VERBS.has(w) || /n't$/.test(w)) || /(s|ed)$/.test(ws[1]);
}
