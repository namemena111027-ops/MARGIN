// Fresh, disposable contexts. No profile, real ledger or account needed.
// node scripts/verify-pages.mjs https://namemena111027-ops.github.io/MARGIN/ artifacts
import { chromium, firefox, webkit, expect } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const url = process.argv[2] ?? 'http://127.0.0.1:4173/MARGIN/';
const dir = process.argv[3] ?? 'test-results/pages';
const testBuild = process.env.EXPECT_ENTRY || readFileSync('dist/index.html', 'utf8').match(/assets\/index-[\w-]+\.js/)[0];
const report = [];
mkdirSync(dir, { recursive: true });
for (const engine of [chromium, firefox, webkit]) {
  if (process.env.ENGINE && process.env.ENGINE !== engine.name()) continue;
  const browser = await engine.launch();
  try {
    for (const width of [1440, 390]) {
      const narrow = width === 390;
      const height = narrow ? 844 : 900;
      const ctx = await browser.newContext({
        locale: 'zh-TW', timezoneId: 'Asia/Taipei', viewport: {width,height}, hasTouch: narrow,
        isMobile: narrow && engine.name() !== 'firefox',
      });
      const page = await ctx.newPage();
      const errors = [];
      const assets = new Set();
      const record = {browser: engine.name(), version: browser.version(), width, height, errors, checks: []};
      report.push(record);
      const check = (name) => record.checks.push(name);
      page.setDefaultTimeout(14000);
      page.on('pageerror', e => errors.push(e.name));
      page.on('console', m => {
        if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type()+': '+m.text().slice(0,180));
      });
      page.on('response', r => {
        const asset = new URL(r.url());
        if (!asset.protocol.startsWith('http')) return;
        if (asset.origin !== new URL(url).origin || r.status() >= 400) errors.push([asset.pathname,r.status()]);
        assets.add(asset.pathname);
      });
      const go = async (name) => {
        await page.goto(url+'#/'+name);
        await expect(page.getByRole('heading', {level:1})).toBeVisible();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        assert.ok(overflow <= 0, 'Page overflow '+name);
      };
      const val = (id) => page.getByTestId(id).locator('[data-value]').first();
      const amount = async (id) => Number(await val(id).getAttribute('data-value'));
      const label = (name) => page.getByRole('button', {name, exact:true}).first();
      const dialog = (name) => page.getByRole('dialog', {name});
      try {
        await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+08:00'));
        const res = await page.goto(url, {waitUntil:'domcontentloaded',timeout:30000});
        assert.equal(res.status(),200);
        record.entry = await page.locator('script[type="module"]').first().getAttribute('src');
        assert.ok(record.entry.endsWith(testBuild), 'Entry bundle differs from build '+testBuild);
        await page.getByTestId('onboarding-demo').waitFor();
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(500);
        const prefix = dir+'/'+engine.name()+'-'+width;
        await page.screenshot({ path: prefix+'-start.png' });
        await page.getByTestId('onboarding-demo').click();
        await page.getByTestId('demo-banner').waitFor();
        for (const btn of await page.getByRole('button', {name:'關閉通知'}).all()) await btn.click();
        const expense = await amount('kpi-expense');
        const net = await amount('kpi-net');
        const available = await amount('budget-remaining');
        const income = await amount('kpi-income');
        assert.equal(income-expense,net);
        await page.locator('#cashflow .recharts-surface').first().waitFor();
        await page.locator('#breakdown .recharts-sector').first().waitFor();
        await page.waitForTimeout(750);
        await page.screenshot({ path: prefix+'.png' });
        await page.screenshot({ path: prefix+'-full.png', fullPage: true });
        check('build, overview, charts');
        await label('上個月').click();
        await expect(val('kpi-expense')).not.toHaveAttribute('data-value',String(expense));
        await label('下個月').click();
        await expect(val('kpi-expense')).toHaveAttribute('data-value',String(expense));
        check('month');
        await label('新增交易').click();
        const d = dialog('新增交易');
        await d.getByLabel('名稱').fill('回歸樣本午餐');
        await d.getByLabel('金額').fill('500');
        await d.getByLabel('分類').selectOption({label:'餐飲'});
        await d.getByRole('button',{name:'新增',exact:true}).click();
        await expect(d).toBeHidden();
        assert.equal(await amount('kpi-expense'),expense+500);
        assert.equal(await amount('budget-remaining'),available-500);
        await page.locator('#cashflow').getByText('以表格檢視').click();
        await expect(page.locator('#cashflow tbody tr').last()).toContainText('$'+(expense+500).toLocaleString('en-US'));
        await page.reload();
        assert.equal(await amount('kpi-expense'),expense+500);
        check('create, budget, chart, persistence');
        const nav = page.locator(narrow?'nav[aria-label="主要導覽（手機）"]':'aside nav');
        await nav.getByRole('link',{name:'交易紀錄'}).click();
        const find = page.locator('#transactions-search');
        await find.fill('回歸樣本午餐');
        const row = page.getByTestId('transaction-row').filter({hasText:'回歸樣本午餐'});
        await expect(row).toHaveCount(1);
        await row.getByText('回歸樣本午餐',{exact:true}).first().click();
        const edit = dialog('編輯交易');
        await edit.getByLabel('金額').fill('730');
        await edit.getByLabel('分類').selectOption({label:'交通'});
        await edit.getByRole('button',{name:'儲存變更'}).click();
        await expect(edit).toBeHidden();
        await expect(row).toContainText('$730');
        await expect(row).toContainText('交通');
        await nav.getByRole('link',{name:'總覽'}).click();
        assert.equal(await amount('kpi-net'),net-730);
        check('navigation, search, edit, recategorize, net');
        await nav.getByRole('link',{name:'交易紀錄'}).click();
        await find.fill('回歸樣本午餐');
        await row.getByText('回歸樣本午餐',{exact:true}).first().click();
        await edit.getByRole('button',{name:'刪除',exact:true}).click();
        const confirm = dialog('刪除這筆交易？');
        await confirm.getByRole('button',{name:'刪除',exact:true}).click();
        await expect(row).toHaveCount(0);
        await go('overview');
        assert.equal(await amount('kpi-expense'),expense);
        assert.equal(await amount('budget-remaining'),available);
        check('delete, restore totals');
        for (const [name,selector] of [['budgets','#overall-budget'],['insights','#month-compare'],['goals','[data-testid="goal-card"]'],['settings','#data']]) {
          await go(name);
          await expect(page.locator(selector).first()).toBeVisible();
          check(name);
        }
        await page.getByRole('radio',{name:'深色'}).click();
        await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
        await page.reload();
        await expect(page.locator('#general')).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
        check('theme and hash reload');
        assert.equal(errors.length,0, JSON.stringify(errors));
        record.status = 'PASS';
      } catch (e) {
        record.status = 'FAIL';
        record.reason = e.message.slice(0,800);
        process.exitCode = 1;
      } finally {
        record.assets = assets.size;
        await ctx.close();
        console.log(JSON.stringify(record));
        writeFileSync(dir+'/verify.json',JSON.stringify(report,null,2));
      }
    }
  } finally {await browser.close();}
}
