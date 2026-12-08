// End-to-end: real PDF -> app "+" -> PDF tab -> Send -> wait for Ready -> open the story -> screenshots
import { chromium } from 'playwright-core';
const dir = process.argv[2];
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ userAgent: 'PM Doomscroller personal research tool' });
const mk = await ctx.newPage();
await mk.goto('https://www.sec.gov/Archives/edgar/data/1065280/000106528026000290/ex991_q326.htm', { waitUntil: 'networkidle', timeout: 60000 });
await mk.pdf({ path: `${dir}/netflix-q3-2026-letter.pdf`, format: 'Letter' });
console.log('pdf made');
const p = await ctx.newPage();
await p.setViewportSize({ width: 390, height: 844 });
const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
await p.goto('http://localhost:5180/', { waitUntil: 'networkidle' });
await p.click('button[aria-label="Add an article or publication"]');
await p.click('role=tab[name="PDF"]');
await p.setInputFiles('.drop input[type=file]', `${dir}/netflix-q3-2026-letter.pdf`);
await p.waitForSelector('.picked', { timeout: 30000 });
await p.screenshot({ path: `${dir}/e2e-1-picked.png` });
await p.click('.picked-actions .pill-solid');
await p.waitForSelector('.jobs li', { timeout: 30000 });
await p.waitForTimeout(4000);
await p.screenshot({ path: `${dir}/e2e-2-progress.png` });
console.log('sent; waiting for the story');
const t0 = Date.now();
while (Date.now() - t0 < 25 * 60 * 1000) {
  const st = await p.evaluate(() => document.querySelector('.jobs li .job-note')?.textContent || '');
  if (/Ready|ready/.test(st) || /fail|still failing|error/i.test(st)) { console.log('state:', st); break; }
  await p.waitForTimeout(10000);
}
await p.screenshot({ path: `${dir}/e2e-3-done.png` });
const open = p.locator('.jobs button:has-text("Open the story")');
if (await open.count()) {
  await open.first().click();
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `${dir}/e2e-4-story.png` });
  await p.evaluate(() => { const tr = document.querySelector('.feed-item .track'); tr.scrollTo({ left: tr.clientWidth }); });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${dir}/e2e-5-map.png` });
}
console.log('errors', errs);
await b.close();
