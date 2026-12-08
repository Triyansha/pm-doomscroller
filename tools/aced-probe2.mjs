import { chromium } from 'playwright-core';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333');
const p = await b.contexts()[0].newPage();
await p.goto('https://www.aced.io/courses/product-strategy/how-would-you-2x-grammarlys-paid-subscribers', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(5000);
const r = await p.evaluate(() => ({
  buttons: [...document.querySelectorAll('button,[role=tab],a')].map((e) => e.innerText.trim()).filter((t) => t && t.length < 40).slice(0, 80),
  tracks: [...document.querySelectorAll('track')].map((t) => t.src),
  video: [...document.querySelectorAll('video,iframe')].map((v) => v.src || v.currentSrc).slice(0, 3),
  hasTranscriptWord: /transcript/i.test(document.body.innerHTML),
}));
console.log(JSON.stringify(r, null, 1).slice(0, 2500));
await p.close(); process.exit(0);
