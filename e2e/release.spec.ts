import { expect, test } from '@playwright/test';
import { addTransaction, collectConsoleErrors, demoApp, dialog, freshApp, moneyOf } from './helpers';
import type { AppData } from '../src/domain/types';

test('F. 預覽不寫入，實際載入後每月淨結餘一致，圖表數據與表格相符', async ({ page }) => {
  await freshApp(page);
  const preview = page.getByRole('region', { name: '範例收支預覽' });
  const net = await preview.locator('strong').innerText();
  await preview.getByRole('button', { name: '預覽前一個月' }).click();
  await expect(preview).toContainText('11 月');
  await preview.getByRole('button', { name: '預覽下一個月' }).click();
  expect(await page.evaluate(() => localStorage.getItem('margin.data'))).toBeNull();
  await page.getByTestId('onboarding-demo').click();
  await expect(page.getByTestId('kpi-net')).toContainText(net);
  const chart = page.locator('#cashflow');
  await expect(chart.locator('figure')).toBeVisible();
  await chart.getByText('以表格檢視').click();
  const last = chart.getByRole('row').last();
  const expense = await moneyOf(page, 'kpi-expense');
  await expect(last).toContainText('$' + expense.toLocaleString('en-US'));
  await expect(last).toContainText(net.replace('+', ''));
  for (const n of [3, 6, 12]) {
    await chart.getByRole('radio', { name: `${n} 個月`, exact: true }).click();
    await expect(chart.locator('tbody tr')).toHaveCount(n);
    await expect(chart.getByRole('row').last()).toContainText(net);
  }
  await chart.getByText('顯示圖表').click();
  await expect(chart.locator('figure')).toBeVisible();
});

test('G. 使用者的支出保留於清除及重載範例之後，帳戶沒有重複 ID', async ({ page }) => {
  await demoApp(page);
  await addTransaction(page, { title: '自己的餐點', amount: '512', category: '餐飲' });
  await page.getByTestId('demo-banner').getByRole('button', { name: '清除範例資料' }).click();
  await dialog(page, '清除所有範例資料？').getByRole('button', { name: '清除範例資料' }).click();
  await expect(page.getByTestId('demo-banner')).toHaveCount(0);
  await page.goto('./#/settings');
  await page.getByRole('button', { name: '載入範例資料' }).click();
  await expect(page.getByTestId('demo-banner')).toBeVisible();
  await page.reload();
  const state: AppData = await page.evaluate(() => JSON.parse(localStorage.getItem('margin.data')!));
  const ids = new Set(state.accounts.map((a) => a.id));
  expect(ids.size).toBe(state.accounts.length);
  expect(state.transactions.filter((t) => !t.isDemo).map((t) => t.amount)).toEqual([512]);
  expect(state.transactions.every((t) => ids.has(t.accountId) && (!t.toAccountId || ids.has(t.toAccountId)))).toBe(true);
  await expect(page.getByRole('heading', { name: '帳戶管理' })).toBeVisible();
});

test('H. 新增帳戶與自訂分類、選取日期格式、重新載入及交易連動', async ({ page }) => {
  await demoApp(page);
  await page.goto('./#/settings');
  const date = page.locator('#setting-date');
  await date.selectOption({ index: 1 });
  const selected = await date.inputValue();
  await page.getByRole('button', { name: '支出分類', exact: true }).click();
  const category = dialog(page, '新增支出分類');
  await category.getByLabel('名稱', { exact: true }).fill('版畫材料');
  await category.getByRole('button', { name: '儲存' }).click();
  await expect(category).toBeHidden();
  await page.getByRole('button', { name: '新增帳戶', exact: true }).click();
  const account = dialog(page, '新增帳戶');
  await account.getByLabel('帳戶名稱').fill('零用錢');
  await account.getByRole('button', { name: '儲存' }).click();
  await expect(account).toBeHidden();
  await page.reload();
  await expect(date).toHaveValue(selected);
  await page.goto('./#/transactions');
  await addTransaction(page, { title: '刻刀', amount: '215', account: '零用錢（銀行帳戶）', category: '版畫材料' });
  await page.getByRole('searchbox', { name: '搜尋交易' }).fill('版畫材料');
  await expect(page.getByTestId('tx-count')).toHaveText('1');
  await expect(page.getByTestId('tx-summary')).toContainText('支出 $215');
});

test('I. 同月負分類退款的圓環與總支出有可核對的調節項', async ({ page }) => {
  await demoApp(page);
  await page.getByTestId('demo-banner').getByRole('button').click();
  await dialog(page, '清除所有範例資料？').getByRole('button', { name: '清除範例資料' }).click();
  await expect(page.getByTestId('demo-banner')).toHaveCount(0);
  await addTransaction(page, { title: '午餐', amount: '500', category: '餐飲' });
  await addTransaction(page, { type: '退款', title: '跨期退款', amount: '80', category: '購物' });
  expect(await moneyOf(page, 'kpi-expense')).toBe(420);
  await expect(page.locator('#breakdown')).toContainText('購物 -$80');
  await expect(page.locator('#breakdown')).toContainText('正淨支出$500');
  await page.locator('#breakdown').getByText('購物 -$80').click();
  await expect(page.getByTestId('tx-count')).toHaveText('1');
  await expect(page.getByTestId('tx-summary')).toContainText('支出 -$80');
});

test('J. 快速切換與重複操作不殘留遮罩，減少動態效果後仍可記帳', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await demoApp(page);
  const before = await moneyOf(page, 'kpi-expense');
  for (let i = 0; i < 6; i++) {
    await page.getByRole('button', { name: '上個月', exact: true }).click();
    await page.getByRole('button', { name: '下個月', exact: true }).click();
    await page.keyboard.press('n');
    await expect(dialog(page, '新增交易')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#root')).toHaveJSProperty('inert', false);
  }
  await expect(page.locator('[role=dialog]')).toHaveCount(0);
  expect(await moneyOf(page, 'kpi-expense')).toBe(before);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await addTransaction(page, { title: '鍵盤測試', amount: '31' });
  expect(await moneyOf(page, 'kpi-expense')).toBe(before + 31);
  await page.reload();
  await expect(page.getByTestId('kpi-expense')).toContainText('$' + (before + 31).toLocaleString('en-US'));
  expect(errors).toEqual([]);
});

test('K. 無法寫入時保留既有帳本，重新整理仍可讀取', async ({ page }) => {
  await demoApp(page);
  const before = await moneyOf(page, 'kpi-expense');
  const full = () => {
    Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); };
  };
  await page.addInitScript(full);
  await page.evaluate(full);
  await page.getByRole('button', { name: '新增交易' }).first().click();
  const d = dialog(page, '新增交易');
  await d.getByLabel('名稱').fill('寫入失敗');
  await d.getByLabel('金額').fill('125');
  await d.getByRole('button', { name: '新增', exact: true }).click();
  await expect(d).toBeVisible();
  await expect(page.getByText(/儲存空間已滿/).first()).toBeVisible();
  await page.reload();
  expect(await moneyOf(page, 'kpi-expense')).toBe(before);
});
