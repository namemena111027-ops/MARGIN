import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { demoApp, dialog, moneyOf } from './helpers';

test('選擇月份、取消、交易筆數與完整帳本一致', async ({page}) => {
  await demoApp(page);
  const month = page.getByTestId('current-month');
  await month.click();
  const panel = dialog(page,'選擇月份');
  await panel.getByRole('button',{name:'前一年'}).click();
  await expect(panel).toContainText('2025 年');
  await page.keyboard.press('Escape');
  await expect(month.locator('..')).toBeFocused();
  await expect(month).toHaveText('2026 年 12 月');
  await expect(page.locator('[role=dialog]')).toHaveCount(0);
  await month.click();
  const nov = panel.getByRole('button',{name:/^11 月/});
  await expect(nov).toContainText('筆');
  const count = (await nov.innerText()).match(/(\d+) 筆/)![1]!;
  await nov.click();
  await expect(month).toHaveText('2026 年 11 月');
  await page.goto('./#/transactions');
  await expect(page.getByTestId('tx-count')).toHaveText(count);
});

test('即時搜尋、選擇結果、清除、跨月與指定月份', async ({page}) => {
  await demoApp(page);
  const input = page.locator('#global-search');
  await input.fill('房租');
  const results = page.getByRole('region',{name:'交易搜尋建議'});
  await expect(results).toContainText('1 筆符合');
  await input.press('ArrowDown');
  await expect(results.getByRole('button',{name:/房租/})).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('編輯');
  await page.keyboard.press('Escape');
  await expect(input).toBeFocused();
  await input.fill('沒這筆資料');
  await expect(results).toContainText('找不到');
  await input.press('Escape');
  await expect(results).toBeHidden();
  await input.fill('房租');
  await results.getByRole('button',{name:/搜尋所有月份/}).click();
  await expect(page.getByTestId('tx-count')).toHaveText('3');
  await page.getByTestId('current-month').click();
  await dialog(page,'選擇月份').getByRole('button',{name:/^11 月/}).click();
  await expect(page.getByTestId('tx-count')).toHaveText('1');
  await expect(page.locator('#transactions-search')).toHaveValue('房租');
  await expect(page.getByTestId('tx-summary')).toContainText('2026 年 11 月');
});

test('收支核對表單、退款與資料來源', async ({page}) => {
  await demoApp(page);
  for (const key of ['income','net','savings-rate','expense']) {
    const button = page.getByTestId('kpi-'+key);
    await button.click();
    const d = page.getByRole('dialog');
    await expect(d).toContainText('2026/11/01');
    await expect(d).toContainText(await button.locator('[data-value]').innerText());
    if (key === 'expense') {
      await expect(d).toContainText('退款金額');
      const amount = await moneyOf(page,'kpi-expense');
      await d.getByRole('button',{name:'查看計算明細'}).click();
      await expect(page.getByTestId('tx-summary')).toContainText('$'+amount.toLocaleString('en-US'));
      await expect(page).toHaveURL(/type=expense%2Crefund/);
    } else {
      await page.keyboard.press('Escape');
      await expect(button).toBeFocused();
    }
  }
});

test('@mobile 手機摘要與導覽命中、減少動態、選月無障礙', async ({page}) => {
  await page.emulateMedia({ reducedMotion:'reduce' });
  await demoApp(page);
  const kpis = page.locator('[data-testid^=kpi-]');
  await expect(kpis).toHaveCount(4);
  expect(await kpis.evaluateAll(nodes=>nodes.every(n=>{
    const r=n.getBoundingClientRect();
    const arrow=n.querySelector('svg:last-child')?.getBoundingClientRect();
    return !arrow || (arrow.left>=r.left && arrow.right<=r.right+1);
  }))).toBe(true);
  await page.getByTestId('current-month').tap();
  const panel = dialog(page,'選擇月份');
  await expect(panel).toBeVisible();
  const audit = await new AxeBuilder({page:page as never}).withTags(['wcag2a','wcag2aa']).analyze();
  expect(audit.violations.filter(v=>v.impact==='serious'||v.impact==='critical').map(v=>v.id)).toEqual([]);
  await panel.getByRole('button',{name:/^10 月/}).tap();
  await expect(page.getByTestId('current-month')).toContainText('10 月');
  await page.getByRole('navigation',{name:/手機/}).getByText('預算管理').tap();
  await expect(page).toHaveURL(/budgets/);
});
