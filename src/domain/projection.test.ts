import { describe, expect, it } from 'vitest';
import { dailyAllowance, projectMonthEnd } from './projection';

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
