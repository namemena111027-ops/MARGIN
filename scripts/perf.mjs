// Rough performance check with 100 / 500 / 1,000 / 5,000 transactions.
// Requires a running build: `npm run build && npx vite preview --port 4173`.
// Usage: node scripts/perf.mjs [baseUrl] [outFile]
// Numbers are single runs in headless Chromium on the machine that runs the script:
// use them to compare sizes, not as a promise about any user's device.
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';

const BASE = process.argv[2] ?? 'http://localhost:4173/';
const OUT = process.argv[3] ?? 'docs/perf-results.json';
const SIZES = [100, 500, 1000, 5000];
const TODAY = new Date('2026-12-14T10:00:00+08:00');

const browser = await chromium.launch();
const results = [];

for (const n of SIZES) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-TW', timezoneId: 'Asia/Taipei' });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.clock.setFixedTime(TODAY);
  await page.goto(BASE);
  await page.getByTestId('onboarding-demo').click();
  await page.getByTestId('demo-banner').waitFor();

  // Replace the demo transactions with n generated ones built from the demo templates
  // (expenses, income and transfers; refunds are left out because they link to an original).
  const bytes = await page.evaluate((count) => {
    const data = JSON.parse(localStorage.getItem('margin.data'));
    const templates = data.transactions.filter((t) => t.type !== 'refund');
    const out = [];
    const base = new Date(2026, 11, 14);
    for (let i = 0; i < count; i++) {
      const t = templates[i % templates.length];
      const d = new Date(base);
      d.setDate(base.getDate() - Math.floor((i * 365) / count));
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      out.push({ ...t, id: `perf_${i}`, title: `${t.title} ${i}`, date: iso });
    }
    data.transactions = out;
    const json = JSON.stringify(data);
    localStorage.setItem('margin.data', json);
    return json.length;
  }, n);

  await page.addInitScript(() => {
    window.__longTasks = [];
    new PerformanceObserver((list) => list.getEntries().forEach((e) => window.__longTasks.push(e.duration))).observe({ type: 'longtask', buffered: true });
  });

  const time = async (fn) => {
    const t0 = Date.now();
    await fn();
    return Date.now() - t0;
  };

  const loadOverview = await time(async () => {
    await page.goto(`${BASE}#/overview`);
    await page.reload();
    await page.getByTestId('kpi-expense').locator('[data-value]').first().waitFor();
  });
  const openTransactionsAll = await time(async () => {
    await page.goto(`${BASE}#/transactions?period=all`);
    await page.getByTestId('tx-count').filter({ hasText: String(n) }).waitFor();
  });
  const search = await time(async () => {
    await page.locator('#transactions-search').fill('早餐');
    await page.waitForFunction((total) => document.querySelector('[data-testid="tx-count"]')?.textContent !== String(total), n);
  });
  const filterSort = await time(async () => {
    await page.locator('#transactions-search').fill('');
    await page.getByRole('button', { name: '篩選' }).click();
    await page.getByLabel('最低金額').fill('500');
    await page.getByLabel('排序').selectOption('amount-desc');
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="transaction-row"]').length > 0);
  });
  const openInsights = await time(async () => {
    await page.goto(`${BASE}#/insights`);
    await page.getByRole('heading', { name: '分類分析' }).waitFor();
  });
  const addTransaction = await time(async () => {
    await page.goto(`${BASE}#/overview`);
    await page.getByRole('button', { name: '新增交易' }).first().click();
    const dialog = page.getByRole('dialog', { name: '新增交易' });
    await dialog.getByLabel('名稱').fill('效能測試');
    await dialog.getByLabel('金額').fill('500');
    await dialog.getByRole('button', { name: '新增', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
  });
  const longTasks = await page.evaluate(() => window.__longTasks ?? []);
  // Playwright's clock virtualizes performance. Measure the Chromium JS heap outside it.
  const cdp = await context.newCDPSession(page);
  const { usedSize } = await cdp.send('Runtime.getHeapUsage');
  await cdp.detach();
  results.push({
    transactions: n,
    storageKChars: Math.round(bytes / 1000),
    loadOverviewMs: loadOverview,
    transactionsAllMs: openTransactionsAll,
    searchMs: search,
    filterSortMs: filterSort,
    heapMB: Math.round(usedSize / 1048576),
    insightsMs: openInsights,
    addTransactionMs: addTransaction,
    longestTaskMs: Math.round(Math.max(0, ...longTasks)),
    consoleErrors: errors.length,
  });
  await context.close();
}
await browser.close();
writeFileSync(OUT, JSON.stringify({ date: new Date().toISOString(), note: 'single run, headless Chromium', results }, null, 2));
console.table(results);
