import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await p.goto('http://localhost:5180/', { waitUntil: 'networkidle' });
console.log(await p.evaluate(() => ({ doc: document.scrollingElement.scrollTop, bar: document.querySelector('.bar').getBoundingClientRect().toJSON(), feed: document.querySelector('.feed').getBoundingClientRect().toJSON(), app: document.querySelector('.app').getBoundingClientRect().height, sh: document.body.scrollHeight })));
await b.close();
