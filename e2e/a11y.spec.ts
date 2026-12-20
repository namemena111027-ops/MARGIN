import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { demoApp, dialog, freshApp } from './helpers';

const PAGES = ['overview', 'transactions', 'budgets', 'insights', 'goals', 'settings'];

for (const theme of ['light', 'dark'] as const) {
  test(`axe：六個頁面無嚴重無障礙問題（${theme}）`, async ({ page }) => {
    await demoApp(page);
    if (theme === 'dark') {
      await page.goto('./#/settings');
      await page.getByRole('radio', { name: '深色' }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    }
    const report: string[] = [];
    for (const name of PAGES) {
      await page.goto(`./#/${name}`);
      // Lazy routes may still be loading on a cold connection. Check the requested page.
      await expect(page.locator(`#main [data-route="${name}"]`)).toBeVisible();
      await page.waitForTimeout(700);
      const r = await new AxeBuilder({ page: page as never }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      for (const v of r.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical')) {
        report.push(`${name}: ${v.id} (${v.impact}) ×${v.nodes.length} — ${v.nodes[0]?.target.join(' ')}`);
      }
    }
    expect(report).toEqual([]);
  });
}

test('axe：新手引導與新增交易對話框', async ({ page }) => {
  await freshApp(page);
  let r = await new AxeBuilder({ page: page as never }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
  await page.getByTestId('onboarding-demo').click();
  await page.getByRole('button', { name: '新增交易' }).first().click();
  await expect(dialog(page, '新增交易')).toBeVisible();
  await page.waitForTimeout(400);
  r = await new AxeBuilder({ page: page as never }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
});

test('鍵盤：N 開啟新增交易、焦點在名稱、Esc 關閉並還原焦點、/ 聚焦搜尋', async ({ page }) => {
  await demoApp(page);
  await page.locator('body').click({ position: { x: 600, y: 10 } });
  await page.keyboard.press('n');
  const d = dialog(page, '新增交易');
  await expect(d).toBeVisible();
  await expect(d.getByLabel('名稱')).toBeFocused();
  // Focus is trapped in the dialog.
  for (let i = 0; i < 25; i += 1) await page.keyboard.press('Tab');
  expect(await d.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(d).toBeHidden();
  // Opened from a button, Escape returns focus to that button.
  const addButton = page.getByRole('button', { name: '新增交易' }).first();
  await addButton.focus();
  await page.keyboard.press('Enter');
  await expect(d.getByLabel('名稱')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(d).toBeHidden();
  await expect(addButton).toBeFocused();
  await page.keyboard.press('/');
  await expect(page.locator('#global-search')).toBeFocused();
});

test('減少動態效果：系統偏好 reduce 時動畫時間為 0', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await demoApp(page);
  const dur = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--dur-medium').trim());
  expect(['0ms', '0s', '0.01ms']).toContain(dur);
  await context.close();
});

test('axe：快速記帳與展開欄位，淺色與深色', async ({ page }) => {
  await freshApp(page);
  await page.getByTestId('onboarding-start').click();
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') {
      await page.goto('./#/settings');
      await page.getByRole('radio', { name: '深色' }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      await page.goto('./#/overview');
    }
    await page.locator('#expense-line').fill('咖啡 65');
    for (const modal of [false, true]) {
      if (modal) await page.locator('#quick-expense').getByRole('button', {name: '更多選項'}).click();
      await page.waitForTimeout(400);
      const r = await new AxeBuilder({ page: page as never }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect(r.violations.filter(v => ['serious','critical'].includes(v.impact ?? '')).map(v => [v.id, v.nodes[0]?.target])).toEqual([]);
      if (modal) await page.keyboard.press('Escape');
    }
  }
});
