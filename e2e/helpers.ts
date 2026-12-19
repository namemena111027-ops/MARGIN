import { expect, type Page } from '@playwright/test';

/** All E2E runs use the same "today" so demo data and month comparisons are deterministic. */
export const TODAY = new Date('2026-12-14T10:00:00+08:00');

export async function freshApp(page: Page) {
  await page.clock.setFixedTime(TODAY);
  await page.goto('./');
  await expect(page.getByTestId('onboarding-start')).toBeVisible();
}

export async function demoApp(page: Page) {
  await freshApp(page);
  await page.getByTestId('onboarding-demo').click();
  await expect(page.getByTestId('demo-banner')).toBeVisible();
}

/** Reads a number like "$27,430" / "+$24,570" / "-$1,200" from an element's data-value or text. */
export async function moneyOf(page: Page, testId: string): Promise<number> {
  const el = page.getByTestId(testId).locator('[data-value]').first();
  const v = await el.getAttribute('data-value');
  return Number(v);
}

export function dialog(page: Page, name: string | RegExp) {
  return page.getByRole('dialog', { name });
}

export async function addTransaction(
  page: Page,
  t: { type?: '支出' | '收入' | '轉帳' | '退款'; title: string; amount: string; category?: string; account?: string; date?: string },
) {
  await page.getByRole('button', { name: '新增交易' }).first().click();
  const d = dialog(page, '新增交易');
  await expect(d).toBeVisible();
  if (t.type) await d.getByRole('radio', { name: t.type }).click();
  await d.getByLabel('名稱').fill(t.title);
  await d.getByLabel('金額').fill(t.amount);
  if ((t.date || t.account) && !await d.getByLabel('日期').isVisible()) await d.getByRole('button', { name: /更多選項/ }).click();
  if (t.date) await d.getByLabel('日期').fill(t.date);
  if (t.category) await d.getByLabel('分類').selectOption({ label: t.category });
  if (t.account) await d.getByLabel(/帳戶/).first().selectOption({ label: t.account });
  await d.getByRole('button', { name: '新增', exact: true }).click();
  await expect(d).toBeHidden();
}

export function collectConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}
