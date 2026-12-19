import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultCategories, emptyAppData, SCHEMA_VERSION } from '../data/defaults';
import { DEMO_ACCOUNT_IDS, generateDemoData } from '../data/demo';
import { monthOf } from '../domain/dates';
import { accountBalances, computeTotals, totalsForMonth } from '../domain/stats';
import type { AppData } from '../domain/types';
import { tx } from '../test/factories';
import { createBackup, parseBackup } from './backup';
import {
  buildImportPreview,
  commitImport,
  defaultImportSelection,
  escapeCsvCell,
  parseCsv,
  transactionsToCsv,
} from './csv';
import { migrate } from './migrations';
import { validateAppData } from './schema';
import { DATA_KEY, listPreservedCorruptData, loadData, saveData } from './storage';

function sampleData(): AppData {
  const data = emptyAppData();
  data.transactions = [
    tx({ id: 'e1', type: 'expense', amount: 1_000, categoryId: 'cat_food', accountId: 'acc_cash', title: '晚餐' }),
    tx({ id: 'r1', type: 'refund', amount: 200, categoryId: 'cat_food', accountId: 'acc_cash', refundOf: 'e1', title: '退款' }),
    tx({ id: 'i1', type: 'income', amount: 30_000, categoryId: 'cat_salary', accountId: 'acc_bank', title: '薪資' }),
    tx({ id: 'x1', type: 'transfer', amount: 500, categoryId: null, accountId: 'acc_bank', toAccountId: 'acc_cash', title: '提款' }),
  ];
  data.budgets = [{ id: 'b1', month: '2026-12', categoryId: 'cat_food', amount: 8_000, isDemo: false }];
  return data;
}

describe('storage', () => {
  afterEach(() => vi.restoreAllMocks());

  it('round-trips data through localStorage', () => {
    const data = sampleData();
    expect(saveData(data)).toEqual({ ok: true });
    const loaded = loadData();
    expect(loaded.status).toBe('ok');
    if (loaded.status === 'ok') expect(loaded.data).toEqual(data);
  });

  it('reports empty storage', () => {
    expect(loadData()).toEqual({ status: 'empty' });
  });

  it('reports a quota error instead of pretending to save', () => {
    const quota = new DOMException('full', 'QuotaExceededError');
    const original = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (key === DATA_KEY) throw quota;
      return original.call(this, key, value);
    });
    const r = saveData(sampleData());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('quota');
  });

  it('preserves unreadable data under a separate key instead of discarding it', () => {
    localStorage.setItem(DATA_KEY, '{not json');
    const r = loadData();
    expect(r.status).toBe('corrupt');
    const preserved = listPreservedCorruptData();
    expect(preserved).toHaveLength(1);
    expect(preserved[0]?.raw).toBe('{not json');
  });
});

describe('migrations', () => {
  it('passes current documents through', () => {
    const r = migrate({ schemaVersion: SCHEMA_VERSION });
    expect(r.ok && r.migrated).toBe(false);
  });
  it('refuses data from a newer app version', () => {
    const r = migrate({ schemaVersion: SCHEMA_VERSION + 1 });
    expect(r.ok).toBe(false);
  });
  it('refuses documents without a version', () => {
    expect(migrate({}).ok).toBe(false);
    expect(migrate(null).ok).toBe(false);
  });
  it('runs each step in order without mutating the input (test-only registry)', () => {
    const input = { schemaVersion: 1, items: ['a'] };
    const registry = {
      1: (d: Record<string, unknown>) => ({ ...d, items: [...(d.items as string[]), 'b'] }),
      2: (d: Record<string, unknown>) => ({ ...d, renamed: true }),
    };
    const r = migrate(input, registry, 3);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.doc).toEqual({ schemaVersion: 3, items: ['a', 'b'], renamed: true });
    expect(r.fromVersion).toBe(1);
    expect(input).toEqual({ schemaVersion: 1, items: ['a'] });
  });
  it('fails safely when a step is missing', () => {
    expect(migrate({ schemaVersion: 1 }, {}, 2).ok).toBe(false);
  });
});

describe('schema validation', () => {
  it('rejects malformed amounts, dates and types', () => {
    const bad = sampleData() as unknown as { transactions: Record<string, unknown>[] };
    bad.transactions[0]!.amount = 12.5;
    expect(validateAppData(bad).ok).toBe(false);
    const bad2 = sampleData() as unknown as { transactions: Record<string, unknown>[] };
    bad2.transactions[0]!.date = '2026-02-30';
    expect(validateAppData(bad2).ok).toBe(false);
    const bad3 = sampleData() as unknown as { transactions: Record<string, unknown>[] };
    bad3.transactions[0]!.type = 'gift';
    expect(validateAppData(bad3).ok).toBe(false);
  });

  it('repairs dangling category references with a warning', () => {
    const data = sampleData();
    data.transactions[0]!.categoryId = 'cat_missing';
    const r = validateAppData(data);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.transactions[0]?.categoryId).toBe('cat_other');
    expect(r.warnings.join()).toContain('其他');
  });

  it('keeps script-like text as inert text (never executed, only rendered as text by React)', () => {
    const data = sampleData();
    data.transactions[0]!.title = '<img src=x onerror=alert(1)>';
    const r = validateAppData(data);
    expect(r.ok && r.data.transactions[0]?.title).toBe('<img src=x onerror=alert(1)>');
  });
});

describe('backup', () => {
  it('round-trips the whole dataset', () => {
    const data = sampleData();
    const r = parseBackup(createBackup(data, '0.1.0'));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data).toEqual(data);
    expect(r.summary.transactions).toBe(4);
  });
  it.each([
    ['not json', 'JSON'],
    ['{"hello":1}', 'MARGIN 備份檔'],
    ['{"format":"margin-backup","schemaVersion":99,"data":{}}', '較新版本'],
  ])('rejects %s', (text, message) => {
    const r = parseBackup(text);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(message);
  });
});

describe('CSV parsing', () => {
  it('handles BOM, quotes, escaped quotes, embedded newlines and CRLF', () => {
    const rows = parseCsv('﻿日期,名稱\r\n2026-12-01,"晚餐, 和朋友"\r\n2026-12-02,"他說""好""\n第二行"\r\n');
    expect(rows).toEqual([
      ['日期', '名稱'],
      ['2026-12-01', '晚餐, 和朋友'],
      ['2026-12-02', '他說"好"\n第二行'],
    ]);
  });

  it('guards against spreadsheet formula injection', () => {
    expect(escapeCsvCell('=HYPERLINK("http://x")')).toBe('"\'=HYPERLINK(""http://x"")"');
    expect(escapeCsvCell('+1')).toBe("'+1");
    expect(escapeCsvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(escapeCsvCell('午餐')).toBe('午餐');
  });
});

describe('CSV import', () => {
  const data = sampleData();
  const ctx = { currency: 'TWD' as const, categories: data.categories, accounts: data.accounts, transactions: data.transactions };

  it('round-trips an export back to the same transactions', () => {
    const csv = transactionsToCsv(data.transactions, { ...ctx });
    const preview = buildImportPreview(csv, { ...ctx, transactions: [] });
    expect(preview.fatalError).toBeNull();
    expect(preview.rows.every((r) => r.draft)).toBe(true);
    const commit = commitImport(preview, defaultImportSelection(preview), { ...ctx, transactions: [] });
    expect(commit.categories).toHaveLength(0);
    expect(commit.accounts).toHaveLength(0);
    const strip = (t: { type: string; amount: number; date: string; title: string; categoryId: string | null; accountId: string; toAccountId: string | null }) =>
      [t.type, t.amount, t.date, t.title, t.categoryId, t.accountId, t.toAccountId].join('|');
    expect(commit.transactions.map(strip).sort()).toEqual(data.transactions.map(strip).sort());
    expect(computeTotals(commit.transactions)).toEqual(computeTotals(data.transactions));
  });

  it('formula-guarded titles round-trip without the apostrophe', () => {
    const t = [tx({ type: 'expense', amount: 50, title: '-50 折價券', categoryId: 'cat_food', accountId: 'acc_cash' })];
    const csv = transactionsToCsv(t, ctx);
    expect(csv).toContain("'-50 折價券");
    const p = buildImportPreview(csv, { ...ctx, transactions: [] });
    expect(p.rows[0]?.draft?.title).toBe('-50 折價券');
  });

  it('marks exact matches of stored transactions and leaves them unselected by default', () => {
    const csv = transactionsToCsv(data.transactions, ctx);
    const preview = buildImportPreview(csv, ctx);
    expect(preview.rows.every((r) => r.duplicateOfExisting)).toBe(true);
    expect(defaultImportSelection(preview).size).toBe(0);
  });

  it('keeps identical rows within a file selected (three coffees are not an error)', () => {
    const csv = '日期,名稱,金額,類型,分類,帳戶\n2026-12-01,咖啡,65,支出,餐飲,現金\n2026-12-01,咖啡,65,支出,餐飲,現金\n2026-12-01,咖啡,65,支出,餐飲,現金\n';
    const preview = buildImportPreview(csv, { ...ctx, transactions: [] });
    expect(preview.rows.filter((r) => r.duplicateInFile)).toHaveLength(2);
    expect(defaultImportSelection(preview).size).toBe(3);
  });

  it('reports row-level problems with line numbers and keeps valid rows', () => {
    const csv = [
      '日期,名稱,金額,類型,分類,帳戶,轉入帳戶',
      '2026-12-01,午餐,120,支出,餐飲,現金,',
      '2026-02-30,壞日期,120,支出,餐飲,現金,',
      '2026-12-02,,120,支出,餐飲,現金,',
      '2026-12-03,壞金額,abc,支出,餐飲,現金,',
      '2026-12-04,壞類型,10,禮物,餐飲,現金,',
      '2026-12-05,轉帳缺目標,10,轉帳,,現金,',
      '2026-12-06,新分類,300,支出,寵物,現金,',
      '2026-12-07,新帳戶,300,支出,餐飲,街口,',
    ].join('\n');
    const preview = buildImportPreview(csv, { ...ctx, transactions: [] });
    const byLine = new Map(preview.rows.map((r) => [r.line, r]));
    expect(byLine.get(2)?.draft).not.toBeNull();
    expect(byLine.get(3)?.errors[0]).toContain('日期不存在');
    expect(byLine.get(4)?.errors).toContain('缺少名稱');
    expect(byLine.get(5)?.draft).toBeNull();
    expect(byLine.get(6)?.errors[0]).toContain('無法辨識類型');
    expect(byLine.get(7)?.errors[0]).toContain('轉入帳戶');
    expect(preview.newCategories).toEqual([{ name: '寵物', kind: 'expense' }]);
    expect(preview.newAccounts).toEqual(['街口']);
    const commit = commitImport(preview, defaultImportSelection(preview), { ...ctx, transactions: [] });
    expect(commit.transactions).toHaveLength(3);
    expect(commit.categories[0]?.name).toBe('寵物');
    expect(commit.accounts[0]?.name).toBe('街口');
  });

  it('infers type from the sign when no type column exists, and supports ROC dates', () => {
    const csv = '日期,說明,金額\n115/12/01,薪資,52000\n115/12/02,早餐,-80\n';
    const preview = buildImportPreview(csv, { ...ctx, transactions: [] });
    expect(preview.rows.map((r) => r.draft?.type)).toEqual(['income', 'expense']);
    expect(preview.rows[0]?.draft?.date).toBe('2026-12-01');
    expect(preview.rows[1]?.draft?.amount).toBe(80);
  });

  it('rejects files without the required columns', () => {
    const preview = buildImportPreview('foo,bar\n1,2\n', ctx);
    expect(preview.fatalError).toContain('缺少必要欄位');
  });
});

describe('demo data', () => {
  const today = '2026-12-14';
  const demo = generateDemoData(today);
  const full: AppData = { ...emptyAppData(), ...demo, categories: defaultCategories(), accounts: demo.accounts };

  it('is deterministic for the same date', () => {
    expect(generateDemoData(today)).toEqual(demo);
  });

  it('passes the same validation as user data and has unique ids', () => {
    const r = validateAppData(full);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.warnings).toEqual([]);
    expect(new Set(demo.transactions.map((t) => t.id)).size).toBe(demo.transactions.length);
  });

  it('never contains future-dated transactions and covers three months', () => {
    expect(demo.transactions.every((t) => t.date <= today)).toBe(true);
    expect(new Set(demo.transactions.map((t) => monthOf(t.date)))).toEqual(new Set(['2026-10', '2026-11', '2026-12']));
    expect(demo.transactions.every((t) => t.isDemo)).toBe(true);
  });

  it('never lets a cash, bank or savings account go negative on any day (only the credit card may)', () => {
    const sorted = [...demo.transactions].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const dates = [...new Set(sorted.map((t) => t.date))];
    for (const date of dates) {
      const balances = accountBalances(
        sorted.filter((t) => t.date <= date),
        demo.accounts,
      );
      for (const a of demo.accounts) {
        if (a.type === 'credit') continue;
        expect(balances.get(a.id), `${a.name} on ${date}`).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('includes transfers, refunds and income so every rule is exercised', () => {
    const types = new Set(demo.transactions.map((t) => t.type));
    expect(types).toEqual(new Set(['income', 'expense', 'refund', 'transfer']));
  });

  it.each([
    ['2026-12-14', 1, ['2026-11', '2026-12']],
    ['2026-12-28', 2, ['2026-12']],
  ])('credit-card bills pay exactly the previous month card spending (today %s)', (day, billCount, unpaidMonths) => {
    const d = generateDemoData(day);
    const card = DEMO_ACCOUNT_IDS.card;
    const spendIn = (m: string) =>
      d.transactions
        .filter((t) => t.accountId === card && monthOf(t.date) === m)
        .reduce((s, t) => s + (t.type === 'expense' ? t.amount : t.type === 'refund' ? -t.amount : 0), 0);
    const bills = d.transactions.filter((t) => t.title === '信用卡繳款');
    expect(bills).toHaveLength(billCount);
    for (const bill of bills) {
      expect(bill.type).toBe('transfer');
      expect(bill.toAccountId).toBe(card);
      const prev = monthOf(bill.date) === '2026-11' ? '2026-10' : '2026-11';
      expect(bill.amount).toBe(spendIn(prev));
    }
    // The card owes exactly the spending of the months not yet paid.
    const owed = accountBalances(d.transactions, d.accounts).get(card)!;
    expect(owed).toBe(-unpaidMonths.reduce((s, m) => s + spendIn(m), 0));
    // Bills are transfers, so total expense equals the sum of expense − refund records.
    const direct = d.transactions.reduce((s, t) => s + (t.type === 'expense' ? t.amount : t.type === 'refund' ? -t.amount : 0), 0);
    expect(computeTotals(d.transactions).expense).toBe(direct);
  });

  it('has an over-budget category in November (entertainment) computed from transactions', () => {
    const nov = totalsForMonth(demo.transactions, '2026-11');
    expect(nov.income).toBeGreaterThan(nov.expense);
    const fun = demo.transactions
      .filter((t) => monthOf(t.date) === '2026-11' && t.categoryId === 'cat_entertainment')
      .reduce((s, t) => s + (t.type === 'expense' ? t.amount : -t.amount), 0);
    expect(fun).toBeGreaterThan(3_000);
  });

  it('goal current amounts equal the sum of their entries', () => {
    for (const g of demo.goals) expect(g.currentAmount).toBe(g.entries.reduce((s, e) => s + e.amount, 0));
  });
});

it('retains read access to a full ledger when all writes hit quota', () => {
  const data = sampleData();
  expect(saveData(data).ok).toBe(true);
  const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
  try {
    expect(loadData()).toMatchObject({ status: 'ok', data });
    expect(saveData(data)).toMatchObject({ ok: false, reason: 'quota' });
  } finally {
    spy.mockRestore();
  }
});

it('rejects an over-refunded backup before the confirmation step', () => {
  const data = sampleData();
  data.transactions[1]!.amount = 1_001;
  const r = parseBackup(createBackup(data, 'test'));
  expect(!r.ok && r.error).toContain('退款');
});
