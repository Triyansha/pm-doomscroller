// Layout audit: visits every slide of every story at each phone size, in a normal pass and a 200%-text pass.
// Also opens the Profile sheet (Time, This week, skills, badges) and the Cost sheet at each size and in the 200% pass
// (not in --story mode: those are per-story audits for the worker).
// Usage: node tools/audit.mjs [--url http://localhost:5180/] [--sizes 390x844,360x640] [--story id] [--json]
// Exits 1 on any issue. At heights <= 760 a slide may scroll vertically (up to one more screenful); taller must fit. --json prints { storyId, slideIndex, kind, px }[] (kind: vertical|sideways|overlap).
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const url = arg('url', 'http://localhost:5180/');
const sizes = arg('sizes', '390x844,360x640').split(',').map((s) => s.split('x').map(Number));
const only = arg('story', null);
const asJson = argv.includes('--json');
// --font-stress: force a wide fallback font so Linux-CI-like (or low-end phone) metrics can be tested on a Mac
const fontStress = argv.includes('--font-stress');
// --inject-css <css>: add a stylesheet to every page (used to prove the gates fail, e.g. a clipped slide)
const injectCss = arg('inject-css', '');
const VERT_TOL = 4;
const COMPACT_H = 760; // styles.css: @media (max-height: 760px)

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
    // No api/ behind vite preview: give the two sheets realistic payloads so their real layouts are measured
    await ctx.route('**/api/metrics', (r) => r.fulfill({ json: { days: [], returnDays: 5, finishedCases: 9, casesPerDay: 1.8, sessions: 12, slidesPerSession: 14.5, selfCheck: { passed: 3, total: 4, rate: 0.75 }, bookmarks: { made: 6, revisited: 2 }, timeMs: 7_380_000 } }));
    await ctx.route('**/api/cost', (r) => r.fulfill({ json: { mtd: 12.4, forecast: 31.75, cap: 100, byLine: { story: 8.12, triage: 1.3, retry: 0.44, pdf: 1.9, backfill: 0.2, hosting: 0.44 }, runs: [{ id: 'r1', runKey: '2026-12-07-am', usd: 1.37, published: 4 }, { id: 'r2', runKey: '2026-12-06-pm', usd: 0.9, published: 3 }], nextRunPlan: 'The forecast is over the budget, so the next run will take fewer stories and skip the backfill.', lastRunNote: 'The last run kept to the plan.' } }));
    const p = await ctx.newPage();
    await p.emulateMedia({ reducedMotion: 'reduce' }); // settle entry animations so geometry is stable
    p.on('pageerror', (e) => errs.push(String(e)));
    await p.goto(url, { waitUntil: 'networkidle' });
    if (injectCss) await p.addStyleTag({ content: injectCss });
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
      await p.evaluate((si) => { const it = document.querySelectorAll('.feed-item[data-id]')[si]; document.querySelector('.feed').scrollTo({ top: it.offsetTop }); }, si);
      // the feed draws only the stories near the one on screen: wait for this one to mount
      await p.waitForFunction((si) => !!document.querySelectorAll('.feed-item[data-id]')[si]?.querySelector('.slide'), si, { timeout: 10000 });
      const count = await p.evaluate((si) => document.querySelectorAll('.feed-item[data-id]')[si].querySelectorAll('.slide').length, si);
      for (let sl = 0; sl < count; sl++) {
        await p.evaluate(([si, sl]) => { const tr = document.querySelectorAll('.feed-item[data-id]')[si].querySelector('.track'); tr.scrollTo({ left: sl * tr.clientWidth, behavior: 'instant' }); }, [si, sl]);
        await p.waitForTimeout(sl === 0 ? 250 : 60);
        // A slide's first diagram or quote can start a web-font load; measure after fonts settle and the
        // layout effects (diagram placement, slide fit steps) have run on the final metrics.
        await p.evaluate(() => document.fonts.ready.then(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)))));
        const r = await p.evaluate(([si, sl]) => {
          const it = document.querySelectorAll('.feed-item[data-id]')[si];
          const slide = it.querySelectorAll('.slide')[sl];
          const inner = slide.querySelector('.slide-inner');
          const ox = getComputedStyle(inner).overflowX;
          const out = { clientH: inner.clientHeight, overflowY: getComputedStyle(inner).overflowY, vertical: inner.scrollHeight - inner.clientHeight, sideways: ['clip', 'hidden'].includes(ox) ? 0 : inner.scrollWidth - inner.clientWidth, overlaps: [], offscreen: [] };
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
        // Phones 760px tall or less keep their type size (>= 12px) and scroll inside the slide instead (PRD A2 AC6),
        // up to one extra screenful of the slide; taller phones must fit without scrolling.
        const vLimit = H <= COMPACT_H ? Math.max(VERT_TOL, r.clientH) : VERT_TOL;
        if (!big && r.vertical > vLimit) issues.push({ ...base, kind: 'vertical', px: r.vertical });
        // Overflow is only acceptable when the reader can scroll to it: a clipped or hidden slide-inner loses content.
        if (r.vertical > VERT_TOL && !['auto', 'scroll'].includes(r.overflowY)) issues.push({ ...base, kind: 'vertical', px: r.vertical, detail: `content is cut off (overflow-y: ${r.overflowY}), not scrollable` });
        if (r.sideways > 1) issues.push({ ...base, kind: 'sideways', px: r.sideways });
        else if (r.poke > 1) issues.push({ ...base, kind: 'sideways', px: r.poke });
        for (const sc of r.scrollers) issues.push({ ...base, kind: 'sideways', px: 0, detail: 'overflow-x auto/scroll on ' + sc });
        // diagram nodes are absolutely placed; 200% text is only judged on sideways overflow
        if (!big) for (const o of r.overlaps) issues.push({ ...base, kind: 'overlap', px: 0, detail: o });
        if (!big) for (const o of r.offscreen) issues.push({ ...base, kind: 'overlap', px: 0, detail: 'offscreen ' + o });
      }
    }
    // The two sheets that hold real data: Profile (Time block, weekly metrics, skill map, badges) and Cost.
    if (!only) {
      // Cost opens from inside the Profile sheet (its top-bar button was removed 2026-12-09).
      for (const [name, opener] of [['profile', ['.bar-stat.xp']], ['cost', ['.bar-stat.xp', '.cost-link:not(.testers-link)']]]) {
        await p.evaluate(() => document.querySelector('.feed').scrollTo({ top: 0 }));
        for (const sel of opener) await p.click(sel);
        await p.waitForSelector('.sheet .sheet-body');
        await p.waitForTimeout(500); // payloads arrive
        if (big) await p.evaluate(() => { const els = [...document.querySelectorAll('.sheet *')]; const fs = els.map((e) => parseFloat(getComputedStyle(e).fontSize)); els.forEach((e, i) => e.style.setProperty('font-size', fs[i] * 2 + 'px', 'important')); });
        await p.waitForTimeout(250);
        const r = await p.evaluate(() => {
          const sheet = document.querySelector('.sheet'), body = sheet.querySelector('.sheet-body'), sr = sheet.getBoundingClientRect();
          let worst = 0, who = '';
          sheet.querySelectorAll('*').forEach((e) => { const b = e.getBoundingClientRect(); if (b.width && b.right - sr.right > worst && !e.closest('.sr-only')) { worst = b.right - sr.right; who = e.tagName.toLowerCase() + '.' + String(e.className).split(' ')[0]; } });
          const head = sheet.querySelector('.sheet-head').getBoundingClientRect();
          return { sideways: body.scrollWidth - body.clientWidth, poke: Math.round(worst), who, headVisible: head.top >= -1 && head.bottom <= innerHeight + 1, reachable: body.scrollHeight <= body.clientHeight || getComputedStyle(body).overflowY === 'auto', chars: body.textContent.length };
        });
        const base = { storyId: `sheet:${name}`, slideIndex: -1, size: `${W}x${H}${big ? '@200%' : ''}` };
        if (r.chars < 40) issues.push({ ...base, kind: 'overlap', px: 0, detail: `${name} sheet rendered no content` });
        if (r.sideways > 1) issues.push({ ...base, kind: 'sideways', px: r.sideways });
        else if (r.poke > 1) issues.push({ ...base, kind: 'sideways', px: r.poke, detail: r.who });
        if (!r.headVisible) issues.push({ ...base, kind: 'vertical', px: 0, detail: 'sheet title and Close are off screen' });
        if (!r.reachable) issues.push({ ...base, kind: 'vertical', px: 0, detail: 'sheet body does not scroll' });
        await p.keyboard.press('Escape');
        await p.waitForTimeout(150);
      }
    }
    // A company page with a business model (plan 2026-12-12): Amazon (public, map diagram) and Exa (private,
    // numbers and chart), bundled so no API is needed. Folded as it opens, then every row, fold and money-map
    // group open: nothing may poke past the page's right edge or make it scroll sideways.
    if (!only) {
      for (const name of ['Amazon', 'Exa']) {
        await p.keyboard.press('Escape').catch(() => {});
        await p.evaluate(() => document.querySelector('.feed')?.scrollTo({ top: 0 }));
        await p.click('button[aria-label="Companies and filters"]');
        await p.click(`button[aria-label="About ${name}: its posts and coverage"]`);
        await p.waitForSelector('.cpage .bm');
        await p.waitForTimeout(300);
        if (big) await p.evaluate(() => { const els = [...document.querySelectorAll('.cpage *')]; const fs = els.map((e) => parseFloat(getComputedStyle(e).fontSize)); els.forEach((e, i) => e.style.setProperty('font-size', fs[i] * 2 + 'px', 'important')); });
        for (const open of [false, true]) {
          if (open) await p.evaluate(() => document.querySelectorAll('.cpage details').forEach((d) => (d.open = true)));
          await p.waitForTimeout(200);
          const r = await p.evaluate(() => {
            const page = document.querySelector('.cpage'), sc = page.querySelector('.cpage-scroll'), pr = page.getBoundingClientRect();
            let worst = 0, who = '';
            sc.querySelectorAll('*').forEach((e) => { if (e.closest('.sr-only, .cpage-sources, .spine') || e.closest('svg') && e.tagName !== 'svg') return; /* an SVG clips its own content: the svg box is what is measured */ const b = e.getBoundingClientRect(); if (b.width && b.right - pr.right > worst) { worst = b.right - pr.right; who = e.tagName.toLowerCase() + '.' + String(e.className?.baseVal ?? e.className).split(' ')[0]; } });
            // the business model's own content must stay inside its 16px gutters
            const bm = page.querySelector('.bm').getBoundingClientRect();
            let gut = 0, gwho = '';
            page.querySelectorAll('.bm .bm-blk > *, .bm .bm-head > *').forEach((e) => { const b = e.getBoundingClientRect(); const o = Math.max(bm.left + 16 - b.left, b.right - (bm.right - 16)); if (b.width && o > gut) { gut = o; gwho = e.tagName.toLowerCase() + '.' + String(e.className?.baseVal ?? e.className).split(' ')[0]; } });
            const ox = getComputedStyle(sc).overflowX;
            return { sideways: ['clip', 'hidden'].includes(ox) ? 0 : sc.scrollWidth - sc.clientWidth, poke: Math.round(worst), who, gut: Math.round(gut), gwho, chars: page.querySelector('.bm').textContent.length };
          });
          const base = { storyId: `company:${name.toLowerCase()}${open ? ':open' : ''}`, slideIndex: -1, size: `${W}x${H}${big ? '@200%' : ''}` };
          if (r.chars < 400) issues.push({ ...base, kind: 'overlap', px: 0, detail: 'business model rendered no content' });
          if (r.sideways > 1) issues.push({ ...base, kind: 'sideways', px: r.sideways });
          if (r.poke > 1) issues.push({ ...base, kind: 'sideways', px: r.poke, detail: r.who });
          if (!big && r.gut > 1) issues.push({ ...base, kind: 'sideways', px: r.gut, detail: `outside the 16px gutter: ${r.gwho}` });
        }
        await p.keyboard.press('Escape');
        await p.waitForTimeout(150);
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
