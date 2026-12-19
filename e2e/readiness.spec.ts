import { expect, test } from '@playwright/test';
import { freshApp, moneyOf } from './helpers';

test('@mobile 圖表尚未下載也能記下第一筆，圖表就緒後顯示同筆金額', async ({ page }) => {
  await freshApp(page);
  let resume!: () => void;
  const waitForCharts = new Promise<void>(resolve => { resume = resolve; });
  let paused = false;
  // Hold any new script after the welcome screen, independent of hashed chunk names.
  await page.route('**/*', async route => {
    if (route.request().resourceType() === 'script') {
      paused = true;
      await waitForCharts;
    }
    await route.continue();
  });
  try {
    await page.getByTestId('onboarding-start').click();
    const line = page.getByLabel('今天花了什麼？');
    await expect(line).toBeVisible();
    await line.fill('咖啡 65');
    await page.getByRole('button', { name: '記下支出' }).click();
    await expect(page.locator('#expense-receipt')).toContainText('$65');
    expect(await moneyOf(page, 'kpi-net')).toBe(-65);
    await expect.poll(() => paused).toBe(true);
    await expect(page.getByText('正在載入圖表')).toBeVisible();
  } finally {
    resume();
  }
  await expect(page.locator('#breakdown .recharts-sector').first()).toBeVisible();
  await expect(page.locator('#breakdown')).toContainText('$65');
  await page.reload();
  await expect(page.getByTestId('kpi-expense')).toContainText('$65');
});
