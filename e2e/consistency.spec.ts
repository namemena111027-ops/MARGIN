import { expect, test, type Page } from '@playwright/test';
import { addTransaction, collectConsoleErrors, demoApp, dialog, moneyOf } from './helpers';

const num = (s: string) => Number(s.replace(/[^0-9-]/g, ''));

async function foodOnDonut(page: Page): Promise<number> {
  // textContent includes the visually hidden separators: "餐飲，$5,750，占 21%，查看交易".
  const label = await page.getByRole('button', { name: /^餐飲\s*，/ }).textContent();
  return num(label!.split('，')[1]!);
}

async function foodBudgetSpent(page: Page): Promise<number> {
  await page.goto('./#/budgets');
  const row = page.getByTestId('budget-row').filter({ hasText: '餐飲' });
  const text = await row.innerText();
  return num(text.match(/\$([\d,]+) \/ \$/)![1]!);
}

test('B. 範例資料各頁一致；新增一筆 $500 餐飲支出後總覽、分類、預算、分析同步更新並保存', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await demoApp(page);

  const expenseBefore = await moneyOf(page, 'kpi-expense');
  const netBefore = await moneyOf(page, 'kpi-net');
  const foodBefore = await foodOnDonut(page);
  const budgetFoodBefore = await foodBudgetSpent(page);
  expect(budgetFoodBefore).toBe(foodBefore);

  // Transactions page total must equal the overview total for the same month.
  await page.goto('./#/transactions');
  await expect(page.getByTestId('tx-summary')).toContainText(`支出 $${expenseBefore.toLocaleString('en-US')}`);

  await addTransaction(page, { title: '晚餐聚會', amount: '500', category: '餐飲' });
  await expect(page.getByText(/已新增/)).toBeVisible();

  await page.goto('./#/overview');
  await expect.poll(() => moneyOf(page, 'kpi-expense')).toBe(expenseBefore + 500);
  expect(await moneyOf(page, 'kpi-net')).toBe(netBefore - 500);
  expect(await foodOnDonut(page)).toBe(foodBefore + 500);
  expect(await foodBudgetSpent(page)).toBe(budgetFoodBefore + 500);

  await page.goto('./#/insights');
  await expect(page.getByRole('row', { name: /^餐飲/ })).toContainText(`$${(foodBefore + 500).toLocaleString('en-US')}`);

  // Persisted after a reload.
  await page.reload();
  await page.goto('./#/overview');
  expect(await moneyOf(page, 'kpi-expense')).toBe(expenseBefore + 500);

  // Clearing demo data keeps the user's own record.
  await page.getByTestId('demo-banner').getByRole('button', { name: '清除範例資料' }).click();
  await dialog(page, '清除所有範例資料？').getByRole('button', { name: '清除範例資料' }).click();
  await expect(page.getByTestId('demo-banner')).toHaveCount(0);
  expect(await moneyOf(page, 'kpi-expense')).toBe(500);
  await page.goto('./#/transactions');
  await expect(page.getByTestId('transaction-row')).toHaveCount(1);
  await expect(page.getByTestId('transaction-row')).toContainText('晚餐聚會');
  expect(errors).toEqual([]);
});

test('B2. 轉帳不計入收支；退款抵減分類支出而非收入', async ({ page }) => {
  await demoApp(page);
  const income = await moneyOf(page, 'kpi-income');
  const expense = await moneyOf(page, 'kpi-expense');
  await addTransaction(page, { type: '轉帳', title: '提款測試', amount: '2,000' });
  await page.goto('./#/overview');
  expect(await moneyOf(page, 'kpi-income')).toBe(income);
  expect(await moneyOf(page, 'kpi-expense')).toBe(expense);

  await addTransaction(page, { type: '退款', title: '退貨測試', amount: '300', category: '購物' });
  await page.goto('./#/overview');
  expect(await moneyOf(page, 'kpi-income')).toBe(income);
  expect(await moneyOf(page, 'kpi-expense')).toBe(expense - 300);
});

test('B3. 月份切換：上一個月的數字與交易頁一致，月份標籤正確', async ({ page }) => {
  await demoApp(page);
  await page.getByRole('button', { name: '上個月' }).click();
  await expect(page.getByTestId('current-month')).toHaveText('2026 年 11 月');
  const expense = await moneyOf(page, 'kpi-expense');
  await page.goto('./#/transactions');
  await expect(page.getByTestId('current-month')).toHaveText('2026 年 11 月');
  await expect(page.getByTestId('tx-summary')).toContainText(`支出 $${expense.toLocaleString('en-US')}`);
});
