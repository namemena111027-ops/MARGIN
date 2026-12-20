import { expect, test } from '@playwright/test';
import { demoApp } from './helpers';

test('實色工具列、曲線端點、分類鍵盤預覽與明細', async ({page}) => {
  await demoApp(page);
  await expect(page.locator('header').first()).toHaveCSS('backdrop-filter','none');
  const ring = page.locator('#breakdown figure');
  const arcs = ring.locator('[data-slice]');
  const list = page.getByRole('list',{name:'支出分類排行'}).getByRole('button');
  await expect(arcs.first()).toBeVisible();
  const n = await arcs.count();
  expect(n).toBeGreaterThan(2);
  await expect(list).toHaveCount(n);
  const center = ring.getByRole('button');
  await center.focus();
  await center.press('ArrowRight');
  await expect(center).toContainText('居住');
  await center.press('Escape');
  await expect(center).toContainText('本月支出');
  for (let i=0; i<n; i++) {
    expect(await arcs.nth(i).getAttribute('d')).not.toMatch(/[LHV]/);
    await list.nth(i).focus();
    await expect(arcs.nth(i).locator('..')).toHaveAttribute('data-active','true');
    await expect(center).toContainText(await list.nth(i).locator('[title]').innerText());
    const icon = await list.nth(i).locator('svg').getAttribute('class');
    expect(icon).toContain(await arcs.nth(i).locator('..').locator('svg').getAttribute('class'));
  }
  await list.first().press('Enter');
  await expect(page).toHaveURL(/transactions.*category=/);
  await expect(page.getByTestId('transaction-row').first()).toBeVisible();
});

test('@mobile 無玻璃底列、點按中心切換，降低動態下仍能逐項閱讀', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await demoApp(page);
  const nav = page.getByRole('navigation',{name:/手機/});
  await expect(nav).toHaveCSS('backdrop-filter','none');
  await expect(nav).toHaveCSS('background-color','rgb(255, 255, 255)');
  const ring = page.locator('#breakdown figure');
  const center = ring.getByRole('button');
  await expect(center).toBeVisible();
  await expect(ring.locator('mask')).toHaveCount(0);
  // Scrolling an arc underneath the last tap can synthesize mouseover in WebKit.
  await ring.scrollIntoViewIfNeeded();
  await ring.locator('[data-slice]').first().dispatchEvent('mouseover');
  await expect(center).toContainText('本月支出');
  const initial = await center.innerText();
  const count = await ring.locator('[data-slice]').count();
  await center.tap();
  await expect(center).toContainText('居住');
  for (let i=0; i<count; i++) await center.tap();
  await expect(center).toHaveText(initial, { useInnerText: true });
});
