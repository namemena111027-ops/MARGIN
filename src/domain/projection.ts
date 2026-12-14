import { addMonths, dayOfMonth, daysInMonth, monthOf } from './dates';
import { normalizeMerchant } from './stats';
import type { ISODate, MonthKey, Transaction } from './types';

/**
 * Month-end estimate — a deliberately simple, explainable extrapolation:
 *
 *   variable so far    = expense so far − fixed so far
 *   projected expense  = fixed so far + variable so far ÷ days elapsed × days in month
 *   projected net      = income so far − projected expense
 *
 * "Fixed" expenses are once-a-month items (see fixedExpensesSoFar): they are
 * counted once instead of being stretched by the number of days, so rent paid
 * on the 1st no longer inflates the estimate.
 *
 * Assumptions (shown in the UI): variable spending continues at the same
 * average daily pace and no further income arrives this month. A large one-off
 * payment that is not recognised as fixed still makes the estimate too high.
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
      /** Part of expenseSoFar recognised as once-a-month items (not extrapolated). */
      fixedSoFar: number;
      variableSoFar: number;
      /** Average daily variable spending. */
      dailyPace: number;
      projectedExpense: number;
      projectedNet: number;
    };

export function projectMonthEnd(params: { month: MonthKey; today: ISODate; expenseSoFar: number; incomeSoFar: number; fixedSoFar?: number }): ProjectionResult {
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
  const fixed = Math.min(Math.max(params.fixedSoFar ?? 0, 0), spent);
  const variable = spent - fixed;
  const dailyPace = variable / daysElapsed;
  const projectedExpense = Math.round(fixed + dailyPace * dim);
  return {
    status: 'estimate',
    month,
    daysElapsed,
    daysInMonth: dim,
    daysRemaining: dim - daysElapsed,
    expenseSoFar,
    incomeSoFar,
    fixedSoFar: fixed,
    variableSoFar: variable,
    dailyPace,
    projectedExpense,
    projectedNet: incomeSoFar - projectedExpense,
  };
}

const recurringKey = (t: Transaction) => `${normalizeMerchant(t.title)}|${t.categoryId ?? ''}`;

/** How far apart (in day of month) two payments may be to count as the same monthly item. */
export const FIXED_DAY_TOLERANCE = 3;

/**
 * Expenses of `month` up to `today` that look like once-a-month items (rent,
 * subscriptions, utilities, phone bill …): an expense with the same name and
 * category occurs exactly once in the previous month and exactly once so far
 * this month, within FIXED_DAY_TOLERANCE days of the same day of the month.
 * The amount may differ (e.g. utilities). Anything that repeats within a month
 * (meals, coffee) is never included.
 */
export function fixedExpensesSoFar(transactions: readonly Transaction[], month: MonthKey, today: ISODate): { total: number; items: Transaction[] } {
  const previous = addMonths(month, -1);
  const prev = new Map<string, Transaction[]>();
  const curr = new Map<string, Transaction[]>();
  for (const t of transactions) {
    if (t.type !== 'expense') continue;
    const m = monthOf(t.date);
    const bucket = m === previous ? prev : m === month && t.date <= today ? curr : null;
    if (!bucket) continue;
    const k = recurringKey(t);
    const list = bucket.get(k);
    if (list) list.push(t);
    else bucket.set(k, [t]);
  }
  const items: Transaction[] = [];
  for (const [k, list] of curr) {
    const before = prev.get(k);
    if (list.length !== 1 || before?.length !== 1) continue;
    if (Math.abs(dayOfMonth(list[0]!.date) - dayOfMonth(before[0]!.date)) > FIXED_DAY_TOLERANCE) continue;
    items.push(list[0]!);
  }
  items.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1));
  return { total: items.reduce((sum, t) => sum + t.amount, 0), items };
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
