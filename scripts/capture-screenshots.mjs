// Captures responsive screenshots and checks each page for horizontal overflow
// and console errors. Requires a running build: `npm run build && npx vite preview --port 4173`.
// Usage: node scripts/capture-screenshots.mjs [baseUrl] [outDir]
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = process.argv[2] ?? 'http://localhost:4173/';
const OUT = process.argv[3] ?? 'docs/screenshots';
const TODAY = new Date('2026-12-18T10:00:00+08:00');
const VIEWPORTS = [
  [1440, 900], [1366, 768], [1280, 800], [1024, 768], [768, 1024], [390, 844], [375, 667],
];
const PAGES = ['overview', 'transactions', 'budgets', 'insights', 'goals', 'settings'];
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const results = [];

for (const [width, height] of VIEWPORTS) {
  const mobile = width < 768;
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    isMobile: mobile,
    hasTouch: mobile,
    locale: 'zh-TW',
    timezoneId: 'Asia/Taipei',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(String(r.status())); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.clock.setFixedTime(TODAY);
  await page.goto(BASE);
  await page.getByTestId('onboarding-demo').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(420);
  await page.screenshot({ path: `${OUT}/${width}x${height}-welcome.png` });
  await page.getByTestId('onboarding-demo').click();
  await page.getByTestId('demo-banner').waitFor();
  // Let the notification expire. Clicking during its exit can race unmount.
  await page.getByRole('button', { name: '關閉通知' }).first().waitFor({state:'hidden'});

  for (const name of PAGES) {
    await page.goto(`${BASE}#/${name}`);
    await page.locator(`#main [data-route="${name}"]`).waitFor();
    await page.waitForTimeout(900); // let entrance and chart animations settle
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const file = `${width}x${height}-${name}.png`;
    await page.screenshot({ path: `${OUT}/${file}` });
    results.push({ viewport: `${width}×${height}`, page: name, overflowPx: overflow, consoleErrors: errors.length, screenshot: file });
    errors.length = 0;
  }
  await page.goto(`${BASE}#/overview`);
  await page.getByRole('button', {name: '新增交易', exact: true}).first().click();
  const dialog = page.getByRole('dialog', {name: '新增交易'});
  await dialog.waitFor();
  await page.waitForTimeout(450);
  const box = await dialog.boundingBox();
  if (!box || box.x < -1 || box.y < -1 || box.x+box.width > width+1 || box.y+box.height > height+1)
    throw new Error(`Dialog outside viewport at ${width}x${height}`);
  await page.screenshot({ path: `${OUT}/${width}x${height}-dialog.png` });
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  if (errors.length) throw new Error('Unexpected browser error in transaction form');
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
