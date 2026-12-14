import { dayOfMonth, daysInMonth, monthOf } from './dates';
import type { ISODate, MonthKey } from './types';

/**
 * Month-end estimate — a deliberately simple, explainable linear extrapolation:
 *
 *   projected expense = expense so far ÷ days elapsed × days in month
 *   projected net     = income so far − projected expense
 *
 * Assumptions (shown in the UI): spending continues at the same average daily
 * pace and no further income arrives this month. Large one-off payments early
 * in the month (e.g. rent) make the estimate too high.
 */

export const MIN_DAYS_FOR_PROJECTION = 5;

export type ProjectionResult =
  | { status: 'past'; month: MonthKey }
  | { status: 'future'; month: MonthKey }
  | { status: 'insufficient'; month: MonthKey; daysElapsed: number; minDays: number }
  | {
      status: 'estimate';
      month: MonthKey;
      daysElapsed: number;
      daysInMonth: number;
      daysRemaining: number;
      expenseSoFar: number;
      incomeSoFar: number;
      dailyPace: number;
      projectedExpense: number;
      projectedNet: number;
    };

export function projectMonthEnd(params: { month: MonthKey; today: ISODate; expenseSoFar: number; incomeSoFar: number }): ProjectionResult {
  const { month, today, expenseSoFar, incomeSoFar } = params;
  const todayMonth = monthOf(today);
  if (month < todayMonth) return { status: 'past', month };
  if (month > todayMonth) return { status: 'future', month };
  const daysElapsed = dayOfMonth(today);
  if (daysElapsed < MIN_DAYS_FOR_PROJECTION) {
    return { status: 'insufficient', month, daysElapsed, minDays: MIN_DAYS_FOR_PROJECTION };
  }
  const dim = daysInMonth(month);
  const spent = Math.max(expenseSoFar, 0);
  const dailyPace = spent / daysElapsed;
  const projectedExpense = Math.round(dailyPace * dim);
  return {
    status: 'estimate',
    month,
    daysElapsed,
    daysInMonth: dim,
    daysRemaining: dim - daysElapsed,
    expenseSoFar,
    incomeSoFar,
    dailyPace,
    projectedExpense,
    projectedNet: incomeSoFar - projectedExpense,
  };
}

/**
 * "Daily available budget": what can be spent per remaining day (today included)
 * without exceeding the month's overall budget. Returns null outside the current month.
 */
export function dailyAllowance(params: { month: MonthKey; today: ISODate; budget: number; spent: number }):
  | { remaining: number; daysLeft: number; perDay: number }
  | null {
  const { month, today, budget, spent } = params;
  if (monthOf(today) !== month) return null;
  const daysLeft = daysInMonth(month) - dayOfMonth(today) + 1;
  const remaining = budget - spent;
  return { remaining, daysLeft, perDay: remaining > 0 ? Math.floor(remaining / daysLeft) : 0 };
}
