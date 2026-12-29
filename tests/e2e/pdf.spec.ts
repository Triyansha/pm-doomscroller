// Task 25 e2e: the + sheet's PDF tab end to end, in Google Chrome, against the real router and
// handlers (tests/e2e/server.ts: pglite, in-memory Blob, LLM_FAKE=1; see there for why this is
// not `vercel dev`). Flow: choose text.pdf → Send → the tracker reaches Ready → Open the story
// shows slide 1 of the new private story; then Delete (with the in-sheet confirm) empties the list.
//
// Run: PMDS_E2E=1 npm --prefix prototype run build -- --outDir dist-e2e && npm run test:e2e
// (CHROME_PATH overrides the Chrome channel, as in tools/audit.mjs.)
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type LaunchOptions } from 'playwright-core';
import FAKE_STORY from '../../server/pdf/fake-story.json' with { type: 'json' };
import { startServer, type E2eServer } from './server';

const OWNER_KEY = 'e2e-owner-key-0123456789';
const DIST = fileURLToPath(new URL('../../prototype/dist-e2e', import.meta.url));
const PDF = fileURLToPath(new URL('../fixtures/pdf/text.pdf', import.meta.url));
const HASH = createHash('sha256').update(readFileSync(PDF)).digest('hex');

let server: E2eServer;
let browser: Browser;

before(async () => {
  if (!existsSync(`${DIST}/index.html`)) throw new Error('Build the e2e bundle first: PMDS_E2E=1 npm --prefix prototype run build -- --outDir dist-e2e');
  Object.assign(process.env, {
    OWNER_KEY,
    LLM_FAKE: '1',
    CRON_SECRET: 'e2e-cron-secret',
    // handleUpload signs the client token locally from this; nothing reaches Vercel
    BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_e2estore123_secretsecretsecretsecret',
  });
  for (const k of ['ANTHROPIC_API_KEY', 'DATABASE_URL', 'VERCEL_ENV', 'VERCEL_URL', 'APP_ORIGIN', 'VERCEL_AUTOMATION_BYPASS_SECRET']) delete process.env[k];
  server = await startServer({ dist: DIST });
  const launch: LaunchOptions = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, headless: true } : { channel: 'chrome', headless: true };
  browser = await chromium.launch(launch);
});

after(async () => {
  await browser?.close();
  await server?.close();
});

test('PDF tab: choose text.pdf → Send → Ready → Open the story shows slide 1; Delete asks first', { timeout: 120_000 }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 } }); // the smallest audited size
  // The only seam: the e2e bundle uploads through this instead of Vercel Blob (prototype/src/api.ts).
  await ctx.addInitScript(() => {
    (window as unknown as { __pmdsUpload: unknown }).__pmdsUpload = async (pathname: string, file: Blob) => {
      const r = await fetch(`/__e2e/blob/${encodeURIComponent(pathname)}`, { method: 'PUT', body: file });
      if (!r.ok) throw new Error(`upload failed: ${r.status}`);
    };
  });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto(`${server.url}/?key=${OWNER_KEY}`); // /api/unlock sets the owner cookie, then /
  // Add lives in the menu at the top right since the glass redesign (owner, 2026-12-12)
  await page.waitForSelector('button.strip-menu[aria-label^="Menu"]');
  await page.click('button.strip-menu[aria-label^="Menu"]');
  await page.click('button:has-text("Add to library")');
  await page.click('role=tab[name="PDF"]');
  await page.setInputFiles('.drop input[type=file]', PDF);
  await page.waitForSelector('.picked');
  await page.click('.picked-actions button:has-text("Send")');

  // the tracker runs to Ready on the server's own steps (no page reload)
  const open = page.locator('.jobs > li button:has-text("Open the story")');
  await open.waitFor({ timeout: 90_000 });
  const stepClasses = await page.$$eval('.jobs > li ol.steps li', (lis) => lis.map((li) => `${li.textContent}:${li.className}`));
  assert.deepEqual(stepClasses, ['Sent:done', 'Reading:done', 'Writing:done', 'Checking:done', 'Ready:done']);
  assert.ok(server.blob.files.has(`pdf/${HASH}.pdf`), 'the file went to (fake) Blob at pdf/<sha256>.pdf');

  await open.click();
  const storyId = `pdf-${HASH.slice(0, 10)}`;
  const item = page.locator(`.feed-item[data-id="${storyId}"]`);
  await item.waitFor({ timeout: 20_000 });
  // scrolled to the story, on its first slide
  await page.waitForFunction((id) => {
    const el = document.querySelector(`.feed-item[data-id="${id}"]`);
    const feed = document.querySelector('.feed');
    if (!el || !feed) return false;
    const top = el.getBoundingClientRect().top - feed.getBoundingClientRect().top;
    const track = el.querySelector('.track');
    return Math.abs(top) < 4 && (!track || track.scrollLeft < 4);
  }, storyId, { timeout: 10_000 });
  const firstSlide = FAKE_STORY.slides[0]!.h;
  assert.ok((await item.textContent())?.includes(firstSlide), `slide 1 shows "${firstSlide}"`);

  // Delete, confirmed inside the sheet (a window.confirm would fail this: dialogs are dismissed)
  let dialogs = 0;
  page.on('dialog', (d) => { dialogs++; void d.dismiss(); });
  await page.click('button.strip-menu[aria-label^="Menu"]');
  await page.click('button:has-text("Add to library")');
  await page.click('role=tab[name="PDF"]');
  await page.locator('.jobs > li button:has-text("Delete")').click();
  // every pill in the confirm step is a 44x44 hit target at least
  for (const b of await page.locator('.pdf-confirm button').all()) {
    const box = (await b.boundingBox())!;
    assert.ok(box.height >= 44 && box.width >= 44, `pill ${await b.textContent()} is ${box.width}x${box.height}`);
  }
  await page.locator('.pdf-confirm button:has-text("Delete")').click();
  await page.locator('.jobs').waitFor({ state: 'detached', timeout: 10_000 });
  assert.equal(dialogs, 0);
  assert.ok(!server.blob.files.has(`pdf/${HASH}.pdf`), 'the stored file is gone');

  assert.deepEqual(errors, []);
  await ctx.close();
});
