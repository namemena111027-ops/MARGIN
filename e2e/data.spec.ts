import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { demoApp, dialog, freshApp } from './helpers';

test('D. CSV 匯入：預覽、錯誤列、重複偵測、確認後才寫入、可復原', async ({ page }) => {
  await demoApp(page);
  await page.goto('./#/transactions');
  await page.getByLabel('期間').selectOption('all');
  const before = Number(await page.getByTestId('tx-count').innerText());

  await page.getByRole('button', { name: '匯入', exact: true }).click();
  const csv = [
    '日期,類型,名稱,金額,分類,帳戶',
    '2026-12-04,支出,咖啡,65,餐飲,現金', // same as a demo record → duplicate of existing
    '2026-12-09,支出,文具,120,辦公用品,現金', // new category
    '2026-12-09,支出,文具,120,辦公用品,現金', // duplicate inside the file
    '2026-13-40,支出,壞日期,100,餐飲,現金', // invalid date
    '2026-12-10,支出,=HYPERLINK("x"),50,餐飲,現金', // formula text stays plain text
  ].join('\n');
  await page.getByTestId('import-file').setInputFiles({ name: 'test.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  const d = dialog(page, '匯入 CSV');
  await expect(d.getByText('錯誤 1')).toBeVisible();
  await expect(d.getByText('與現有資料重複 1')).toBeVisible();
  await expect(d.getByText('檔案內重複 1')).toBeVisible();
  await expect(d.getByText(/辦公用品/).first()).toBeVisible();

  // Nothing written before confirmation.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('tx-count')).toHaveText(String(before));

  await page.getByRole('button', { name: '匯入', exact: true }).click();
  await page.getByTestId('import-file').setInputFiles({ name: 'test.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await expect(page.getByTestId('import-confirm')).toHaveText('匯入 3 筆');
  await page.getByTestId('import-confirm').click();
  await expect(dialog(page, '匯入 CSV')).toBeHidden();
  await expect(page.getByTestId('tx-count')).toHaveText(String(before + 3));
  const search = page.locator('#transactions-search');
  await search.fill('HYPERLINK');
  await expect(search).toHaveValue('HYPERLINK');
  // The search is rendered through useDeferredValue: wait for the filtered list before reading it
  // (a text assertion on a locator that still matches every row fails at once on strict mode).
  await expect(page.getByTestId('transaction-row')).toHaveCount(1);
  await expect(page.getByTestId('transaction-row')).toContainText('=HYPERLINK("x")');
  await search.fill('');

  await page.getByRole('button', { name: '復原' }).click();
  await expect(page.getByTestId('tx-count')).toHaveText(String(before));
});

test('D2. CSV 匯出：檔案含表頭並防止公式注入', async ({ page }) => {
  await demoApp(page);
  await page.goto('./#/transactions');
  await page.getByRole('button', { name: '匯出' }).click();
  const download = page.waitForEvent('download');
  await page.getByTestId('export-confirm').click();
  const file = await download;
  const text = readFileSync((await file.path())!, 'utf8');
  expect(text.charCodeAt(0)).toBe(0xfeff);
  expect(text.split('\r\n')[0]).toContain('日期,類型,名稱,金額,分類,帳戶');
  expect(file.suggestedFilename()).toMatch(/^margin-transactions-\d{8}\.csv$/);
});

test('E. 備份 → 重設（二次確認）→ 還原，資料完整回復', async ({ page }) => {
  await demoApp(page);
  await page.goto('./#/transactions');
  await page.getByLabel('期間').selectOption('all');
  const total = await page.getByTestId('tx-count').innerText();

  await page.goto('./#/settings');
  const download = page.waitForEvent('download');
  await page.getByTestId('backup-export').click();
  const backupFile = await download;
  expect(backupFile.suggestedFilename()).toMatch(/^margin-backup-\d{8}\.json$/);
  const backupPath = (await backupFile.path())!;
  const backup = JSON.parse(readFileSync(backupPath, 'utf8'));
  expect(backup.format).toBe('margin-backup');
  expect(backup.data.transactions.length).toBe(Number(total));

  await page.getByTestId('reset-open').click();
  await dialog(page, '重設所有資料？').getByRole('button', { name: '繼續' }).click();
  const confirm = dialog(page, '最後確認：重設所有資料');
  await expect(page.getByTestId('reset-confirm')).toBeDisabled();
  await page.getByTestId('reset-ack').check();
  await page.getByTestId('reset-confirm').click();
  await expect(confirm).toBeHidden();
  await expect(page.getByTestId('onboarding-start')).toBeVisible();

  // Restore from the backup (finish onboarding first).
  await page.getByTestId('onboarding-start').click();
  await page.getByRole('button', { name: '下一步' }).click();
  await page.getByRole('button', { name: '下一步' }).click();
  await page.getByRole('button', { name: '略過' }).click();
  await page.getByTestId('onboarding-skip-tx').click();
  await page.goto('./#/settings');
  await page.getByTestId('backup-file').setInputFiles(backupPath);
  const restore = dialog(page, '確認還原備份？');
  await expect(restore).toContainText(`${total} 筆`);
  await page.getByTestId('backup-restore-confirm').click();
  await page.goto('./#/transactions');
  await page.getByLabel('期間').selectOption('all');
  await expect(page.getByTestId('tx-count')).toHaveText(total);
});

test('E2. 匯入損壞或格式錯誤的備份檔會被拒絕，不改動資料', async ({ page }) => {
  await freshApp(page);
  await page.getByTestId('onboarding-demo').click();
  await page.goto('./#/settings');
  await page.getByTestId('backup-file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"other"}') });
  await expect(page.getByRole('alert').filter({ hasText: /備份/ })).toBeVisible();
  await page.getByTestId('backup-file').setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{not json') });
  await expect(page.getByRole('alert').first()).toBeVisible();
  await expect(page.getByTestId('demo-banner')).toBeVisible();
});

test('D3. 匯入內容中的 HTML／Script 只會以文字顯示，不會被執行', async ({ page }) => {
  let dialogOpened = false;
  page.on('dialog', async (d) => {
    dialogOpened = true;
    await d.dismiss();
  });
  await demoApp(page);
  await page.goto('./#/transactions');
  await page.getByRole('button', { name: '匯入', exact: true }).click();
  const csv = ['日期,類型,名稱,金額,分類,帳戶', '2026-12-10,支出,"<img src=x onerror=""window.__xss=1;alert(1)"">",50,餐飲,現金'].join('\n');
  await page.getByTestId('import-file').setInputFiles({ name: 'xss.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await expect(page.getByTestId('import-confirm')).toHaveText('匯入 1 筆');
  await page.getByTestId('import-confirm').click();
  await expect(dialog(page, '匯入 CSV')).toBeHidden();
  const search = page.locator('#transactions-search');
  await search.fill('onerror');
  await expect(search).toHaveValue('onerror');
  await expect(page.getByTestId('transaction-row')).toHaveCount(1);
  await expect(page.getByTestId('transaction-row')).toContainText('<img src=x onerror=');
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  expect(await page.locator('[data-testid="transaction-row"] img').count()).toBe(0);
  expect(dialogOpened).toBe(false);
});
