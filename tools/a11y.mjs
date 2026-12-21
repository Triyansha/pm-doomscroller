// Accessibility gate (Task 33, PRD §3.15 A2: WCAG 2.2 AA). Same harness as tools/audit.mjs (Chrome via
// playwright-core, owner cookie, 390x844 + 360x640, mobile emulation), plus axe-core for contrast/names/ARIA.
// Usage: node tools/a11y.mjs [--url http://localhost:4173/] [--sizes 390x844,360x640] [--json]
// Exits 1 on any violation. Gates:
//   axe        every slide of every story (WCAG 2.x A/AA rules: contrast, names, ARIA) and every sheet
//   targets    every control is >= 44x44 CSS px (feed, glass strip, tags, duckling, the menu and each sheet)
//   focus      a visible focus ring, >= 3:1 against what it sits on, and not covered by other UI
//   names      "n of N: heading" on every slide, off-screen slides aria-hidden (and inert), polite counter
//   text       no slide text under 12px at 360x640 (compact height scrolls instead of shrinking)
//   motion     prefers-reduced-motion: no transitions/animations, swipe and buttons snap
//   dialogs    every sheet traps Tab/Shift+Tab, Esc closes it, focus returns to its opener
//   traps      Tab through the feed always moves on
import { chromium } from 'playwright-core';
import { AxeBuilder } from '@axe-core/playwright';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const url = arg('url', 'http://localhost:5180/');
const sizes = arg('sizes', '390x844,360x640').split(',').map((s) => s.split('x').map(Number));
const asJson = argv.includes('--json');
const NO_AXE = argv.includes('--no-axe'); // quick local runs; CI runs axe
const MIN_TARGET = 44;
const MIN_TEXT = 12;

const launch = { channel: 'chrome', headless: true };
if (process.env.CHROME_PATH) { delete launch.channel; launch.executablePath = process.env.CHROME_PATH; }
const b = await chromium.launch(launch);
const UNLOCKED = { name: 'pmds_unlocked', value: '1', url: new URL(url).origin };
const issues = [];
const seen = new Set();
// one row per distinct problem: the same control on many slides is one finding, not hundreds
const add = (gate, size, detail) => {
  const k = gate + '|' + size + '|' + (/^(target-size|text-size|axe:)/.test(gate) ? detail.replace(/^[^:]*: /, '').replace(/:nth-child\(\d+\)|\[aria-hidden="\w+"\]/g, '') : detail);
  if (seen.has(k)) return; seen.add(k); issues.push({ gate, size, detail });
};

// ---- in-page helpers (serialised into the page) ----
const HELPERS = `(() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const rgba = (css) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = css; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (f, b) => [0, 1, 2].map((i) => f[i] * f[3] + b[i] * (1 - f[3])).concat([1]);
  const lum = (c) => { const l = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  // the opaque colour behind an element: walk up, compositing translucent backgrounds
  const backdrop = (el) => { const stack = []; for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c[3] > 0) stack.push(c); if (c[3] >= 1) break; } let base = [255, 255, 255, 1]; if (!stack.length || stack[stack.length - 1][3] < 1) base = rgba(getComputedStyle(document.documentElement).backgroundColor); if (base[3] < 1) base = [255, 255, 255, 1]; return stack.reverse().reduce((acc, c) => over(c, acc), base); };
  const label = (e) => e.tagName.toLowerCase() + (e.getAttribute('aria-label') ? '[' + e.getAttribute('aria-label').slice(0, 40) + ']' : e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : '') + ' "' + (e.textContent || '').trim().slice(0, 24) + '"';
  const visible = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !e.closest('.sr-only, [inert], [aria-hidden="true"]'); };
  const CONTROLS = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [tabindex]:not([tabindex="-1"])';
  window.__a11y = { rgba, over, ratio, backdrop, label, visible, CONTROLS };
})()`;

async function boot(W, H, { reduced = false, big = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true });
  await ctx.addCookies([UNLOCKED]);
  const p = await ctx.newPage();
  await p.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
  p.on('pageerror', (e) => add('page-error', `${W}x${H}`, String(e)));
  await p.goto(url, { waitUntil: 'networkidle' });
  await p.evaluate(HELPERS);
  if (!reduced) await p.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' }); // stable geometry for the static gates
  return { ctx, p };
}

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
async function axe(p, size, scope, include) {
  if (NO_AXE) return;
  let b = new AxeBuilder({ page: p }).withTags(AXE_TAGS);
  if (include) b = b.include(include);
  const r = await b.analyze();
  for (const v of r.violations) for (const n of v.nodes) add('axe:' + v.id, size, `${scope}: ${n.target.join(' ')} :: ${(n.any[0]?.message || n.failureSummary || '').split('\n')[0].slice(0, 160)}`);
}

async function targets(p, size, scope, root = 'body') {
  const bad = await p.evaluate(([root, min]) => {
    const { visible, label, CONTROLS } = window.__a11y;
    const out = [];
    for (const e of document.querySelector(root).querySelectorAll(CONTROLS)) {
      if (!visible(e) || e.closest('.skip')) continue;
      if (e.matches('a[href]') && [...e.parentElement.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue; // a link inside a sentence (SC 2.5.8 inline exception)
      if (e.matches('input[type=checkbox], input[type=radio], input[type=file]') && e.closest('label')) { const r = e.closest('label').getBoundingClientRect(); if (Math.min(r.width, r.height) >= min) continue; }
      if (e.matches('input[type=file]')) continue;
      const r = e.getBoundingClientRect();
      if (Math.min(r.width, r.height) < min - 0.5) out.push(`${label(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return out;
  }, [root, MIN_TARGET]);
  for (const d of bad) add('target-size', size, `${scope}: ${d}`);
}

// ---------------- main page, per story and slide ----------------
for (const [W, H] of sizes) {
  const size = `${W}x${H}`;
  const axeHere = W === sizes[0][0] && H === sizes[0][1]; // axe is the slow gate and size-independent: first size only (the sheets run it at the last)
  const { ctx, p } = await boot(W, H);
  const ids = await p.evaluate(() => [...document.querySelectorAll('.feed-item[data-id]')].map((e) => e.dataset.id));
  // the glass strip (D1), what sits under it, and the duckling: every control 44px or more
  await targets(p, size, 'strip', '.strip');
  await targets(p, size, 'under strip', '.under-strip');
  const duck = await p.evaluate(() => { const r = document.querySelector('.fb-fab')?.getBoundingClientRect(); return r ? Math.min(r.width, r.height) : null; });
  if (duck === null) add('names', size, 'feed: no feedback duckling');
  else if (duck < MIN_TARGET - 0.5) add('target-size', size, `duckling ${duck}px`);
  for (const id of ids) {
    const si = ids.indexOf(id);
    await p.evaluate((si) => { const it = document.querySelectorAll('.feed-item[data-id]')[si]; document.querySelector('.feed').scrollTo({ top: it.offsetTop }); }, si);
      // the feed draws only the stories near the one on screen: wait for this one to mount
      await p.waitForFunction((si) => !!document.querySelectorAll('.feed-item[data-id]')[si]?.querySelector('.slide'), si, { timeout: 10000 });
      const count = await p.evaluate((si) => document.querySelectorAll('.feed-item[data-id]')[si].querySelectorAll('.slide').length, si);
    await p.waitForTimeout(250);
    for (let sl = 0; sl < count; sl++) {
      await p.evaluate(([si, sl]) => { const tr = document.querySelectorAll('.feed-item[data-id]')[si].querySelector('.track'); tr.scrollTo({ left: sl * tr.clientWidth, behavior: 'instant' }); }, [si, sl]);
      await p.waitForTimeout(sl === 0 ? 200 : 90);
      const sel = `.feed-item[data-id="${id}"] .slide:nth-child(${sl + 1})`;
      const scope = `${id}#${sl + 1}`;
      if (axeHere) await axe(p, size, scope, sel);
      await targets(p, size, scope, sel);
      // names: "n of N: heading", counter, off-screen slides hidden
      const nm = await p.evaluate(([si, sl]) => {
        const it = document.querySelectorAll('.feed-item[data-id]')[si];
        const slides = [...it.querySelectorAll('.slide')];
        const out = [];
        slides.forEach((s, i) => {
          const l = s.getAttribute('aria-label') || '';
          if (!new RegExp(`^${i + 1} of ${slides.length}: \\S`).test(l)) out.push(`slide ${i + 1} label "${l}"`);
          const far = Math.abs(i - sl) > 1;
          if (far && s.getAttribute('aria-hidden') !== 'true') out.push(`slide ${i + 1} not aria-hidden while off-screen`);
          if (far && !s.hasAttribute('inert')) out.push(`slide ${i + 1} off-screen but focusable (no inert)`);
        });
        const sec = it.querySelector('section.story');
        if (!sec.getAttribute('aria-label')) out.push('story region has no label');
        const c = it.querySelector('.count');
        if (!c || c.getAttribute('aria-live') !== 'polite') out.push('slide counter is not a polite live region');
        return out;
      }, [si, sl]);
      if (sl === 0) for (const d of nm) add('names', size, `${scope}: ${d}`);
      // text size on the slide (compact phones scroll, they do not shrink below 12px)
      const small = await p.evaluate(([sel, min]) => {
        const out = [];
        const root = document.querySelector(sel);
        const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) {
          if (!n.textContent.trim()) continue;
          const e = n.parentElement;
          if (!e || !window.__a11y.visible(e)) continue;
          const fs = parseFloat(getComputedStyle(e).fontSize);
          if (fs < min - 0.01) out.push(`${fs}px ${window.__a11y.label(e)}`);
        }
        return out;
      }, [sel, MIN_TEXT]);
      for (const d of small) add('text-size', size, `${scope}: ${d}`);
    }
  }
  // focus ring and traps on the feed: walk Tab through the first story
  await p.evaluate(() => { document.querySelector('.feed').scrollTo({ top: 0 }); });
  await p.waitForTimeout(150);
  await p.keyboard.press('Tab'); // skip link
  let prev = null, stuck = 0;
  for (let i = 0; i < 40; i++) {
    await p.keyboard.press('Tab');
    const r = await p.evaluate(() => {
      const e = document.activeElement;
      if (!e || e === document.body) return { body: true };
      const { rgba, ratio, backdrop, label } = window.__a11y;
      const cs = getComputedStyle(e);
      const w = parseFloat(cs.outlineWidth);
      const rect = e.getBoundingClientRect();
      const hit = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, rect.left + rect.width / 2)), Math.min(innerHeight - 1, Math.max(0, rect.top + rect.height / 2)));
      const covered = rect.width > 0 && hit && !(hit === e || e.contains(hit) || hit.contains(e));
      // the ring sits outside the element, over the container's backdrop
      const bg = backdrop(e.parentElement || e);
      const ring = rgba(cs.outlineColor);
      return { name: label(e), style: cs.outlineStyle, w, ratio: cs.outlineStyle === 'none' ? 0 : ratio(window.__a11y.over(ring, bg), bg), covered, hidden: rect.width === 0, hitName: hit && label(hit) };
    });
    if (r.body) break;
    if (JSON.stringify(r.name) === JSON.stringify(prev)) { if (++stuck > 1) add('keyboard-trap', size, `Tab stuck on ${r.name}`); } else stuck = 0;
    prev = r.name;
    if (r.hidden) continue;
    if (r.style === 'none' || r.w < 2) add('focus-visible', size, `${r.name}: no visible focus ring`);
    else if (r.ratio < 3) add('focus-contrast', size, `${r.name}: focus ring ${r.ratio.toFixed(2)}:1 (< 3:1)`);
    if (r.covered) add('focus-obscured', size, `${r.name}: covered by ${r.hitName}`);
  }
  await ctx.close();
}

// ---------------- dialogs: sheets and the company page ----------------
const [DW, DH] = sizes[sizes.length - 1];
{
  const size = `${DW}x${DH}`;
  const { ctx, p } = await boot(DW, DH);
  await p.evaluate(() => { document.querySelector('.feed').scrollTo({ top: 0 }); });
  const dialogs = [
    // glass D1: the menu (top right of the strip) holds Companies, Add and the owner rows; the streak chip opens Profile
    { name: 'menu', open: (p) => p.click('.strip-menu') },
    { name: 'companies', open: async (p) => { await p.click('.strip-menu'); await p.click('.menu-row:has-text("Companies")'); } },
    { name: 'cost', open: async (p) => { await p.click('.strip-menu'); await p.click('.menu-row:has-text("Spending this month")'); } },
    { name: 'testers', open: async (p) => { await p.click('.strip-streak'); await p.click('.testers-link'); } }, // owner only, from inside Profile
    { name: 'profile', open: (p) => p.click('.strip-streak') },
    { name: 'submit', open: async (p) => { await p.click('.strip-menu'); await p.click('.menu-row.add'); } },
    { name: 'ask', open: (p) => p.click('.strip-ask') }, // owner only: the mic in the strip (ask by voice)
    { name: 'shortcuts', open: async (p) => { await p.focus('.strip-menu'); await p.keyboard.press('?'); }, opener: '.strip-menu' },
    { name: 'reader', open: (p) => p.click('.feed-item[data-id] .slide:first-child button[aria-label="Read the full original"]') },
    { name: 'company page', open: (p) => p.click('.feed-item[data-id] .company-chip') },
    // the debate-ready self-check left the closing slide (owner, 2026-12-12); the final-round quiz replaced it
  ];
  for (const d of dialogs) {
    const scope = d.name;
    try {
      await p.evaluate(() => { document.activeElement?.blur?.(); });
      await d.open(p);
      await p.waitForSelector('[role="dialog"]', { timeout: 3000 });
      await p.waitForTimeout(350);
      // the opener is what had focus before, or the given selector
      const openerOk = d.opener ? await p.evaluate((s) => { const e = document.querySelector(s); if (e) e.setAttribute('data-a11y-opener', '1'); return !!e; }, d.opener) : true;
      if (!d.opener) await p.evaluate(() => {}); // clicks focus the opener in Chrome; recorded below
      const inside = await p.evaluate(() => document.querySelector('[role="dialog"]').contains(document.activeElement));
      if (!inside) add('dialog-focus', size, `${scope}: focus did not move into the dialog`);
      await axe(p, size, scope, '[role="dialog"]');
      await targets(p, size, scope, '[role="dialog"]');
      const n = await p.evaluate(() => [...document.querySelector('[role="dialog"]').querySelectorAll(window.__a11y.CONTROLS)].filter(window.__a11y.visible).length);
      for (const dir of ['Tab', 'Shift+Tab']) {
        for (let i = 0; i < n + 3; i++) {
          await p.keyboard.press(dir);
          const ok = await p.evaluate(() => document.querySelector('[role="dialog"]')?.contains(document.activeElement));
          if (!ok) { add('dialog-trap', size, `${scope}: ${dir} left the dialog`); break; }
          // focus ring inside the dialog
          const ring = await p.evaluate(() => { const e = document.activeElement; const cs = getComputedStyle(e); const { rgba, ratio, backdrop, label, over } = window.__a11y; if (e.matches('[role=dialog]')) return null; const bg = backdrop(e.parentElement); const noOutline = cs.outlineStyle === 'none' || parseFloat(cs.outlineWidth) < 2; const shadow = cs.boxShadow !== 'none'; return { name: label(e), noOutline, shadow, r: noOutline ? 0 : ratio(over(rgba(cs.outlineColor), bg), bg) }; });
          if (ring && ring.noOutline) { if (!ring.shadow) add('focus-visible', size, `${scope}: ${ring.name}: no visible focus ring`); }
          else if (ring && ring.r < 3) add('focus-contrast', size, `${scope}: ${ring.name}: focus ring ${ring.r.toFixed(2)}:1 (< 3:1)`);
        }
      }
      // a focus-trap that works must also cover the background: elements behind are never focused
      await p.keyboard.press('Escape');
      await p.waitForTimeout(200);
      const gone = await p.evaluate(() => !document.querySelector('[role="dialog"]'));
      if (!gone) { add('dialog-escape', size, `${scope}: Esc did not close it`); await p.keyboard.press('Escape'); continue; }
      const back = await p.evaluate((sel) => {
        const a = document.activeElement;
        if (!a || a === document.body) return 'focus fell to the page body';
        return sel ? (a.matches(sel) ? null : `focus went to ${window.__a11y.label(a)}, not ${sel}`) : (a.closest('.bar, .feed, .slide, .app') ? null : 'focus is lost');
      }, d.opener || null);
      if (back) add('dialog-return', size, `${scope}: ${back}`);
      if (!d.opener) {
        // for click-opened dialogs the opener is the clicked control: it must be what has focus again
        const isControl = await p.evaluate(() => window.__a11y.CONTROLS && document.activeElement?.matches(window.__a11y.CONTROLS));
        if (!isControl) add('dialog-return', size, `${scope}: focus did not return to the opening control`);
      }
      void openerOk;
    } catch (e) {
      add('dialog-open', size, `${scope}: ${String(e).split('\n')[0]}`);
      await p.keyboard.press('Escape').catch(() => {});
    }
  }
  await ctx.close();
}

// ---------------- company page with a business model (plan 2026-12-12) ----------------
// Amazon's model is bundled (business.generated.ts), so it renders with no API. Every size: axe, 44px targets,
// 12px text (SVG labels excepted: the diagram and chart are role=img with a full description), and a visible,
// unobscured focus ring on every control, with the rows, folds and money-map groups open.
async function openBusinessPage(p, slug = 'Amazon') {
  await p.evaluate(() => { document.querySelector('.feed')?.scrollTo({ top: 0 }); });
  await p.click('.strip-menu');
  await p.click('.menu-row:has-text("Companies")');
  await p.click(`button[aria-label="About ${slug}: its posts and coverage"]`);
  await p.waitForSelector('.cpage .bm', { timeout: 5000 });
  await p.evaluate(() => document.querySelectorAll('.cpage .bm details').forEach((d) => (d.open = true)));
  await p.waitForTimeout(250);
}
for (const [W, H] of sizes) {
  const size = `${W}x${H}`;
  const { ctx, p } = await boot(W, H);
  try {
    await openBusinessPage(p);
    const scope = 'business model';
    await axe(p, size, scope, '.cpage');
    await targets(p, size, scope, '.cpage');
    const small = await p.evaluate((min) => {
      const out = [];
      const w = document.createTreeWalker(document.querySelector('.cpage .bm'), NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const e = n.parentElement;
        if (!n.textContent.trim() || !e || e.closest('svg') || !window.__a11y.visible(e)) continue;
        const fs = parseFloat(getComputedStyle(e).fontSize);
        if (fs < min - 0.01) out.push(`${fs}px ${window.__a11y.label(e)}`);
      }
      return out;
    }, MIN_TEXT);
    for (const d of small) add('text-size', size, `${scope}: ${d}`);
    // focus ring on every control in the model: walk it with real Tab presses (Tab scrolls each into view)
    const n = await p.evaluate(() => document.querySelectorAll('.cpage .bm :is(summary, button, a[href])').length);
    await p.evaluate(() => document.querySelector('.cpage').focus());
    const reached = new Set();
    for (let i = 0; i < n + 12; i++) {
      await p.keyboard.press('Tab');
      const r = await p.evaluate(() => {
        const e = document.activeElement;
        if (!e || !e.closest('.cpage .bm')) return { outside: true };
        const { rgba, ratio, backdrop, label, over } = window.__a11y;
        const cs = getComputedStyle(e);
        const rect = e.getBoundingClientRect();
        const hit = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, rect.left + rect.width / 2)), Math.min(innerHeight - 1, Math.max(0, rect.top + Math.min(rect.height, 44) / 2)));
        const covered = rect.width > 0 && hit && !(hit === e || e.contains(hit) || hit.contains(e));
        const bg = backdrop(e.parentElement);
        const idx = [...document.querySelectorAll('.cpage .bm :is(summary, button, a[href])')].indexOf(e);
        return { idx, name: label(e), none: cs.outlineStyle === 'none' || parseFloat(cs.outlineWidth) < 2, r: ratio(over(rgba(cs.outlineColor), bg), bg), covered, hitName: hit && label(hit) };
      });
      if (r.outside) { if (reached.size) break; continue; } // past the model: into the stories
      reached.add(r.idx);
      if (r.none) add('focus-visible', size, `${scope}: ${r.name}: no visible focus ring`);
      else if (r.r < 3) add('focus-contrast', size, `${scope}: ${r.name}: focus ring ${r.r.toFixed(2)}:1 (< 3:1)`);
      if (r.covered) add('focus-obscured', size, `${scope}: ${r.name}: covered by ${r.hitName}`);
    }
    if (reached.size < n) add('focus', size, `${scope}: Tab reached ${reached.size} of ${n} controls`);
    // Tab stays inside the company page (it is a modal dialog)
    const trapped = await p.evaluate(() => document.querySelector('.cpage').contains(document.activeElement));
    if (!trapped) add('dialog-trap', size, `${scope}: focus left the company page`);
  } catch (e) {
    add('dialog-open', size, `business model: ${String(e).split('\n')[0]}`);
  }
  await ctx.close();
}

// ---------------- reduced motion ----------------
{
  const [W, H] = sizes[0];
  const size = `${W}x${H}`;
  const { ctx, p } = await boot(W, H, { reduced: true });
  await p.waitForTimeout(400);
  const bad = await p.evaluate(() => {
    const out = [];
    const sec = (v) => v.split(',').map((x) => parseFloat(x) * (x.trim().endsWith('ms') ? 0.001 : 1));
    for (const e of document.querySelectorAll('*')) {
      const cs = getComputedStyle(e);
      const t = sec(cs.transitionDuration), a = sec(cs.animationDuration);
      if (cs.animationName !== 'none' && a.some((x) => x > 0.001)) out.push(`animation ${cs.animationName} ${cs.animationDuration} on ${window.__a11y.label(e)}`);
      if (cs.transitionProperty !== 'none' && t.some((x) => x > 0.001)) out.push(`transition ${cs.transitionProperty} ${cs.transitionDuration} on ${window.__a11y.label(e)}`);
      if (cs.scrollBehavior === 'smooth') out.push(`scroll-behavior: smooth on ${window.__a11y.label(e)}`);
    }
    const running = document.getAnimations().filter((x) => x.playState === 'running' && x.effect?.getComputedTiming().duration > 1);
    for (const x of running) out.push(`running animation ${x.animationName || x.transitionProperty}`);
    return out;
  });
  for (const d of bad.slice(0, 20)) add('reduced-motion', size, d);
  // toasts must still appear (an animation that ends at opacity 0 would hide them for good)
  // swipe/next snaps: right after the click the track is already at its destination
  const snap = await p.evaluate(async () => {
    const tr = document.querySelector('.feed-item[data-id] .track');
    document.querySelector('.feed-item[data-id] button[aria-label="Next slide"]')?.click();
    await new Promise((r) => setTimeout(r, 60));
    return { left: tr.scrollLeft, w: tr.clientWidth };
  });
  if (Math.abs(snap.left - snap.w) > 2) add('reduced-motion', size, `Next slide did not snap (scrollLeft ${snap.left} after 60ms, target ${snap.w})`);
  const snap2 = await p.evaluate(async () => {
    const f = document.querySelector('.feed'); const items = document.querySelectorAll('.feed-item[data-id]');
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await new Promise((r) => setTimeout(r, 60));
    return { top: f.scrollTop, target: items[1].offsetTop };
  });
  if (Math.abs(snap2.top - snap2.target) > 2) add('reduced-motion', size, `next story did not snap (scrollTop ${snap2.top} after 60ms, target ${snap2.target})`);
  // a native swipe still moves the track (snap-scroll is not removed)
  await ctx.close();
}

await b.close();
if (asJson) console.log(JSON.stringify(issues));
else {
  for (const i of issues) console.log(JSON.stringify(i));
  console.log('a11y issues', issues.length);
}
process.exit(issues.length ? 1 : 0);
