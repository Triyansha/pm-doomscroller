// Phone-sized screenshots of the prototype: node tools/shot.mjs <out-dir> [storyIndex:slideIndex ...]
import { chromium } from 'playwright-core';
const out = process.argv[2];
const targets = process.argv.slice(3).length ? process.argv.slice(3) : ['0:0'];
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));
p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await p.goto('http://localhost:5180/', { waitUntil: 'networkidle' });
await p.evaluate(() => localStorage.clear());
await p.reload({ waitUntil: 'networkidle' });
for (const t of targets) {
  const [si, sl] = t.split(':').map(Number);
  await p.evaluate(([si, sl]) => {
    const items = document.querySelectorAll('.feed-item');
    document.querySelector('.feed').scrollTo({ top: items[si].offsetTop });
    const tr = items[si].querySelector('.track');
    tr.scrollTo({ left: sl * tr.clientWidth });
  }, [si, sl]);
  await p.waitForTimeout(1400);
  if (process.env.CLICK) { await p.evaluate(([si, sl]) => { const it = document.querySelectorAll('.feed-item')[si]; it.querySelectorAll('.slide')[sl].querySelector('.mm-branch')?.click(); }, [si, sl]); await p.waitForTimeout(700); }
  await p.screenshot({ path: `${out}/s${si}-${sl}.png` });
}
console.log('errors:', errs.length ? errs.slice(0, 5) : 'none');
await b.close();
