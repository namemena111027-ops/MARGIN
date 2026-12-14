import { describe, expect, it } from 'vitest';
import { tx } from '../test/factories';
import { dailyAllowance, fixedExpensesSoFar, projectMonthEnd } from './projection';

describe('projectMonthEnd', () => {
  it('extrapolates linearly for the current month', () => {
    const p = projectMonthEnd({ month: '2026-12', today: '2026-12-10', expenseSoFar: 10_000, incomeSoFar: 50_000 });
    expect(p.status).toBe('estimate');
    if (p.status !== 'estimate') return;
    expect(p.projectedExpense).toBe(31_000);
    expect(p.projectedNet).toBe(19_000);
    expect(p.daysRemaining).toBe(21);
  });
  it('refuses to estimate during the first days of a month', () => {
    expect(projectMonthEnd({ month: '2026-12', today: '2026-12-03', expenseSoFar: 9_000, incomeSoFar: 0 }).status).toBe('insufficient');
  });
  it('past and future months get no estimate', () => {
    expect(projectMonthEnd({ month: '2026-11', today: '2026-12-10', expenseSoFar: 1, incomeSoFar: 0 }).status).toBe('past');
    expect(projectMonthEnd({ month: '2027-01', today: '2026-12-10', expenseSoFar: 0, incomeSoFar: 0 }).status).toBe('future');
  });
  it('counts fixed monthly payments once instead of stretching them by days', () => {
    // Rent 15,000 on the 1st + 7,000 of daily spending over 14 days, December has 31 days.
    const p = projectMonthEnd({ month: '2026-12', today: '2026-12-14', expenseSoFar: 22_000, incomeSoFar: 0, fixedSoFar: 15_000 });
    expect(p.status).toBe('estimate');
    if (p.status !== 'estimate') return;
    expect(p.fixedSoFar).toBe(15_000);
    expect(p.variableSoFar).toBe(7_000);
    expect(p.projectedExpense).toBe(15_000 + 15_500); // 7,000 ÷ 14 × 31
    // Without the fixed part the same data would be projected at 48,714.
    const naive = projectMonthEnd({ month: '2026-12', today: '2026-12-14', expenseSoFar: 22_000, incomeSoFar: 0 });
    expect(naive.status === 'estimate' && naive.projectedExpense).toBe(48_714);
  });
  it('clamps the fixed part to the net expense so far', () => {
    const p = projectMonthEnd({ month: '2026-12', today: '2026-12-14', expenseSoFar: 1_000, incomeSoFar: 0, fixedSoFar: 5_000 });
    expect(p.status === 'estimate' && p.projectedExpense).toBe(1_000);
  });
  it('net refunds never produce a negative projected expense', () => {
    const p = projectMonthEnd({ month: '2026-12', today: '2026-12-10', expenseSoFar: -300, incomeSoFar: 0 });
    expect(p.status === 'estimate' && p.projectedExpense).toBe(0);
  });
});

describe('dailyAllowance', () => {
  it('divides the remaining budget by the remaining days including today', () => {
    expect(dailyAllowance({ month: '2026-12', today: '2026-12-22', budget: 30_000, spent: 20_000 })).toEqual({ remaining: 10_000, daysLeft: 10, perDay: 1_000 });
  });
  it('is 0 per day when over budget and null for other months', () => {
    expect(dailyAllowance({ month: '2026-12', today: '2026-12-22', budget: 1_000, spent: 2_000 })?.perDay).toBe(0);
    expect(dailyAllowance({ month: '2026-11', today: '2026-12-22', budget: 1_000, spent: 0 })).toBeNull();
  });
});

describe('fixedExpensesSoFar', () => {
  it('matches once-a-month expenses with the same name and category in the previous month', () => {
    const all = [
      tx({ type: 'expense', title: '房租', amount: 15_000, categoryId: 'cat_housing', date: '2026-11-01' }),
      tx({ type: 'expense', title: '房租', amount: 15_000, categoryId: 'cat_housing', date: '2026-12-01' }),
      tx({ type: 'expense', title: ' 串流月費 ', amount: 390, categoryId: 'cat_subscription', date: '2026-11-08' }),
      tx({ type: 'expense', title: '串流月費', amount: 390, categoryId: 'cat_subscription', date: '2026-12-08' }),
      // Utilities: once a month, the amount may change.
      tx({ type: 'expense', title: '水電瓦斯費', amount: 1_200, categoryId: 'cat_housing', date: '2026-11-12' }),
      tx({ type: 'expense', title: '水電瓦斯費', amount: 1_350, categoryId: 'cat_housing', date: '2026-12-12' }),
      // Same name in a different category: not the same item.
      tx({ type: 'expense', title: '年費', amount: 1_000, categoryId: 'cat_other', date: '2026-11-03' }),
      tx({ type: 'expense', title: '年費', amount: 1_000, categoryId: 'cat_shopping', date: '2026-12-03' }),
      // After "today": not counted yet.
      tx({ type: 'expense', title: '電話費', amount: 599, categoryId: 'cat_utilities', date: '2026-11-20' }),
      tx({ type: 'expense', title: '電話費', amount: 599, categoryId: 'cat_utilities', date: '2026-12-20' }),
    ];
    const r = fixedExpensesSoFar(all, '2026-12', '2026-12-14');
    expect(r.total).toBe(15_000 + 390 + 1_350);
    expect(r.items.map((t) => t.title)).toEqual(['房租', '串流月費', '水電瓦斯費']);
  });
  it('purchases that repeat within a month are not fixed payments', () => {
    const all = [
      tx({ type: 'expense', title: '咖啡', amount: 80, date: '2026-11-05' }),
      tx({ type: 'expense', title: '咖啡', amount: 80, date: '2026-12-02' }),
      tx({ type: 'expense', title: '咖啡', amount: 80, date: '2026-12-03' }),
      tx({ type: 'expense', title: '早餐', amount: 85, date: '2026-11-04' }),
      tx({ type: 'expense', title: '早餐', amount: 85, date: '2026-11-18' }),
      tx({ type: 'expense', title: '早餐', amount: 85, date: '2026-12-04' }),
    ];
    expect(fixedExpensesSoFar(all, '2026-12', '2026-12-14').total).toBe(0);
  });
  it('requires nearly the same day of the month', () => {
    const all = [
      tx({ type: 'expense', title: '晚餐', amount: 305, date: '2026-11-25' }),
      tx({ type: 'expense', title: '晚餐', amount: 305, date: '2026-12-13' }),
      tx({ type: 'expense', title: '保險費', amount: 2_400, categoryId: 'cat_other', date: '2026-11-12' }),
      tx({ type: 'expense', title: '保險費', amount: 2_400, categoryId: 'cat_other', date: '2026-12-10' }),
    ];
    expect(fixedExpensesSoFar(all, '2026-12', '2026-12-14').items.map((t) => t.title)).toEqual(['保險費']);
  });
  it('ignores transfers, income and refunds', () => {
    const all = [
      tx({ type: 'transfer', title: '繳卡費', amount: 5_000, date: '2026-11-10' }),
      tx({ type: 'transfer', title: '繳卡費', amount: 5_000, date: '2026-12-10' }),
      tx({ type: 'income', title: '薪資', amount: 52_000, date: '2026-11-05' }),
      tx({ type: 'income', title: '薪資', amount: 52_000, date: '2026-12-05' }),
    ];
    expect(fixedExpensesSoFar(all, '2026-12', '2026-12-14')).toEqual({ total: 0, items: [] });
  });
});
