import { chromium } from 'playwright-core';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333').catch(() => null);
if (!b) { console.log('chrome-not-running'); process.exit(0); }
const ctx = b.contexts()[0];
const urls = ctx.pages().map((p) => p.url());
const p = await ctx.newPage();
await p.goto('https://www.aced.io/courses/pm-intro/types-of-pm-interview-questions', { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {});
const t = await p.evaluate(() => (document.querySelector('main') || document.body).innerText);
console.log(JSON.stringify({ tabs: urls, len: t.length, gated: /unlock (the )?full course|upgrade to (premium|unlock)|join premium/i.test(t), loggedOutHints: /log in|sign up/i.test(t.slice(0, 400)), head: t.slice(0, 300) }));
await p.close();
process.exit(0);
