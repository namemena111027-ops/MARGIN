// Verify a built site in disposable browser profiles, with no user ledger.
import { chromium, webkit, firefox, expect } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const target = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:4173/MARGIN/';
const output = process.argv[2] ?? 'test-results/entry';
const build = readFileSync('dist/index.html', 'utf8').match(/assets\/index-[\w-]+\.js/)[0];
const widths = [[1440,900],[390,844],[375,667],[768,1024],[1024,768],[1366,768],[1280,800]];
mkdirSync(output, { recursive: true });
for (const engine of [chromium, webkit, firefox]) {
  if (process.env.ENGINE && process.env.ENGINE !== engine.name()) continue;
  const browser = await engine.launch();
  try {
    for (const [width, height] of engine === chromium ? widths : widths.slice(0, 2)) {
      const ctx = await browser.newContext({
        locale: 'zh-TW', timezoneId: 'Asia/Taipei', viewport: {width, height},
        hasTouch: width < 800, isMobile: width < 800 && engine !== firefox,
      });
      const page = await ctx.newPage();
      const issues = [];
      page.on('pageerror', e => issues.push(e.message));
      page.on('console', msg => { if (msg.type() === 'error') issues.push(msg.text()); });
      page.on('response', response => { if (response.status() >= 400) issues.push(response.status()); });
      const capture = async name => {
        await page.waitForTimeout(450);
        const overflow = await page.evaluate(() => Array.from(document.querySelectorAll('main, form, [role=dialog], #expense-receipt'))
          .filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.tagName));
        assert.deepEqual(overflow, [], name);
        await page.screenshot({path: `${output}/${engine.name()}-${width}-${name}.png`});
      };
      await page.clock.setFixedTime(new Date('2026-12-19T10:00:00+08:00'));
      await page.goto(target);
      await expect(page.locator('script[type=module]').first()).toHaveAttribute('src', './' + build);
      await page.getByRole('button', {name: '開始使用'}).click();
      const line = page.getByLabel('今天花了什麼？');
      await expect(line).toBeVisible();
      await capture('empty');
      await line.fill('咖啡 65');
      await expect(page.locator('#quick-expense')).toContainText('餐飲 · 咖啡');
      await line.blur();
      await capture('preview');
      await page.getByRole('button', {name: '記下支出'}).click();
      await expect(page.locator('#expense-receipt')).toContainText('餐飲本月淨支出 $65');
      await expect(page.getByTestId('kpi-net')).toContainText('-$65');
      await capture('saved');
      await page.reload();
      await expect(page.getByTestId('kpi-expense')).toContainText('$65');
      await page.getByRole('button', {name:'新增交易',exact:true}).first().click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByLabel('日期')).toBeHidden();
      await capture('compact');
      await dialog.getByRole('button', {name:/更多選項/}).click();
      await expect(dialog.getByLabel('日期')).toBeVisible();
      await capture('expanded');
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      assert.deepEqual(issues, []);
      console.log('PASS', build, engine.name(), browser.version(), width, height);
      await ctx.close();
    }
  } finally { await browser.close(); }
}
