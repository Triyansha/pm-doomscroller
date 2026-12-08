// Visits every slide at phone size; reports overflowing slides and overlapping diagram nodes.
import { chromium } from 'playwright-core';
const W = +(process.argv[2] || 390), H = +(process.argv[3] || 844);
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await b.newPage({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true });
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));
await p.goto('http://localhost:5180/', { waitUntil: 'networkidle' });
const n = await p.evaluate(() => document.querySelectorAll('.feed-item[data-id]').length);
const issues = [];
for (let si = 0; si < n; si++) {
  const count = await p.evaluate((si) => { const it = document.querySelectorAll('.feed-item[data-id]')[si]; document.querySelector('.feed').scrollTo({ top: it.offsetTop }); return it.querySelectorAll('.slide').length; }, si);
  for (let sl = 0; sl < count; sl++) {
    await p.evaluate(([si, sl]) => { const it = document.querySelectorAll('.feed-item[data-id]')[si]; const tr = it.querySelector('.track'); tr.scrollTo({ left: sl * tr.clientWidth }); }, [si, sl]);
    await p.waitForTimeout(sl === 0 ? 500 : 260);
    const r = await p.evaluate(([si, sl]) => {
      const it = document.querySelectorAll('.feed-item[data-id]')[si];
      const slide = it.querySelectorAll('.slide')[sl];
      const inner = slide.querySelector('.slide-inner');
      const out = { id: it.dataset.id, sl, kind: slide.className.replace('slide kind-', ''), over: inner.scrollHeight - inner.clientHeight, sideways: inner.scrollWidth - inner.clientWidth > 1 && !['clip', 'hidden'].includes(getComputedStyle(inner).overflowX), overlaps: [], offscreen: [] };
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
    if (r.over > 4 || r.sideways || r.overlaps.length || r.offscreen.length) issues.push(r);
  }
}
console.log(JSON.stringify(issues, null, 0).replace(/},{/g, '},\n{'));
console.log('stories', n, 'issues', issues.length, 'errors', errs.slice(0, 3));
await b.close();
