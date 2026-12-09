// Swipe regression test: real touch swipes (CDP Input.dispatchTouchEvent) must advance each story's slide track
// by exactly one slide per swipe, forward to the last slide and back, without moving the feed vertically.
// Usage: node tools/swipe-test.mjs [--url http://localhost:5180/] [--sizes 390x844,360x640] [--story id] [--workers 4]
// Env: CHROME_PATH overrides the Chrome channel.
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const url = arg('url', 'http://localhost:5180/');
const sizes = arg('sizes', '390x844,360x640').split(',').map((s) => s.split('x').map(Number));
const only = arg('story', null);
const workers = +arg('workers', 4);
const DIST = +arg('dist', 240), DUR = +arg('dur', 100), STEPS = +arg('steps', 10);
const MIN_FIRST_TRY = 0.95; // the spec gesture itself must work first time at least this often

const launch = { channel: 'chrome', headless: true };
if (process.env.CHROME_PATH) { delete launch.channel; launch.executablePath = process.env.CHROME_PATH; }
const b = await chromium.launch(launch);
// A production build shows only the private card unless the browser was unlocked (prototype/src/gate.ts).
const UNLOCKED = { name: 'pmds_unlocked', value: '1', url: new URL(url).origin };
const fails = [];
let swipes = 0, firstTry = 0, attempts1 = 0;

async function testStory(W, H, id) {
  const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true });
  await ctx.addCookies([UNLOCKED]); // act as the owner's unlocked browser: no api/ behind vite preview
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await p.goto(url, { waitUntil: 'networkidle' });
  // the feed draws only stories near the one on screen: scroll to this one first, then wait for it to mount
  await p.waitForSelector(`.feed-item[data-id="${id}"]`);
  await p.evaluate((id) => { const it = document.querySelector(`.feed-item[data-id="${id}"]`); document.querySelector('.feed').scrollTo({ top: it.offsetTop, behavior: 'instant' }); }, id);
  await p.waitForSelector(`.feed-item[data-id="${id}"] .track`);
  const info = () => p.evaluate((id) => {
    const it = document.querySelector(`.feed-item[data-id="${id}"]`); const tr = it.querySelector('.track'); const r = tr.getBoundingClientRect();
    return { pos: tr.scrollLeft / tr.clientWidth, left: tr.scrollLeft, n: it.querySelectorAll('.slide').length, y: Math.round(r.top + r.height / 2), feedTop: document.querySelector('.feed').scrollTop, itTop: it.offsetTop };
  }, id);
  await p.evaluate((id) => { const it = document.querySelector(`.feed-item[data-id="${id}"]`); document.querySelector('.feed').scrollTo({ top: it.offsetTop, behavior: 'instant' }); }, id);
  await p.waitForTimeout(400);
  const first = await info();
  const y = Math.min(Math.max(first.y, 100), H - 100);
  // dir -1: finger right-to-left (next slide); +1: left-to-right (previous). Default 240 px over 100 ms: 200 px sits right at the 50% snap point on a 390 px phone and flakes.
  let gid = 0;
  const swipe = async (dir, dist = DIST) => {
    const x0 = dir < 0 ? Math.round(W / 2 + dist / 2) : Math.round(W / 2 - dist / 2);
    const steps = STEPS, id = ++gid;
    // send events in order, each at its slot on the wall clock, so the gesture really lasts ~120 ms
    // (back-to-back awaits would stretch it with CDP round trips and lose the fling)
    const start = Date.now();
    const at = async (ms, params) => {
      const wait = start + ms - Date.now();
      if (wait > 0) await new Promise((res) => setTimeout(res, wait));
      await cdp.send('Input.dispatchTouchEvent', params);
    };
    await at(0, { type: 'touchStart', touchPoints: [{ x: x0, y, id }] });
    for (let i = 1; i <= steps; i++) await at((DUR * i) / steps, { type: 'touchMove', touchPoints: [{ x: x0 + (dir * dist * i) / steps, y, id }] });
    await at(DUR + 5, { type: 'touchEnd', touchPoints: [] });
    // let the fling and snap animation finish (needs ~650 ms), then wait until the track is parked on a slide boundary
    await p.waitForTimeout(700);
    for (let k = 0, last = -1, stable = 0; k < 20 && stable < 3; k++) {
      const l = (await info()).left;
      stable = l === last ? stable + 1 : 0;
      last = l;
      await p.waitForTimeout(50);
    }
    swipes++;
  };
  const check = async (dir, expect, label) => {
    const before = await info();
    const x0 = dir < 0 ? Math.round(W / 2 + 100) : Math.round(W / 2 - 100);
    const hit = await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); const s = e?.closest('.slide'); return e ? `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} in ${s ? s.className : '?'}` : 'none'; }, [x0, y]);
    // Retries use the IDENTICAL gesture (a different one would test a different property). Each is logged, and the run fails
    // if the first-attempt pass rate drops below MIN_FIRST_TRY. A swipe the app really eats fails every attempt.
    let r;
    for (let attempt = 1; attempt <= 3; attempt++) {
      await swipe(dir);
      r = await info();
      if (attempt === 1) attempts1++;
      if (Math.abs(r.pos - expect) <= 0.02) { if (attempt === 1) firstTry++; return true; }
      console.log(`RETRY ${W}x${H} ${id} ${label}: attempt ${attempt} ended on slide ${r.pos.toFixed(2)} (wanted ${expect})`);
      if (Math.abs(r.pos - before.pos) > 0.02) break; // moved to the wrong slide: do not retry
    }
    fails.push(`${W}x${H} ${id}: ${label}: expected slide ${expect} (from ${before.pos.toFixed(2)}), got ${r.pos.toFixed(2)}; touch started on ${hit}`);
    return false; // the story is stuck here, so stop rather than report every later swipe
  };
  let ok = true;
  for (let k = 1; ok && k < first.n; k++) ok = await check(-1, k, `forward swipe to ${k}`);
  for (let k = first.n - 2; ok && k >= 0; k--) ok = await check(1, k, `back swipe to ${k}`);
  const end = await info();
  if (Math.abs(end.feedTop - end.itTop) > 2) fails.push(`${W}x${H} ${id}: horizontal swipes moved the feed vertically`);
  await ctx.close();
}

for (const [W, H] of sizes) {
  const c = await b.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true });
  await c.addCookies([UNLOCKED]); // act as the owner's unlocked browser: no api/ behind vite preview
  const p0 = await c.newPage();
  await p0.goto(url, { waitUntil: 'networkidle' });
  await p0.waitForSelector('.feed-item[data-id]');
  const ids = (await p0.evaluate(() => [...document.querySelectorAll('.feed-item[data-id]')].map((e) => e.dataset.id))).filter((i) => !only || i === only);
  await c.close();
  const queue = [...ids];
  await Promise.all(Array.from({ length: Math.min(workers, queue.length) }, async () => {
    while (queue.length) await testStory(W, H, queue.shift());
  }));
  console.log(`${W}x${H}: ${ids.length} stories done`);
}
await b.close();
for (const f of fails) console.log('FAIL', f);
const rate = attempts1 ? firstTry / attempts1 : 0;
console.log(`swipes ${swipes}, gesture ${DIST}px/${DUR}ms, first-attempt pass rate ${(rate * 100).toFixed(1)}% (${firstTry}/${attempts1}), failures ${fails.length}`);
if (!attempts1) { console.log('FAIL no swipes were run (no stories found?)'); process.exit(1); }
if (rate < MIN_FIRST_TRY) { console.log(`FAIL first-attempt pass rate below ${MIN_FIRST_TRY * 100}%`); process.exit(1); }
process.exit(fails.length ? 1 : 0);
