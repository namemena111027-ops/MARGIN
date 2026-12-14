import { expect, test } from '@playwright/test';
import { addTransaction, demoApp } from './helpers';

/**
 * SEC-02: the app never talks to another origin, and nothing is logged to the console.
 * SET-08: the privacy statement is shown in Settings.
 */
test('隱私：完整操作期間所有網路請求都是同源，Console 沒有輸出；設定頁顯示隱私說明', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const foreign: string[] = [];
  const consoleMessages: string[] = [];
  page.on('request', (r) => {
    const url = r.url();
    if (url.startsWith('data:') || url.startsWith('blob:')) return;
    if (new URL(url).origin !== origin) foreign.push(url);
  });
  page.on('console', (m) => consoleMessages.push(`${m.type()}: ${m.text()}`));

  await demoApp(page);
  const pages = { overview: '總覽', transactions: '交易紀錄', budgets: '預算管理', insights: '支出分析', goals: '儲蓄目標', settings: '設定' };
  for (const [route, title] of Object.entries(pages)) {
    await page.goto(`./#/${route}`);
    await expect(page.getByRole('heading', { level: 1, name: new RegExp(`^${title}`) })).toBeVisible();
  }
  await page.goto('./#/transactions');
  await addTransaction(page, { title: '隱私測試', amount: '123', category: '餐飲' });
  await page.getByRole('button', { name: '匯出' }).click();
  const download = page.waitForEvent('download');
  await page.getByTestId('export-confirm').click();
  await download;

  await page.goto('./#/settings');
  await expect(page.getByText('此版本使用本機儲存，資料不會自動同步至其他裝置。')).toBeVisible();

  expect(foreign).toEqual([]);
  expect(consoleMessages).toEqual([]);
});
