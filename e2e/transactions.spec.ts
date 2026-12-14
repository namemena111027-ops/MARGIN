import { expect, test } from '@playwright/test';
import { addTransaction, demoApp, dialog } from './helpers';

test('C. 交易：驗證、搜尋、篩選、排序、編輯、刪除與復原', async ({ page }) => {
  await demoApp(page);

  // Validation: empty title / zero amount are rejected and nothing is saved.
  await page.getByRole('button', { name: '新增交易' }).first().click();
  const form = dialog(page, '新增交易');
  await form.getByLabel('金額').fill('0');
  await form.getByRole('button', { name: '新增', exact: true }).click();
  await expect(form.getByText('請輸入交易名稱')).toBeVisible();
  await expect(form.getByLabel('名稱')).toBeFocused();
  await form.getByLabel('名稱').fill('測試');
  await form.getByRole('button', { name: '新增', exact: true }).click();
  await expect(form.getByText(/金額必須大於/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(form).toBeHidden();

  await addTransaction(page, { title: 'Zebra 書店', amount: '880', category: '教育', date: '2026-12-10' });
  await page.goto('./#/transactions');

  // Live search over title.
  await page.getByLabel('搜尋交易').first().fill('zebra');
  await expect(page.getByTestId('transaction-row')).toHaveCount(1);
  await expect(page.getByTestId('tx-count')).toHaveText('1');
  // Search matches category names too.
  await page.getByLabel('搜尋交易').first().fill('教育');
  await expect(page.getByTestId('transaction-row').first()).toBeVisible();
  await page.getByRole('button', { name: '清除搜尋' }).click();

  // Combined filters: type + category.
  await page.getByRole('button', { name: '篩選' }).click();
  await page.getByRole('button', { name: '收入', exact: true }).click();
  const incomeRows = page.getByTestId('transaction-row');
  await expect(incomeRows.first()).toContainText('收入');
  const n = await incomeRows.count();
  for (let i = 0; i < n; i += 1) await expect(incomeRows.nth(i)).toContainText('收入');
  await page.getByRole('button', { name: '清除全部' }).click();

  // Amount range.
  await page.getByLabel('最低金額').fill('10000');
  for (const row of await page.getByTestId('transaction-row').all()) {
    const amount = Number((await row.locator('td').nth(5).innerText()).replace(/[^0-9]/g, ''));
    expect(amount).toBeGreaterThanOrEqual(10000);
  }
  await page.getByLabel('最低金額').fill('');

  // Sort by amount, high → low.
  await page.getByLabel('排序').selectOption('amount-desc');
  const amounts = await page.getByTestId('transaction-row').locator('td:nth-child(6)').allInnerTexts();
  const values = amounts.map((s) => Number(s.replace(/[^0-9]/g, '')));
  expect(values).toEqual([...values].sort((a, b) => b - a));

  // Edit.
  await page.getByLabel('搜尋交易').first().fill('Zebra');
  await page.getByRole('button', { name: '編輯「Zebra 書店」' }).click();
  const edit = dialog(page, '編輯交易');
  await edit.getByLabel('金額').fill('990');
  await edit.getByRole('button', { name: '儲存變更' }).click();
  await expect(page.getByTestId('transaction-row')).toContainText('$990');

  // Delete (with confirmation) then undo.
  await page.getByRole('button', { name: '刪除「Zebra 書店」' }).click();
  await dialog(page, '刪除這筆交易？').getByRole('button', { name: '刪除' }).click();
  await expect(page.getByTestId('transaction-row')).toHaveCount(0);
  await page.getByRole('button', { name: '復原' }).click();
  await expect(page.getByTestId('transaction-row')).toHaveCount(1);
});

test('C2. 點擊總覽的分類可前往該分類的交易明細', async ({ page }) => {
  await demoApp(page);
  await page.getByRole('button', { name: /^餐飲\s*，/ }).click();
  await expect(page).toHaveURL(/#\/transactions\?.*category=cat_food/);
  const rows = page.getByTestId('transaction-row');
  await expect(rows.first()).toBeVisible();
  for (const row of (await rows.all()).slice(0, 10)) await expect(row).toContainText('餐飲');
});
