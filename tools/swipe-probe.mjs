import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await p.goto('http://localhost:5180/', { waitUntil: 'networkidle' });
const r = await p.evaluate(() => {
  const out = {};
  document.querySelectorAll('.feed-item[data-id]').forEach((it) => {
    const bad = [...it.querySelectorAll('.slide-inner')].map((el, i) => (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'clip' ? i : -1)).filter((i) => i >= 0);
    if (bad.length) out[it.dataset.id] = bad;
  });
  return out;
});
console.log(JSON.stringify(r));
await b.close();
