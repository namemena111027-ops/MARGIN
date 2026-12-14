import { expect, test } from '@playwright/test';
import { addTransaction, demoApp, dialog, moneyOf } from './helpers';

test('預算：新增分類預算、狀態門檻（注意／超出）、刪除', async ({ page }) => {
  await demoApp(page);
  await page.goto('./#/budgets');
  // 醫療 has no demo budget; set one so that spending crosses thresholds.
  await page.getByRole('listitem').filter({ hasText: '醫療' }).getByRole('button', { name: '設定' }).click();
  const d = dialog(page, '新增分類預算');
  await d.getByLabel('預算金額').fill('abc');
  await d.getByRole('button', { name: '儲存' }).click();
  await expect(d.getByRole('paragraph').filter({ hasText: /金額/ })).toBeVisible();
  // Current 醫療 spending in demo month is $940 → $1,000 budget = 94% → 接近上限.
  await d.getByLabel('預算金額').fill('1000');
  await d.getByRole('button', { name: '儲存' }).click();
  const row = page.getByTestId('budget-row').filter({ hasText: '醫療' });
  await expect(row).toHaveAttribute('data-level', 'near');
  await expect(row).toContainText('接近上限');

  await addTransaction(page, { title: '藥局', amount: '200', category: '醫療' });
  await expect(row).toHaveAttribute('data-level', 'over');
  await expect(row).toContainText('超出 $140');

  await row.getByRole('button', { name: '刪除醫療預算' }).click();
  await dialog(page, '刪除醫療預算？').getByRole('button', { name: '刪除' }).click();
  await expect(page.getByTestId('budget-row').filter({ hasText: '醫療' })).toHaveCount(0);
});

test('預算：複製上月預算到沒有預算的月份', async ({ page }) => {
  await demoApp(page);
  await page.getByRole('button', { name: '下個月' }).click();
  await page.goto('./#/budgets');
  await expect(page.getByTestId('current-month')).toHaveText('2027 年 1 月');
  await expect(page.getByTestId('budget-row')).toHaveCount(0);
  await page.getByRole('button', { name: '複製上月預算' }).first().click();
  await expect(page.getByTestId('budget-row')).toHaveCount(6);
});

test('儲蓄目標：建立、存入、提領不可超過餘額、完成', async ({ page }) => {
  await demoApp(page);
  await page.goto('./#/goals');
  await page.getByRole('button', { name: '新增目標' }).click();
  const d = dialog(page, '新增儲蓄目標');
  await d.getByLabel('目標名稱').fill('日本旅行');
  await d.getByLabel('目標金額').fill('40000');
  await d.getByLabel(/目前已存/).fill('5000');
  await d.getByRole('button', { name: '建立目標' }).click();
  const card = page.getByTestId('goal-card').filter({ hasText: '日本旅行' });
  await expect(card).toContainText('$5,000');
  await expect(card).toContainText('$35,000');

  await card.getByRole('button', { name: '存入' }).click();
  await dialog(page, '存入目標').getByLabel('金額').fill('5000');
  await dialog(page, '存入目標').getByRole('button', { name: '存入' }).click();
  await expect(card).toContainText('$10,000');

  await card.getByRole('button', { name: '提領' }).click();
  const w = dialog(page, '從目標提領');
  await w.getByLabel('金額').fill('20000');
  await w.getByRole('button', { name: '提領' }).click();
  await expect(w.getByText('最多可提領 $10,000')).toBeVisible();
  await page.keyboard.press('Escape');

  // Goals never change income / expense statistics.
  await page.goto('./#/overview');
  const expenseBefore = await moneyOf(page, 'kpi-expense');
  const incomeBefore = await moneyOf(page, 'kpi-income');
  await page.goto('./#/goals');
  await card.getByRole('button', { name: '日本旅行的更多操作' }).click();
  await page.getByRole('menuitem', { name: '標記為完成' }).click();
  await expect(page.getByRole('heading', { name: /已完成/ })).toBeVisible();
  await page.goto('./#/overview');
  await expect(page.getByTestId('kpi-expense')).toBeVisible();
  expect(await moneyOf(page, 'kpi-expense')).toBe(expenseBefore);
  expect(await moneyOf(page, 'kpi-income')).toBe(incomeBefore);
});
