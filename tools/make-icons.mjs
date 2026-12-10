// Renders the app icon PNGs from the design (option C, mind-map node; owner pick 2026-12-10).
// Home-screen icons are full-bleed squares (iOS and Android round the corners themselves).
//   node tools/make-icons.mjs   -> prototype/public/apple-touch-icon.png, icon-192.png, icon-512.png
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const ART = '<path d="M16 16 L8 8.5 M16 16 L24.5 9 M16 16 L8.5 24.5 M16 16 L24 24" stroke="#8a8f9c" stroke-width="1.8" stroke-linecap="round"/><circle cx="8" cy="8.5" r="2.4" fill="#f1f2f5"/><circle cx="24.5" cy="9" r="2.4" fill="#f1f2f5"/><circle cx="8.5" cy="24.5" r="2.4" fill="#f1f2f5"/><circle cx="24" cy="24" r="2.4" fill="#f1f2f5"/><circle cx="16" cy="16" r="5" fill="#f2b84b"/>';
// a little inset so the outer nodes clear the rounded corners and Android's maskable safe zone
const svg = (inset) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#16171c"/><g transform="translate(16 16) scale(${inset}) translate(-16 -16)">${ART}</g></svg>`;
const launch = { channel: 'chrome', headless: true };
if (process.env.CHROME_PATH) { delete launch.channel; launch.executablePath = process.env.CHROME_PATH; }
const b = await chromium.launch(launch);
for (const [name, size, inset] of [['apple-touch-icon.png', 180, 0.86], ['icon-192.png', 192, 0.8], ['icon-512.png', 512, 0.8]]) {
  const p = await b.newPage({ viewport: { width: size, height: size } });
  await p.setContent(`<html><body style="margin:0">${svg(inset).replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  await p.screenshot({ path: fileURLToPath(new URL(`../prototype/public/${name}`, import.meta.url)), omitBackground: false });
  await p.close();
  console.log('wrote', name);
}
await b.close();
