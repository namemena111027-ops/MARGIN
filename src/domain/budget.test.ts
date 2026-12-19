import { describe, expect, it } from 'vitest';
import { budgetStatus, budgetsForMonth, effectiveOverall } from './budget';
import type { Budget } from './types';

describe('budgetStatus — spec cases', () => {
  it('Case D: no spending → 0 % used, full amount remaining', () => {
    const s = budgetStatus(5_000, 0);
    expect(s.percent).toBe(0);
    expect(s.remaining).toBe(5_000);
    expect(s.level).toBe('normal');
  });

  it('Case E: 6,000 of 5,000 → 120 %, over by 1,000', () => {
    const s = budgetStatus(5_000, 6_000);
    expect(s.percent).toBe(120);
    expect(s.over).toBe(1_000);
    expect(s.remaining).toBe(-1_000);
    expect(s.level).toBe('over');
  });

  it('example from the spec: 5,200 of 8,000 → 65 %, 2,800 left', () => {
    const s = budgetStatus(8_000, 5_200);
    expect(s.percent).toBe(65);
    expect(s.remaining).toBe(2_800);
  });
});

describe('budget level thresholds', () => {
  const level = (spent: number) => budgetStatus(1_000, spent).level;
  it.each([
    [0, 'normal'],
    [699, 'normal'],
    [700, 'caution'],
    [899, 'caution'],
    [900, 'near'],
    [999, 'near'],
    [1_000, 'reached'],
    [1_001, 'over'],
  ])('spent %i of 1,000 → %s', (spent, expected) => {
    expect(level(spent)).toBe(expected);
  });

  it('displayed percent never rounds up into a level that is not reached (69.96 % → 69)', () => {
    expect(budgetStatus(10_000, 6_996).percent).toBe(69);
    expect(budgetStatus(10_000, 9_999).percent).toBe(99);
  });

  it('zero budget does not divide by zero', () => {
    expect(budgetStatus(0, 0)).toMatchObject({ ratio: null, percent: null, level: 'normal' });
    expect(budgetStatus(0, 10)).toMatchObject({ ratio: null, level: 'over', over: 10 });
  });

  it('net refunds (negative spending) count as 0 % used but increase what remains', () => {
    const s = budgetStatus(1_000, -200);
    expect(s.percent).toBe(0);
    expect(s.remaining).toBe(1_200);
  });
});

describe('budgetsForMonth', () => {
  const b = (id: string, month: string, categoryId: string | null, amount: number): Budget => ({ id, month, categoryId, amount, isDemo: false });
  it('separates the overall budget from category budgets and ignores other months', () => {
    const mb = budgetsForMonth([b('1', '2026-12', null, 30_000), b('2', '2026-12', 'food', 8_000), b('3', '2026-11', 'food', 7_000)], '2026-12');
    expect(mb.overall?.amount).toBe(30_000);
    expect(mb.byCategory.get('food')?.amount).toBe(8_000);
    expect(effectiveOverall(mb)).toEqual({ amount: 30_000, implied: false });
  });
  it('uses the sum of category budgets as an implied overall budget', () => {
    const mb = budgetsForMonth([b('2', '2026-12', 'food', 8_000), b('4', '2026-12', 'fun', 2_000)], '2026-12');
    expect(effectiveOverall(mb)).toEqual({ amount: 10_000, implied: true });
    expect(effectiveOverall(budgetsForMonth([], '2026-12'))).toBeNull();
  });
});

it('does not drop a whole percentage point through floating point truncation', () => {
  expect(budgetStatus(100, 29).percent).toBe(29);
  expect(budgetStatus(100, 58).percent).toBe(58);
});
