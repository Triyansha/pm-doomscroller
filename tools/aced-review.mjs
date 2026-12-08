// Signed-in Aced lesson review (resumable). Uses your installed Google Chrome with a private profile.
//   node tools/aced-review.mjs login   -> opens Chrome; sign in to aced.io, then close the window
//   node tools/aced-review.mjs crawl   -> headless; fetches every needs-signin lesson, resumes where it stopped
// Lesson text goes to guide/aced-raw/ (git-ignored, private) for synthesis in our own words.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROFILE = path.join(ROOT, '.aced-profile');
const COV = path.join(ROOT, 'guide', 'aced-coverage.json');
const RAW = path.join(ROOT, 'guide', 'aced-raw');
const LOG = path.join(ROOT, 'guide', 'aced-review.log');
const GATE = /unlock (the )?full course|upgrade to (premium|unlock)|sign in to (watch|continue)|join premium/i;
const log = (m) => { const l = `${new Date().toISOString().slice(0, 19)}  ${m}`; console.log(l); fs.appendFileSync(LOG, l + '\n'); };
const save = (rows) => { fs.writeFileSync(COV + '.tmp', JSON.stringify(rows, null, 1)); fs.renameSync(COV + '.tmp', COV); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Google refuses sign-in in automation-controlled browsers, so login launches a NORMAL Chrome
// (own profile, remote debugging on 9333). You sign in by hand and leave the window open;
// crawl then attaches to that same Chrome over CDP.
import { spawn } from 'node:child_process';
const CDP = 'http://127.0.0.1:9333';
async function login() {
  spawn('open', ['-na', 'Google Chrome', '--args', `--user-data-dir=${PROFILE}`, '--remote-debugging-port=9333', '--no-first-run', 'https://www.aced.io/login'], { stdio: 'ignore', detached: true }).unref();
  log('login: normal Chrome window opened. Sign in to Aced (Google sign-in works here), then LEAVE THE WINDOW OPEN.');
}

async function crawl() {
  fs.mkdirSync(RAW, { recursive: true });
  const rows = JSON.parse(fs.readFileSync(COV, 'utf8'));
  const todo = rows.filter((r) => r.status === 'needs-signin' && !r.duplicate_of);
  log(`crawl: ${todo.length} lessons to fetch`);
  const browser = await chromium.connectOverCDP(CDP).catch(() => null);
  if (!browser) { log('STOP: Chrome with the Aced session is not running. Run: node tools/aced-review.mjs login'); process.exit(2); }
  const ctx = browser.contexts()[0];
  const page = await ctx.newPage();
  let gatedStreak = 0;
  for (const [i, r] of todo.entries()) {
    let data;
    try {
      await page.goto(r.url, { waitUntil: 'domcontentloaded', timeout: 45000 }); await sleep(3500);
      for (const name of ['Transcript', 'Show transcript', 'View transcript']) {
        const b = page.getByRole('button', { name });
        if (await b.count()) { await b.first().click().catch(() => {}); await sleep(800); break; }
      }
      data = await page.evaluate(() => {
        const pick = document.querySelector('main') || document.querySelector('article') || document.body;
        const tr = [...document.querySelectorAll('[class*="ranscript" i],[data-testid*="ranscript" i]')].map((e) => e.innerText).join('\n');
        return { text: pick.innerText, transcript: tr, title: document.title };
      });
    } catch (e) { log(`error  ${r.id}  ${String(e).slice(0, 140)}`); continue; }
    const body = `${data.transcript}\n${data.text}`;
    const now = new Date().toISOString().slice(0, 10);
    if (GATE.test(data.text) && data.text.length < 3000) {
      gatedStreak++;
      r.access_basis = `signed-in fetch still gated ${now}`;
      log(`gated  ${r.id}`);
      if (gatedStreak >= 3) { log('STOP: 3 gated pages in a row. Session missing or expired. Run: node tools/aced-review.mjs login'); save(rows); await page.close(); process.exit(2); }
      continue;
    }
    gatedStreak = 0;
    const isVideo = r.type === 'video';
    const hasTr = data.transcript.trim().length > 0 || (isVideo && data.text.length > 4000);
    fs.writeFileSync(path.join(RAW, r.id.replaceAll('/', '__') + '.md'), `# ${data.title}\n${r.url}\n\n${body}`);
    Object.assign(r, { access: 'gated', fetched_at: now, raw_chars: body.length, has_transcript: hasTr, status: isVideo && !hasTr ? 'skipped-no-transcript' : 'fetched-awaiting-synthesis' });
    log(`${r.status.padEnd(28)} ${i + 1}/${todo.length}  ${r.id}  ${body.length} chars`);
    save(rows);
    await sleep(2500);
  }
  save(rows); await page.close(); log('crawl: done');
}

({ login, crawl })[process.argv[2] || 'crawl']().catch((e) => { log(`fatal ${e}`); process.exit(1); });
