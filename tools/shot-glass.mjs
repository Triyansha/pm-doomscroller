// Screenshots of the glass D1 chrome (docs/superpowers/plans/2026-12-12-glass-d1-midnight-volt.md) at 360, 390 and 1280
// wide: the feed over a light and a dark story, the menu (owner and tester), Companies, a company page, Profile,
// the feedback sheet and the welcome. Run against `vite preview` (no API), like tools/audit.mjs.
// Usage: node tools/shot-glass.mjs [--url http://localhost:4177/] [--out research/liquid-glass-mockups/build-screens]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const url = arg('url', 'http://localhost:4177/');
const out = arg('out', 'research/liquid-glass-mockups/build-screens');
mkdirSync(out, { recursive: true });
const SIZES = [[360, 780], [390, 844], [1280, 800]];

const launch = { channel: 'chrome', headless: true };
if (process.env.CHROME_PATH) { delete launch.channel; launch.executablePath = process.env.CHROME_PATH; }
const b = await chromium.launch(launch);
const UNLOCKED = { name: 'pmds_unlocked', value: '1', url: new URL(url).origin };

async function page(W, H, { role = 'owner', path = '' } = {}) {
  const phone = W < 769;
  const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 2 });
  await ctx.addCookies([UNLOCKED]);
  await ctx.addInitScript((role) => { try { localStorage.setItem('pmds:role', role); localStorage.setItem('pmds:welcomed', '1'); } catch {} }, role);
  const p = await ctx.newPage();
  await p.goto(url + path, { waitUntil: 'networkidle' });
  await p.waitForTimeout(500);
  return { ctx, p };
}
// index of the first story whose paper is light (or dark)
async function storyWith(p, light) {
  return p.evaluate(async (light) => {
    const items = [...document.querySelectorAll('.feed-item[data-id]')];
    const feed = document.querySelector('.feed');
    for (let i = 0; i < items.length; i++) {
      feed.scrollTo({ top: items[i].offsetTop });
      await new Promise((r) => setTimeout(r, 120));
      const st = items[i].querySelector('.story');
      if (!st) continue;
      const bg = getComputedStyle(st).backgroundColor;
      const n = bg.match(/[\d.]+/g).map(Number);
      // Chrome reports an oklch() paper as oklch(L C H): judge by L; rgb() by luminance
      const y = bg.startsWith('oklch') ? n[0] : (0.2126 * n[0] + 0.7152 * n[1] + 0.0722 * n[2]) / 255;
      if ((y > 0.5) === light) return i;
    }
    return 0;
  }, light);
}
async function goStory(p, i) {
  await p.evaluate((i) => { const it = document.querySelectorAll('.feed-item[data-id]')[i]; document.querySelector('.feed').scrollTo({ top: it.offsetTop }); }, i);
  await p.waitForTimeout(700);
}

for (const [W, H] of SIZES) {
  const tag = String(W);
  const shot = (p, name) => p.screenshot({ path: `${out}/${tag}-${name}.png` });
  {
    const { ctx, p } = await page(W, H);
    const light = await storyWith(p, true);
    const dark = await storyWith(p, false);
    await goStory(p, light);
    await shot(p, 'feed-light');
    // lane on: the tag under the strip (in it on a computer)
    await p.click('.strip-menu');
    await p.waitForTimeout(500);
    await shot(p, 'menu-light');
    await p.click('.menu-seg button:nth-child(2)');
    await p.keyboard.press('Escape');
    await p.waitForTimeout(400);
    await goStory(p, 0);
    const darkNow = await storyWith(p, false);
    await goStory(p, darkNow);
    await shot(p, 'feed-dark-lane');
    await p.click('.gtag-x');
    await p.waitForTimeout(300);
    await goStory(p, dark);
    await shot(p, 'feed-dark');
    await p.click('.strip-menu');
    await p.waitForTimeout(500);
    await shot(p, 'menu-owner');
    await p.click('.menu-row:nth-child(2)'); // Companies
    await p.waitForTimeout(500);
    await shot(p, 'companies');
    await p.click('button[aria-label="About Netflix: its posts and coverage"]');
    await p.waitForTimeout(700);
    await shot(p, 'company-page');
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
    await p.click('.strip-streak');
    await p.waitForTimeout(600);
    await shot(p, 'profile');
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
    await goStory(p, dark);
    await p.click('.fb-fab', { force: true });
    await p.waitForTimeout(600);
    await p.fill('#fb-text', 'Found Companies in the menu, but I would like it one tap away');
    await shot(p, 'feedback');
    await ctx.close();
  }
  {
    const { ctx, p } = await page(W, H, { role: 'tester' });
    await goStory(p, await storyWith(p, false));
    await p.click('.strip-menu');
    await p.waitForTimeout(500);
    await shot(p, 'menu-tester');
    await ctx.close();
  }
  {
    const { ctx, p } = await page(W, H, { path: '?welcome=Maya' });
    await p.waitForTimeout(600);
    await shot(p, 'welcome');
    await ctx.close();
  }
}
await b.close();
console.log('screens in', out);
