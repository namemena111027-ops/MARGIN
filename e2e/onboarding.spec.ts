import { expect, test } from '@playwright/test';
import { collectConsoleErrors, freshApp, moneyOf } from './helpers';

test('A. 首次使用：手動設定帳戶與預算，新增第一筆交易，重新整理後仍存在', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await freshApp(page);
  await page.getByTestId('onboarding-start').click();
  await expect(page.getByRole('heading', { name: '選擇貨幣' })).toBeVisible();
  await page.getByRole('button', { name: '下一步' }).click();

  await expect(page.getByRole('heading', { name: '設定帳戶' })).toBeVisible();
  // Validation: empty account name is rejected.
  await page.getByLabel('帳戶 1 名稱').fill('');
  await page.getByRole('button', { name: '下一步' }).click();
  await expect(page.getByText('請輸入帳戶名稱')).toBeVisible();
  await page.getByLabel('帳戶 1 名稱').fill('錢包');
  await page.getByRole('button', { name: '下一步' }).click();

  await expect(page.getByRole('heading', { name: '每月預算' })).toBeVisible();
  await page.getByLabel(/每月總預算/).fill('20000');
  await page.getByRole('button', { name: '下一步' }).click();

  await expect(page.getByRole('heading', { name: '第一筆交易' })).toBeVisible();
  await page.getByLabel('名稱').fill('午餐');
  await page.getByLabel('金額').fill('1,250');
  await page.getByTestId('onboarding-finish').click();

  await expect(page.getByRole('heading', { name: /總覽/ })).toBeVisible();
  await expect(page.getByTestId('demo-banner')).toHaveCount(0);
  expect(await moneyOf(page, 'kpi-expense')).toBe(1250);
  await expect(page.getByTestId('kpi-expense')).toContainText('$1,250');
  await expect(page.getByTestId('budget-remaining')).toContainText('$18,750');
  // Savings rate must not be NaN when income is 0.
  await expect(page.getByTestId('kpi-savings-rate')).toContainText('—');
  await expect(page.getByTestId('kpi-savings-rate')).not.toContainText('NaN');

  await page.reload();
  await expect(page.getByTestId('kpi-expense')).toContainText('$1,250');
  await page.goto('./#/transactions');
  await expect(page.getByTestId('transaction-row')).toHaveCount(1);
  await expect(page.getByTestId('transaction-row').first()).toContainText('錢包');
  expect(errors).toEqual([]);
});

test('A2. 首次使用：跳過所有選填步驟後顯示空狀態', async ({ page }) => {
  await freshApp(page);
  await page.getByTestId('onboarding-start').click();
  await page.getByRole('button', { name: '下一步' }).click();
  await page.getByRole('button', { name: '下一步' }).click();
  await page.getByRole('button', { name: '略過' }).click();
  await page.getByTestId('onboarding-skip-tx').click();
  await expect(page.getByText('還沒有任何交易')).toBeVisible();
  await page.goto('./#/insights');
  await expect(page.getByText('目前資料不足，累積更多交易後即可查看消費趨勢。')).toBeVisible();
});
