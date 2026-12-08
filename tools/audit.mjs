// Layout audit: visits every slide of every story at each phone size, in a normal pass and a 200%-text pass.
// Usage: node tools/audit.mjs [--url http://localhost:5180/] [--sizes 390x844,360x640] [--story id] [--json]
// Exits 1 on any issue. --json prints { storyId, slideIndex, kind, px }[] (kind: vertical|sideways|overlap).
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const url = arg('url', 'http://localhost:5180/');
const sizes = arg('sizes', '390x844,360x640').split(',').map((s) => s.split('x').map(Number));
const only = arg('story', null);
const asJson = argv.includes('--json');
// --font-stress: force a wide fallback font so Linux-CI-like (or low-end phone) metrics can be tested on a Mac
const fontStress = argv.includes('--font-stress');
const VERT_TOL = 4;

const launch = { channel: 'chrome', headless: true };
if (process.env.CHROME_PATH) { delete launch.channel; launch.executablePath = process.env.CHROME_PATH; }
const b = await chromium.launch(launch);
// A production build shows only the private card unless the browser was unlocked (prototype/src/gate.ts).
const UNLOCKED = { name: 'pmds_unlocked', value: '1', url: new URL(url).origin };
const issues = [];
const errs = [];
let stories = 0;
const zoomLog = [];

for (const [W, H] of sizes) {
  for (const big of [false, true]) {
    const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true });
    await ctx.addCookies([UNLOCKED]); // act as the owner's unlocked browser: no api/ behind vite preview
    const p = await ctx.newPage();
    await p.emulateMedia({ reducedMotion: 'reduce' }); // settle entry animations so geometry is stable
    p.on('pageerror', (e) => errs.push(String(e)));
    await p.goto(url, { waitUntil: 'networkidle' });
    if (fontStress) { await p.addStyleTag({ content: '* { font-family: "DejaVu Sans", Verdana, sans-serif !important; }' }); await p.waitForTimeout(300); }
    if (big) {
      await p.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });
      // Real text zoom: double every element's computed font-size (px-based styles ignore html font-size). Layout width stays put.
      const sizes = await p.evaluate(() => {
        const sel = '.s-p';
        if (!document.querySelector(sel)) return { before: 0, after: 0, n: 0 };
        const before = parseFloat(getComputedStyle(document.querySelector(sel)).fontSize);
        const els = [...document.querySelectorAll('.feed *')];
        const fs = els.map((e) => parseFloat(getComputedStyle(e).fontSize));
        els.forEach((e, i) => e.style.setProperty('font-size', fs[i] * 2 + 'px', 'important'));
        return { before, n: els.length };
      });
      await p.waitForTimeout(300);
      sizes.after = await p.evaluate(() => { const e = document.querySelector('.s-p'); return e ? parseFloat(getComputedStyle(e).fontSize) : 0; });
      zoomLog.push(`${W}x${H}: .s-p font-size ${sizes.before}px -> ${sizes.after}px (${sizes.n} elements doubled)`);
    }
    const ids = await p.evaluate(() => [...document.querySelectorAll('.feed-item[data-id]')].map((e) => e.dataset.id));
    const list = only ? ids.filter((i) => i === only) : ids;
    if (!list.length) issues.push({ storyId: only || '*', slideIndex: -1, size: `${W}x${H}`, kind: 'no-stories', px: 0, detail: 'no stories found' });
    if (!W || (W === sizes[0][0] && !big)) stories = list.length;
    for (const id of list) {
      const si = ids.indexOf(id);
      const count = await p.evaluate((si) => { const it = document.querySelectorAll('.feed-item[data-id]')[si]; document.querySelector('.feed').scrollTo({ top: it.offsetTop }); return it.querySelectorAll('.slide').length; }, si);
      for (let sl = 0; sl < count; sl++) {
        await p.evaluate(([si, sl]) => { const tr = document.querySelectorAll('.feed-item[data-id]')[si].querySelector('.track'); tr.scrollTo({ left: sl * tr.clientWidth, behavior: 'instant' }); }, [si, sl]);
        await p.waitForTimeout(sl === 0 ? 250 : 60);
        const r = await p.evaluate(([si, sl]) => {
          const it = document.querySelectorAll('.feed-item[data-id]')[si];
          const slide = it.querySelectorAll('.slide')[sl];
          const inner = slide.querySelector('.slide-inner');
          const ox = getComputedStyle(inner).overflowX;
          const out = { vertical: inner.scrollHeight - inner.clientHeight, sideways: ['clip', 'hidden'].includes(ox) ? 0 : inner.scrollWidth - inner.clientWidth, overlaps: [], offscreen: [] };
          // sideways also: any descendant poking past the slide's right edge
          const sr = inner.getBoundingClientRect();
          let worst = 0;
          slide.querySelectorAll('*').forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && r.right - sr.right > worst && !e.closest('.sr-only')) worst = r.right - sr.right; });
          out.poke = Math.round(worst);
          out.scrollers = [...slide.querySelectorAll('*')].concat([slide]).filter((e) => ['auto', 'scroll'].includes(getComputedStyle(e).overflowX) && !e.classList.contains('track') && !e.hasAttribute('data-pan')).map((e) => e.tagName.toLowerCase() + '.' + String(e.className).split(' ')[0]);
          const nodes = [...slide.querySelectorAll('.dnode')].map((e) => ({ t: e.textContent.slice(0, 24), r: e.getBoundingClientRect() }));
          const box = slide.querySelector('.diagram')?.getBoundingClientRect();
          for (let i = 0; i < nodes.length; i++) {
            for (let j = i + 1; j < nodes.length; j++) {
              const a = nodes[i].r, c = nodes[j].r;
              if (a.left < c.right - 2 && c.left < a.right - 2 && a.top < c.bottom - 2 && c.top < a.bottom - 2) out.overlaps.push(`${nodes[i].t} x ${nodes[j].t}`);
            }
            if (box && (nodes[i].r.left < box.left - 1 || nodes[i].r.right > box.right + 1)) out.offscreen.push(nodes[i].t);
          }
          return out;
        }, [si, sl]);
        const tag = `${W}x${H}${big ? '@200%' : ''}`;
        const base = { storyId: id, slideIndex: sl, size: tag };
        // 200% pass: vertical scroll inside a slide is allowed; sideways never is.
        if (!big && r.vertical > VERT_TOL) issues.push({ ...base, kind: 'vertical', px: r.vertical });
        if (r.sideways > 1) issues.push({ ...base, kind: 'sideways', px: r.sideways });
        else if (r.poke > 1) issues.push({ ...base, kind: 'sideways', px: r.poke });
        for (const sc of r.scrollers) issues.push({ ...base, kind: 'sideways', px: 0, detail: 'overflow-x auto/scroll on ' + sc });
        // diagram nodes are absolutely placed; 200% text is only judged on sideways overflow
        if (!big) for (const o of r.overlaps) issues.push({ ...base, kind: 'overlap', px: 0, detail: o });
        if (!big) for (const o of r.offscreen) issues.push({ ...base, kind: 'overlap', px: 0, detail: 'offscreen ' + o });
      }
    }
    await ctx.close();
  }
}
await b.close();
if (asJson) console.log(JSON.stringify(issues));
else {
  for (const i of issues) console.log(JSON.stringify(i));
  for (const z of zoomLog) console.log('200% text pass:', z);
  console.log('stories', stories, 'issues', issues.length, 'errors', errs.slice(0, 3));
}
process.exit(issues.length || errs.length ? 1 : 0);
