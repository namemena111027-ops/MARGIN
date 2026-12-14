import { describe, expect, it } from 'vitest';
import { defaultAccounts, defaultCategories } from '../data/defaults';
import { tx } from '../test/factories';
import { EMPTY_FILTER, filterTransactions, sortTransactions } from './query';

const lookup = { categories: defaultCategories(), accounts: defaultAccounts() };
const list = [
  tx({ id: 'a', type: 'expense', amount: 650, title: '午餐便當', categoryId: 'cat_food', date: '2026-11-03', note: '公司附近' }),
  tx({ id: 'b', type: 'expense', amount: 1_200, title: '捷運月票', categoryId: 'cat_transport', date: '2026-11-15', accountId: 'acc_cash' }),
  tx({ id: 'c', type: 'income', amount: 52_000, title: '薪資', categoryId: 'cat_salary', date: '2026-11-05' }),
  tx({ id: 'd', type: 'transfer', amount: 5_000, title: '轉入現金', date: '2026-11-20', tags: ['零用'] }),
];

describe('filterTransactions', () => {
  it('searches title, note, category name, account name and tags', () => {
    const f = (text: string) => filterTransactions(list, { ...EMPTY_FILTER, text }, lookup).map((t) => t.id);
    expect(f('便當')).toEqual(['a']);
    expect(f('公司')).toEqual(['a']);
    expect(f('交通')).toEqual(['b']);
    expect(f('現金')).toEqual(['b', 'd']);
    expect(f('零用')).toEqual(['d']);
  });

  it('combines type, date range, amount range and category filters', () => {
    const r = filterTransactions(
      list,
      { ...EMPTY_FILTER, types: ['expense'], start: '2026-11-01', end: '2026-11-30', minAmount: 500, categoryIds: ['cat_food'] },
      lookup,
    );
    expect(r.map((t) => t.id)).toEqual(['a']);
  });

  it('account filter matches both sides of a transfer', () => {
    const r = filterTransactions(list, { ...EMPTY_FILTER, accountIds: ['acc_cash'] }, lookup);
    expect(r.map((t) => t.id).sort()).toEqual(['b', 'd']);
  });
});

describe('sortTransactions', () => {
  it('sorts by date, amount and title', () => {
    expect(sortTransactions(list, 'date-desc').map((t) => t.id)).toEqual(['d', 'b', 'c', 'a']);
    expect(sortTransactions(list, 'date-asc').map((t) => t.id)).toEqual(['a', 'c', 'b', 'd']);
    expect(sortTransactions(list, 'amount-desc')[0]?.id).toBe('c');
    expect(sortTransactions(list, 'amount-asc')[0]?.id).toBe('a');
  });
});
