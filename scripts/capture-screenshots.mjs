// Captures responsive screenshots and checks each page for horizontal overflow
// and console errors. Requires a running build: `npm run build && npx vite preview --port 4173`.
// Usage: node scripts/capture-screenshots.mjs [baseUrl] [outDir]
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = process.argv[2] ?? 'http://localhost:4173/';
const OUT = process.argv[3] ?? 'docs/screenshots';
const TODAY = new Date('2026-12-14T10:00:00+08:00');
const VIEWPORTS = [
  [1440, 900], [1366, 768], [1280, 800], [1024, 768], [768, 1024], [390, 844], [375, 667],
];
const PAGES = ['overview', 'transactions', 'budgets', 'insights', 'goals', 'settings'];
// Every page is checked at every size; images are kept for a representative subset.
const KEEP = (w, page) => page === 'overview' || page === 'transactions' || w === 1440 || w === 390;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const results = [];

for (const [width, height] of VIEWPORTS) {
  const mobile = width < 768;
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    isMobile: mobile,
    hasTouch: mobile,
    locale: 'zh-TW',
    timezoneId: 'Asia/Taipei',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.clock.setFixedTime(TODAY);
  await page.goto(BASE);
  await page.getByTestId('onboarding-demo').click();
  await page.getByTestId('demo-banner').waitFor();
  // Dismiss the "demo loaded" toast so it does not cover content in the images.
  for (const b of await page.getByRole('button', { name: '關閉通知' }).all()) await b.click();

  for (const name of PAGES) {
    await page.goto(`${BASE}#/${name}`);
    await page.waitForTimeout(900); // let entrance and chart animations settle
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const file = `${width}x${height}-${name}.png`;
    if (KEEP(width, name)) await page.screenshot({ path: `${OUT}/${file}` });
    results.push({ viewport: `${width}×${height}`, page: name, overflowPx: overflow, consoleErrors: errors.length, screenshot: KEEP(width, name) ? file : null });
    errors.length = 0;
  }
  if (width === 1440 || width === 390) {
    await page.evaluate(() => {
      const raw = JSON.parse(localStorage.getItem('margin.data'));
      raw.settings.theme = 'dark';
      localStorage.setItem('margin.data', JSON.stringify(raw));
    });
    await page.goto(`${BASE}#/overview`);
    await page.reload();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${OUT}/${width}x${height}-overview-dark.png` });
  }
  await context.close();
}
await browser.close();

writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 2));
const bad = results.filter((r) => r.overflowPx > 0 || r.consoleErrors > 0);
console.table(results.map(({ viewport, page, overflowPx, consoleErrors }) => ({ viewport, page, overflowPx, consoleErrors })));
console.log(bad.length === 0 ? 'ALL CLEAN' : `${bad.length} page/viewport combinations have overflow or console errors`);
process.exitCode = bad.length === 0 ? 0 : 1;
