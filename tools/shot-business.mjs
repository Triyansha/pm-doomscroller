// Screenshots of a company page with a business model, at phone width, for the owner's review.
// Usage: node tools/shot-business.mjs --url http://localhost:4175/ --out research/business-model-mockups/build-screens [--slugs amazon,exa] [--width 390]
// Writes <slug>-<width>.png (as it opens: folds closed) and <slug>-<width>-open.png (every row, fold and group open),
// each as one tall image of the whole page.
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const url = arg('url', 'http://localhost:4175/');
const out = arg('out', 'research/business-model-mockups/build-screens');
const slugs = arg('slugs', 'amazon,exa').split(',');
const W = Number(arg('width', '390'));

const launch = { channel: 'chrome', headless: true };
if (process.env.CHROME_PATH) { delete launch.channel; launch.executablePath = process.env.CHROME_PATH; }
const b = await chromium.launch(launch);
const errs = [];
for (const slug of slugs) {
  const ctx = await b.newContext({ viewport: { width: W, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addCookies([{ name: 'pmds_unlocked', value: '1', url: new URL(url).origin }]);
  const p = await ctx.newPage();
  await p.emulateMedia({ reducedMotion: 'reduce' });
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(url, { waitUntil: 'networkidle' });
  await p.click('button[aria-label="Companies and filters"]');
  const name = await p.evaluate((s) => [...document.querySelectorAll('.co-tile')].find((b) => b.getAttribute('aria-label').toLowerCase().startsWith(`about ${s}`))?.getAttribute('aria-label'), slug);
  await p.click(`button[aria-label="${name}"]`);
  await p.waitForSelector('.cpage .bm');
  await p.waitForTimeout(500);
  // one tall image: let the page grow instead of scrolling inside the overlay
  await p.addStyleTag({ content: 'html, body, #root, .app { height: auto !important; } .cpage { position: absolute !important; bottom: auto !important; } .cpage-scroll { overflow: visible !important; } .fb-fab { display: none !important; }' });
  for (const open of [false, true]) {
    if (open) await p.evaluate(() => document.querySelectorAll('.cpage details').forEach((d) => (d.open = true)));
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${out}/${slug}-${W}${open ? '-open' : ''}.png`, fullPage: true });
  }
  await ctx.close();
}
await b.close();
console.log('screenshots', slugs.join(', '), 'errors', errs);
