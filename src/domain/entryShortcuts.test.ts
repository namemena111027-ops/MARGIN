import { describe, expect, it } from 'vitest';
import { defaultAccounts, defaultCategories } from '../data/defaults';
import { recentEntries } from './entryShortcuts';
import type { Transaction } from './types';

const today = '2026-12-21';
const t: Transaction = {
  id: '1', date: today, type: 'expense', title: '咖啡', amount: 65,
  accountId: defaultAccounts()[0]!.id, categoryId: 'cat_food', isDemo: false,
  createdAt: '2026-12-21T08:00:00Z', updatedAt: '2026-12-21T08:00:00Z',
  note: '', tags: [], toAccountId: null, refundOf: null,
};
const query = (rows: Transaction[]) => recentEntries('expense', today, rows, defaultAccounts(), defaultCategories());

describe('最近記過', () => {
  it('uses the newest price per title, category and account and never mutates the ledger', () => {
    const newest = { ...t, id: '2', amount: 85, createdAt: '2026-12-21T10:00:00Z' };
    const alternate = { ...t, id: '3', accountId: 'acc_bank' };
    const other = { ...t, id: '4', categoryId: 'cat_other' };
    const rows = [t, alternate, newest, other, { ...t, id: '5', title: '午餐', date: '2026-12-20' }];
    expect(query(rows)).toEqual([newest, alternate, other]);
    expect(rows[0]).toBe(t);
    expect(query([t])).toEqual([t]);
  });
  it('excludes unrelated, missing, archived, scheduled and example entries', () => {
    expect(query([{ ...t, isDemo: true }, { ...t, date: '2026-12-22' }, { ...t, type: 'transfer' },
      { ...t, type: 'refund' }, { ...t, type: 'income' }, { ...t, accountId: 'missing' },
      { ...t, categoryId: 'cat_salary' }, { ...t, categoryId: null }])).toEqual([]);
    expect(recentEntries('expense', today, [t], defaultAccounts().map(a => ({ ...a, archived: true })), defaultCategories())).toEqual([]);
  });
  it('separates income and expenses', () => {
    const salary = { ...t, type: 'income' as const, categoryId: 'cat_salary', title: '薪資' };
    expect(recentEntries('income', today, [t, salary], defaultAccounts(), defaultCategories())).toEqual([salary]);
  });
});
