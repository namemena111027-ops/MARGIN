import { expect, test } from '@playwright/test';
import { demoApp, dialog } from './helpers';

test('@mobile 手機：底部導覽、更多選單、新增交易、無水平捲動', async ({ page }) => {
  await demoApp(page);
  const nav = page.getByRole('navigation', { name: '主要導覽（手機）' });
  await expect(nav).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  await nav.getByRole('button', { name: '新增交易' }).click();
  const d = dialog(page, '新增交易');
  await d.getByLabel('名稱').fill('手機記帳');
  await d.getByLabel('金額').fill('120');
  await d.getByRole('button', { name: '新增', exact: true }).click();
  await expect(d).toBeHidden();

  await nav.getByRole('link', { name: '交易' }).click();
  await expect(page.getByTestId('transaction-row').filter({ hasText: '手機記帳' })).toBeVisible();

  await nav.getByRole('button', { name: '更多' }).click();
  await dialog(page, '更多功能').getByRole('link', { name: '儲蓄目標' }).click();
  await expect(page.getByTestId('goal-card').first()).toBeVisible();

  for (const name of ['overview', 'transactions', 'budgets', 'insights', 'goals', 'settings']) {
    await page.goto(`./#/${name}`);
    await page.waitForTimeout(500);
    const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(o, `${name} horizontal overflow`).toBeLessThanOrEqual(0);
  }
});
