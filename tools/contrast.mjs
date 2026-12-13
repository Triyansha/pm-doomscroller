#!/usr/bin/env node
// Contrast gate (Task 33, PRD §3.15 A2 AC1): text >= 4.5:1, icons / chart marks / focus rings >= 3:1,
// for the app chrome (dark) and for every Hallmark story theme in use (light and dark ones).
// Usage: node tools/contrast.mjs [--all] [--json]
//   default: the chrome plus the themes named by a story in prototype/src/data/stories (what ships)
//   --all:   every theme in prototype/src/data/hallmark-themes.json (the pool the pipeline can pick from)
// Exits 1 listing `theme token-pair ratio need` for each pair below its threshold.
// The pairs mirror how styles.css uses the tokens (text on --paper / --paper-2, accent as text and
// as a mark, --accent-ink on --accent, the focus ring = --ink on a story, --focus on the chrome).
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseColor as parse, contrast, accentText, over } from './color.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const themes = JSON.parse(readFileSync(path.join(root, 'prototype/src/data/hallmark-themes.json'), 'utf8'));
const css = readFileSync(path.join(root, 'prototype/src/styles.css'), 'utf8');
const argv = process.argv.slice(2);

const fails = [];
let checked = 0;
function check(theme, fgName, fg, bgName, bg, need, why) {
  if (!fg || !bg) return; // token absent or not a plain colour: nothing to judge
  const r = contrast(fg, bg);
  checked++;
  if (r + 1e-9 < need) fails.push({ theme, pair: `${fgName} on ${bgName}`, ratio: Math.round(r * 100) / 100, need, use: why });
}

// ---- story themes ----
function storyThemes() {
  if (argv.includes('--all')) return Object.keys(themes);
  const dir = path.join(root, 'prototype/src/data/stories');
  const used = new Set();
  for (const f of readdirSync(dir)) for (const m of readFileSync(path.join(dir, f), 'utf8').matchAll(/theme:\s*['"]([a-z0-9-]+)['"]/g)) used.add(m[1]);
  return [...used].sort();
}
for (const slug of storyThemes()) {
  const t = themes[slug];
  if (!t) { fails.push({ theme: slug, pair: 'theme missing from hallmark-themes.json', ratio: 0, need: 0, use: '' }); continue; }
  // same fallbacks as prototype/src/theme.ts
  const tok = (...k) => parse(k.map((x) => t[x]).find(Boolean));
  const paper = tok('--color-paper'), paper2 = tok('--color-paper-2', '--color-paper');
  const ink = tok('--color-ink'), ink2 = tok('--color-ink-2', '--color-ink'), muted = tok('--color-muted', '--color-ink-2');
  const accent = tok('--color-accent'), accentInk = tok('--color-accent-ink', '--color-paper');
  // accents as text / marks are the derived --accent-fg / --accent-2-fg (what styles.css uses), not the raw fills
  const fg = accentText(t);
  const accentFg = parse(fg.accentFg), accent2Fg = parse(fg.accent2Fg);
  for (const [bn, bg] of [['paper', paper], ['paper-2', paper2]]) {
    check(slug, 'ink', ink, bn, bg, 4.5, 'text');
    check(slug, 'ink-2', ink2, bn, bg, 4.5, 'text');
    check(slug, 'muted', muted, bn, bg, 4.5, 'text');
    check(slug, 'accent-fg', accentFg, bn, bg, 4.5, 'accent text (big numbers, links, hover) and marks');
    check(slug, 'accent-2-fg', accent2Fg, bn, bg, 4.5, 'second accent text (test badge, vs value) and marks');
    check(slug, 'ink', ink, bn, bg, 3, 'focus ring (outline uses --ink inside a story)');
  }
  check(slug, 'accent-ink', accentInk, 'accent', accent, 4.5, 'text on accent fills (map pill, stance, hotspots)');
}

// ---- app chrome: :root tokens ----
const rootBlock = css.match(/:root\s*\{([^}]*)\}/)[1];
const c = {};
for (const m of rootBlock.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) c[m[1]] = parse(m[2]);
for (const bn of ['chrome', 'chrome-2']) {
  const bg = c[bn];
  check('chrome', 'chrome-ink', c['chrome-ink'], bn, bg, 4.5, 'text');
  check('chrome', 'chrome-muted', c['chrome-muted'], bn, bg, 4.5, 'secondary text');
  check('chrome', 'signal', c.signal, bn, bg, 4.5, 'signal as text and mark');
  check('chrome', 'ok', c.ok, bn, bg, 4.5, 'status text');
  check('chrome', 'bad', c.bad, bn, bg, 4.5, 'error text');
  check('chrome', 'focus', c.focus, bn, bg, 3, 'focus ring');
}
// business-model cards and logo tiles (company pages, round 3)
for (const bn of ['bm-card', 'bm-tile']) {
  check('chrome', 'chrome-ink', c['chrome-ink'], bn, c[bn], 4.5, 'text and marks on a business-model card or tile');
  check('chrome', 'chrome-muted', c['chrome-muted'], bn, c[bn], 4.5, 'secondary text and monograms on a card or tile');
  check('chrome', 'focus', c.focus, bn, c[bn], 3, 'focus ring on a card');
}
check('chrome', 'signal', c.signal, 'bm-card', c['bm-card'], 4.5, 'See N stories on a card');
check('chrome', 'ok', c.ok, 'bm-card', c['bm-card'], 4.5, 'share up on a card');
check('chrome', 'bm-bet', c['bm-bet'], 'bm-card', c['bm-card'], 4.5, 'Why we call it a bet');
check('chrome', '#111', parse('#111'), 'signal', c.signal, 4.5, 'text on solid signal buttons');
check('chrome', 'chrome', c.chrome, 'chrome-ink', c['chrome-ink'], 4.5, 'toast text');
check('chrome', 'chrome-ink', c['chrome-ink'], 'chrome', c.chrome, 3, 'cost meter marker');

// ---- glass chrome (D1): the strip, tags, menu and duckling over each story paper in use ----
// The glass is light over a light paper and dark over a dark one, tinted with the paper's hue (Chrome.tsx tintOf).
// Its tint is composited over the paper and over a blur of paper and ink (a heading under the strip), and its ink,
// second ink, accent and flame are judged against both. Tokens mirror styles.css .band-light / .band-dark.
const mixc = (a, b) => [0, 1, 2].map((i) => (a[i] + b[i]) / 2).concat(1);
for (const slug of storyThemes()) {
  const t = themes[slug];
  if (!t) continue;
  const paper = parse(t['--color-paper']), ink = parse(t['--color-ink']);
  const pm = /oklch\(\s*([\d.]+)%?\s+([\d.]+)\s+([\d.]+)/.exec(t['--color-paper'] || ''), im = /oklch\(\s*([\d.]+)/.exec(t['--color-ink'] || '');
  if (!paper || !ink || !pm || !im) continue;
  const light = +pm[1] > +im[1];
  const h = +pm[2] > 0.004 ? Math.round(+pm[3]) : light ? 88 : 260;
  const band = light
    ? { tint: `oklch(97% 0.01 ${h} / 0.72)`, ink: `oklch(20% 0.012 ${h})`, ink2: `oklch(34% 0.012 ${h})`, signal: c['signal-l'], on: c['on-signal-l'], flame: c['flame-l'] }
    : { tint: `oklch(20% 0.014 ${h} / 0.76)`, ink: `oklch(97% 0.005 ${h})`, ink2: `oklch(84% 0.01 ${h})`, signal: c.signal, on: c['on-signal'], flame: c.flame };
  const tint = parse(band.tint);
  for (const [bn, under] of [['paper', paper], ['paper+ink blur', mixc(paper, ink)]]) {
    const bg = over(tint, under);
    const name = `glass-${light ? 'light' : 'dark'} on ${bn}`;
    check(slug, 'g-ink', parse(band.ink), name, bg, 4.5, 'strip name, menu rows, tags');
    check(slug, 'g-ink-2', parse(band.ink2), name, bg, 4.5, 'menu sub-lines and labels');
    check(slug, 'g-signal', band.signal, name, bg, 3, 'lane dot, level meter, selected lane (a control)');
    if (bn === 'paper') check(slug, 'g-flame', band.flame, name, bg, 3, 'streak flame (decorative beside the number; judged on the paper)');
    check(slug, 'g-ink', parse(band.ink), name, bg, 3, 'focus ring inside the glass');
  }
  check(slug, 'g-on-signal', band.on, 'g-signal', band.signal, 4.5, 'selected lane text, Add icon');
}
if (argv.includes('--json')) console.log(JSON.stringify(fails));
else {
  for (const f of fails) console.log(`${f.theme}  ${f.pair}  ${f.ratio}:1  (need ${f.need}:1)  ${f.use}`);
  console.log(`contrast: ${checked} pairs checked, ${fails.length} below threshold`);
}
process.exit(fails.length ? 1 : 0);
