import { describe, expect, it } from 'vitest';
import { tx } from '../test/factories';
import {
  accountBalances,
  categorySpending,
  compareValues,
  computeTotals,
  dailySeries,
  monthlySeries,
  periodComparison,
  topMerchants,
  totalsForMonth,
} from './stats';
import type { Account } from './types';

describe('computeTotals — spec test cases', () => {
  it('Case A: transfers never change income, expense or net', () => {
    const totals = computeTotals([
      tx({ type: 'income', amount: 30_000 }),
      tx({ type: 'expense', amount: 12_000 }),
      tx({ type: 'transfer', amount: 5_000 }),
    ]);
    expect(totals.income).toBe(30_000);
    expect(totals.expense).toBe(12_000);
    expect(totals.net).toBe(18_000);
    expect(totals.transferVolume).toBe(5_000);
  });

  it('Case B: a refund reduces its category net spending and is not income', () => {
    const list = [
      tx({ type: 'expense', amount: 1_000, categoryId: 'cat_food' }),
      tx({ type: 'refund', amount: 200, categoryId: 'cat_food' }),
    ];
    const totals = computeTotals(list);
    expect(totals.income).toBe(0);
    expect(totals.grossExpense).toBe(1_000);
    expect(totals.refunds).toBe(200);
    expect(totals.expense).toBe(800);
    const food = categorySpending(list).find((c) => c.categoryId === 'cat_food');
    expect(food?.net).toBe(800);
    expect(food?.count).toBe(1);
  });

  it('Case C: zero income gives a null savings rate (no NaN / Infinity) and a negative net', () => {
    const totals = computeTotals([tx({ type: 'expense', amount: 500 })]);
    expect(totals.savingsRate).toBeNull();
    expect(totals.net).toBe(-500);
  });

  it('empty list is all zeros', () => {
    const totals = computeTotals([]);
    expect(totals).toMatchObject({ income: 0, expense: 0, net: 0, savingsRate: null, count: 0 });
  });

  it('savings rate is net / income', () => {
    const totals = computeTotals([tx({ type: 'income', amount: 40_000 }), tx({ type: 'expense', amount: 30_000 })]);
    expect(totals.savingsRate).toBeCloseTo(0.25, 10);
  });

  it('credit card: purchase counts once, the bill payment (transfer) does not count again', () => {
    const list = [
      tx({ type: 'expense', amount: 3_000, accountId: 'acc_card' }),
      tx({ type: 'transfer', amount: 3_000, accountId: 'acc_bank', toAccountId: 'acc_card' }),
    ];
    expect(computeTotals(list).expense).toBe(3_000);
  });
});

describe('categorySpending', () => {
  it('computes shares from positive net spending only and sorts by net desc', () => {
    const rows = categorySpending([
      tx({ type: 'expense', amount: 600, categoryId: 'a' }),
      tx({ type: 'expense', amount: 400, categoryId: 'b' }),
      tx({ type: 'refund', amount: 100, categoryId: 'c' }),
      tx({ type: 'income', amount: 9_999, categoryId: 'cat_salary' }),
    ]);
    expect(rows.map((r) => r.categoryId)).toEqual(['a', 'b', 'c']);
    expect(rows[0]?.share).toBeCloseTo(0.6);
    expect(rows[1]?.share).toBeCloseTo(0.4);
    expect(rows[2]?.net).toBe(-100);
    expect(rows[2]?.share).toBeNull();
  });

  it('category totals sum to the total expense', () => {
    const list = [
      tx({ type: 'expense', amount: 123, categoryId: 'a' }),
      tx({ type: 'expense', amount: 456, categoryId: 'b' }),
      tx({ type: 'refund', amount: 56, categoryId: 'b' }),
      tx({ type: 'transfer', amount: 999 }),
    ];
    const sum = categorySpending(list).reduce((s, r) => s + r.net, 0);
    expect(sum).toBe(computeTotals(list).expense);
  });
});

describe('month assignment and series', () => {
  const list = [
    tx({ type: 'income', amount: 50_000, date: '2026-11-30' }),
    tx({ type: 'expense', amount: 100, date: '2026-11-30' }),
    tx({ type: 'expense', amount: 200, date: '2026-12-01' }),
    tx({ type: 'expense', amount: 300, date: '2026-12-31' }),
    tx({ type: 'expense', amount: 400, date: '2027-01-01' }),
  ];

  it('month boundaries are inclusive and never leak into neighbours', () => {
    expect(totalsForMonth(list, '2026-11').expense).toBe(100);
    expect(totalsForMonth(list, '2026-12').expense).toBe(500);
    expect(totalsForMonth(list, '2027-01').expense).toBe(400);
  });

  it('monthlySeries agrees with totalsForMonth for every month', () => {
    const series = monthlySeries(list, ['2026-11', '2026-12', '2027-01']);
    for (const p of series) {
      const totals = totalsForMonth(list, p.month);
      expect(p.expense).toBe(totals.expense);
      expect(p.income).toBe(totals.income);
      expect(p.net).toBe(totals.net);
    }
  });

  it('dailySeries covers every day and its cumulative total equals the month total', () => {
    const days = dailySeries(list, '2026-12');
    expect(days).toHaveLength(31);
    expect(days.at(-1)?.cumulativeExpense).toBe(500);
    expect(days[0]?.expense).toBe(200);
  });

  it('leap year February has 29 days', () => {
    expect(dailySeries([], '2028-02')).toHaveLength(29);
    expect(dailySeries([], '2026-02')).toHaveLength(28);
  });
});

describe('compareValues', () => {
  it('returns null pct when the previous value is zero (no infinite %)', () => {
    expect(compareValues(500, 0)).toEqual({ current: 500, previous: 0, diff: 500, pct: null });
  });
  it('computes diff and pct', () => {
    const c = compareValues(135, 100);
    expect(c.diff).toBe(35);
    expect(c.pct).toBeCloseTo(0.35);
  });
  it('handles negative previous values with abs denominator', () => {
    expect(compareValues(-50, -100).pct).toBeCloseTo(0.5);
  });
});

describe('periodComparison', () => {
  it('compares month-to-date with the same days of last month for the current month', () => {
    const p = periodComparison('2026-12', '2026-12-14');
    expect(p.partial).toBe(true);
    expect(p.current).toEqual({ start: '2026-12-01', end: '2026-12-14' });
    expect(p.previous).toEqual({ start: '2026-11-01', end: '2026-11-14' });
    expect(p.label).toContain('1–14');
  });
  it('clamps to the shorter previous month (Mar 30 → Feb 28)', () => {
    const p = periodComparison('2026-03', '2026-03-30');
    expect(p.previous).toEqual({ start: '2026-02-01', end: '2026-02-28' });
  });
  it('compares full months for past months and handles January → December of the previous year', () => {
    const p = periodComparison('2026-01', '2026-12-14');
    expect(p.partial).toBe(false);
    expect(p.previous).toEqual({ start: '2025-12-01', end: '2025-12-31' });
    expect(p.label).toBe('上月');
  });
  it('the last day of the month compares two full months', () => {
    const p = periodComparison('2026-12', '2026-12-31');
    expect(p.label).toBe('上月');
    expect(p.previous.end).toBe('2026-11-30');
  });
});

describe('accountBalances', () => {
  const accounts: Account[] = [
    { id: 'acc_bank', name: '銀行', type: 'bank', openingBalance: 10_000, archived: false, isDemo: false },
    { id: 'acc_cash', name: '現金', type: 'cash', openingBalance: 0, archived: false, isDemo: false },
    { id: 'acc_card', name: '信用卡', type: 'credit', openingBalance: 0, archived: false, isDemo: false },
  ];
  it('derives balances from opening balance and transactions; transfers move money without creating it', () => {
    const balances = accountBalances(
      [
        tx({ type: 'income', amount: 5_000, accountId: 'acc_bank' }),
        tx({ type: 'expense', amount: 3_000, accountId: 'acc_card' }),
        tx({ type: 'refund', amount: 500, accountId: 'acc_card' }),
        tx({ type: 'transfer', amount: 2_500, accountId: 'acc_bank', toAccountId: 'acc_card' }),
        tx({ type: 'transfer', amount: 1_000, accountId: 'acc_bank', toAccountId: 'acc_cash' }),
      ],
      accounts,
    );
    expect(balances.get('acc_bank')).toBe(10_000 + 5_000 - 2_500 - 1_000);
    expect(balances.get('acc_card')).toBe(-3_000 + 500 + 2_500);
    expect(balances.get('acc_cash')).toBe(1_000);
    const total = [...balances.values()].reduce((s, v) => s + v, 0);
    expect(total).toBe(10_000 + 5_000 - 3_000 + 500);
  });
});

describe('topMerchants', () => {
  it('groups by normalized title', () => {
    const rows = topMerchants([
      tx({ type: 'expense', amount: 50, title: '咖啡店' }),
      tx({ type: 'expense', amount: 60, title: ' 咖啡店 ' }),
      tx({ type: 'expense', amount: 500, title: '超市' }),
    ]);
    expect(rows[0]).toMatchObject({ title: '咖啡店', count: 2, amount: 110 });
  });
});
