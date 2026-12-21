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

test('@mobile 左滑只露出刪除，右滑收回，取消確認後仍能編輯', async ({ page }) => {
  await demoApp(page);
  await page.getByRole('navigation', { name: /手機/ }).getByRole('link', { name: '交易' }).click();
  await expect(page.getByTestId("tx-count")).toBeVisible();
  const row = page.getByTestId('transaction-row').first();
  await row.scrollIntoViewIfNeeded();
  const label = await row.innerText();
  const button = row.locator('..').getByRole('button', {name:/刪除/});
  const client = await page.context().newCDPSession(page);
  async function swipe(start: number, dx: number) {
    const box = (await row.boundingBox())!;
    const y = Math.round(box.y + box.height / 2);
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:start,y}]});
    for (let i=1;i<=6;i++) {
      await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start + dx*i/6,y}]});
    }
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  await swipe(250,-120);
  await expect(button).toBeEnabled();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await swipe(90,120);
  await expect(button).toHaveCount(0);
  await swipe(250,-120);
  await button.tap();
  const confirm = dialog(page,/刪除這筆交易/);
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button',{name:'取消'}).tap();
  await expect(confirm).toBeHidden();
  expect(await row.innerText()).toEqual(label);
  await row.tap();
  await expect(dialog(page,/編輯/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("[role=dialog]")).toHaveCount(0);
  await swipe(250,-120);
  // Also wait beyond the fling so the browser can synthesize compatibility events.
  await page.waitForTimeout(1100);
  await button.tap();
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button",{name:"刪除",exact:true}).tap();
  await expect(confirm).toBeHidden();
  await expect(row).not.toHaveText(label,{useInnerText:true});
});
