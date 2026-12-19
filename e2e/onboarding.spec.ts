import { expect, test } from '@playwright/test';
import { collectConsoleErrors, freshApp, moneyOf } from './helpers';

test('A. 首次使用：先記支出再選擇性設定帳戶與預算，重新整理後仍存在', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await freshApp(page);
  await page.getByTestId('onboarding-start').click();
  await expect(page.getByLabel('今天花了什麼？')).toBeVisible();
  await expect(page.getByTestId('demo-banner')).toHaveCount(0);
  await page.getByLabel('今天花了什麼？').fill('午餐 1,250');
  await expect(page.getByLabel('支出分類', { exact: true })).toHaveValue('cat_food');
  await expect(page.getByRole('form', { name: '快速記帳' })).toContainText('-$1,250');
  await page.getByRole('button', { name: '記下支出' }).click();
  await expect(page.locator('#expense-receipt')).toContainText('餐飲本月淨支出 $1,250');
  expect(await moneyOf(page, 'kpi-net')).toBe(-1250);

  // The optional steps are available after recording, including name validation.
  await page.goto('./#/settings');
  await page.getByRole('button', { name: '編輯帳戶「現金」' }).click();
  const account = page.getByRole('dialog', { name: '編輯帳戶' });
  await account.getByLabel('帳戶名稱').fill('');
  await account.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByText('請輸入帳戶名稱')).toBeVisible();
  await account.getByLabel('帳戶名稱').fill('錢包');
  await account.getByRole('button', { name: '儲存' }).click();
  await expect(account).toBeHidden();
  await page.goto('./#/budgets');
  await page.locator('#overall-budget').getByRole('button', { name: '設定' }).click();
  const budget = page.getByRole('dialog', { name: '設定每月總預算' });
  await budget.getByLabel('預算金額').fill('20000');
  await budget.getByRole('button', { name: '儲存' }).click();
  await expect(budget).toBeHidden();
  await page.goto('./#/overview');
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

test('A2. 首次使用：直接進入空帳本', async ({ page }) => {
  await freshApp(page);
  await page.getByTestId('onboarding-start').click();
  await expect(page.getByLabel('今天花了什麼？')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('今天花了什麼？')).toBeVisible();
  await page.goto('./#/insights');
  await expect(page.getByText('目前資料不足，累積更多交易後即可查看消費趨勢。')).toBeVisible();
});

test('A3. @mobile 確認前不寫入、手動分類優先、第二筆快速記帳與詳細表單共用草稿', async ({ page }) => {
  const issues = collectConsoleErrors(page);
  await freshApp(page);
  await page.getByRole('button', { name: '開始使用' }).click();
  const line = page.locator('#expense-line');
  await line.fill('咖啡 65');
  const category = page.getByLabel('支出分類', { exact: true });
  await expect(category).toHaveValue('cat_food');
  await category.selectOption('cat_shopping');
  await line.fill('冰咖啡 75');
  await expect(category).toHaveValue('cat_shopping');
  await expect(page.locator('#quick-expense')).toContainText('購物 · 冰咖啡');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('margin.data')!).transactions)).toEqual([]);
  await line.press('Enter');
  await expect(page.locator('#expense-receipt')).toContainText('購物本月淨支出 $75');
  await page.getByRole('button', { name: '快速記帳' }).click();
  await line.fill('捷運 40');
  await page.getByLabel('付款帳戶').selectOption('acc_bank');
  await page.locator('#quick-expense').getByRole('button', { name: '更多選項' }).click();
  const dlg = page.getByRole('dialog', { name: '新增交易' });
  await expect(dlg.getByLabel('名稱')).toHaveValue('捷運');
  await expect(dlg.getByLabel('金額')).toHaveValue('40');
  await expect(dlg.getByLabel('付款帳戶')).toHaveValue('acc_bank');
  await expect(dlg.getByLabel('分類')).toHaveValue('cat_transport');
  await dlg.getByLabel('備註').fill('回家');
  await dlg.getByRole('button', { name: '新增', exact: true }).click();
  await expect(dlg).toBeHidden();
  await expect(line).toHaveCount(0);
  await expect(page.locator('#expense-receipt')).toContainText('交通本月淨支出 $40');
  expect(await moneyOf(page, 'kpi-expense')).toBe(115);
  await page.reload();
  expect(await moneyOf(page, 'kpi-net')).toBe(-115);
  expect(issues).toEqual([]);
});

test('A4. 快速記帳金額無效或寫入失敗，表單保留且不顯示成功', async ({ page }) => {
  await freshApp(page);
  await page.getByTestId('onboarding-start').click();
  const form = page.locator('#quick-expense');
  const line = page.locator('#expense-line');
  await line.fill('晚餐 0');
  await line.press('Enter');
  await expect(form.getByRole('alert')).toContainText('金額必須大於零');
  await line.fill('晚餐 90');
  await page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
  });
  await line.press('Enter');
  await expect(form.getByRole('alert')).toContainText('儲存空間已滿');
  await expect(line).toHaveValue('晚餐 90');
  await expect(page.locator('#expense-receipt')).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel('今天花了什麼？')).toBeVisible();
});

test('A5. 快速記帳，降低動態效果及連按送出，不重複新增', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await freshApp(page);
  await page.getByTestId('onboarding-start').click();
  await page.locator('#expense-line').fill('早餐 60');
  await page.locator('#quick-expense').evaluate((form: HTMLFormElement) => {
    form.requestSubmit();
    form.requestSubmit();
  });
  await expect(page.locator('#expense-receipt')).toBeVisible();
  expect(await page.locator('#expense-receipt > span').first().evaluate(el => el.getAnimations().length)).toBe(0);
  expect(await moneyOf(page, 'kpi-expense')).toBe(60);
  await page.getByRole('button', { name: '新增交易' }).first().click();
  const d = page.getByRole('dialog');
  const toggle = d.getByRole('button', { name: /更多選項/ });
  await expect(d.getByLabel('日期')).toBeHidden();
  await toggle.click();
  await d.getByLabel('備註').fill('保留');
  await toggle.click();
  await expect(d.getByLabel('日期')).toBeHidden();
  await toggle.click();
  await expect(d.getByLabel('備註')).toHaveValue('保留');
  await page.keyboard.press('Escape');
  await expect(d).toBeHidden();
});

test('A6. 分類圖示從預覽移入回單，打包後的時長仍為 320ms', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await freshApp(page);
  await page.getByTestId('onboarding-start').click();
  await page.locator('#expense-line').fill('咖啡 65');
  // Observe on insertion so a slow CI worker cannot miss the transition.
  const timing = await page.locator('#quick-expense').evaluate((form: HTMLFormElement) =>
    new Promise<number>((resolve) => {
      const observer = new MutationObserver(() => {
        const icon = document.querySelector('#expense-receipt > span');
        if (!icon) return;
        observer.disconnect();
        resolve(Number(icon.getAnimations()[0]?.effect?.getTiming().duration));
      });
      observer.observe(document.body, { childList: true, subtree: true });
      form.requestSubmit();
    }),
  );
  expect(timing).toBe(320);
  await expect(page.locator('#expense-receipt')).toContainText('餐飲本月淨支出 $65');
});

test('A7. @mobile 記帳後立刻開啟表單，通知不能蓋住更多選項', async ({ page }) => {
  await freshApp(page);
  await page.getByTestId('onboarding-start').click();
  await page.locator('#expense-line').fill('咖啡 65');
  await page.getByRole('button', { name: '記下支出' }).tap();
  await expect(page.locator('#expense-receipt')).toBeVisible();
  await page.getByRole('button', { name: '新增交易', exact: true }).first().tap();
  const toggle = page.getByRole('dialog').getByRole('button', { name: /更多選項/ });
  await expect(toggle).toBeVisible();
  await page.waitForTimeout(400);
  expect(await toggle.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  })).toBe(true);
  await toggle.tap();
  await expect(page.getByRole('dialog').getByLabel('日期')).toBeVisible();
});
