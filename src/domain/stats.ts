import { addMonths, dayOfMonth, daysInMonth, isInRange, makeISODate, monthOf, monthRange, parseMonth } from './dates';
import type { Account, DateRange, ISODate, MonthKey, Transaction } from './types';

/**
 * The single statistics engine. Every number shown in MARGIN is produced by a
 * function in this file (or budget.ts / insights.ts / projection.ts, which build
 * on it). UI components never re-implement these formulas.
 *
 * Rules (see docs/DECISIONS.md):
 *  - income   → income
 *  - expense  → gross expense of its category
 *  - refund   → reduces the expense of its category in the month it happens
 *  - transfer → never income nor expense (only moves account balances)
 */

export interface Totals {
  income: number;
  /** Sum of expense transactions before refunds. */
  grossExpense: number;
  refunds: number;
  /** grossExpense − refunds. This is "總支出" everywhere in the UI. */
  expense: number;
  /** income − expense. Transfers never change it. */
  net: number;
  /** net / income, or null when income is 0 (never NaN / Infinity). */
  savingsRate: number | null;
  transferVolume: number;
  count: number;
}

export function computeTotals(transactions: readonly Transaction[]): Totals {
  let income = 0;
  let grossExpense = 0;
  let refunds = 0;
  let transferVolume = 0;
  for (const t of transactions) {
    switch (t.type) {
      case 'income':
        income += t.amount;
        break;
      case 'expense':
        grossExpense += t.amount;
        break;
      case 'refund':
        refunds += t.amount;
        break;
      case 'transfer':
        transferVolume += t.amount;
        break;
    }
  }
  const expense = grossExpense - refunds;
  const net = income - expense;
  return {
    income,
    grossExpense,
    refunds,
    expense,
    net,
    savingsRate: income > 0 ? net / income : null,
    transferVolume,
    count: transactions.length,
  };
}

export function inRange(transactions: readonly Transaction[], range: DateRange): Transaction[] {
  return transactions.filter((t) => isInRange(t.date, range));
}

export function inMonth(transactions: readonly Transaction[], month: MonthKey): Transaction[] {
  return transactions.filter((t) => monthOf(t.date) === month);
}

export function totalsForRange(transactions: readonly Transaction[], range: DateRange): Totals {
  return computeTotals(inRange(transactions, range));
}

export function totalsForMonth(transactions: readonly Transaction[], month: MonthKey): Totals {
  return computeTotals(inMonth(transactions, month));
}

export interface CategorySpend {
  categoryId: string;
  gross: number;
  refunds: number;
  /** gross − refunds; may be negative when refunds exceed spending in the period. */
  net: number;
  /** Number of expense transactions (refunds not counted). */
  count: number;
  /** net / total positive spending, or null when there is nothing to divide by. */
  share: number | null;
}

export const UNCATEGORIZED = '__uncategorized__';

/** Net spending per expense category, sorted by net amount (desc). */
export function categorySpending(transactions: readonly Transaction[]): CategorySpend[] {
  const map = new Map<string, CategorySpend>();
  for (const t of transactions) {
    if (t.type !== 'expense' && t.type !== 'refund') continue;
    const key = t.categoryId ?? UNCATEGORIZED;
    let row = map.get(key);
    if (!row) {
      row = { categoryId: key, gross: 0, refunds: 0, net: 0, count: 0, share: null };
      map.set(key, row);
    }
    if (t.type === 'expense') {
      row.gross += t.amount;
      row.count += 1;
    } else {
      row.refunds += t.amount;
    }
  }
  const rows = [...map.values()];
  let positiveTotal = 0;
  for (const r of rows) {
    r.net = r.gross - r.refunds;
    if (r.net > 0) positiveTotal += r.net;
  }
  for (const r of rows) r.share = positiveTotal > 0 && r.net > 0 ? r.net / positiveTotal : null;
  return rows.sort((a, b) => b.net - a.net || a.categoryId.localeCompare(b.categoryId));
}

export interface CategoryIncome {
  categoryId: string;
  amount: number;
  count: number;
}

export function incomeByCategory(transactions: readonly Transaction[]): CategoryIncome[] {
  const map = new Map<string, CategoryIncome>();
  for (const t of transactions) {
    if (t.type !== 'income') continue;
    const key = t.categoryId ?? UNCATEGORIZED;
    const row = map.get(key) ?? { categoryId: key, amount: 0, count: 0 };
    row.amount += t.amount;
    row.count += 1;
    map.set(key, row);
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount);
}

export interface MonthPoint {
  month: MonthKey;
  income: number;
  expense: number;
  net: number;
  count: number;
}

/** One point per month (oldest first). Each month is computed with `computeTotals`. */
export function monthlySeries(transactions: readonly Transaction[], months: readonly MonthKey[]): MonthPoint[] {
  const buckets = new Map<MonthKey, Transaction[]>();
  for (const m of months) buckets.set(m, []);
  for (const t of transactions) buckets.get(monthOf(t.date))?.push(t);
  return months.map((month) => {
    const totals = computeTotals(buckets.get(month) ?? []);
    return { month, income: totals.income, expense: totals.expense, net: totals.net, count: totals.count };
  });
}

export interface DayPoint {
  date: ISODate;
  day: number;
  income: number;
  expense: number;
  net: number;
  cumulativeExpense: number;
  cumulativeIncome: number;
}

export function dailySeries(transactions: readonly Transaction[], month: MonthKey): DayPoint[] {
  const { year, month: m } = parseMonth(month);
  const dim = daysInMonth(month);
  const points: DayPoint[] = [];
  for (let d = 1; d <= dim; d += 1) {
    points.push({ date: makeISODate(year, m, d), day: d, income: 0, expense: 0, net: 0, cumulativeExpense: 0, cumulativeIncome: 0 });
  }
  for (const t of transactions) {
    if (monthOf(t.date) !== month) continue;
    const p = points[dayOfMonth(t.date) - 1];
    if (!p) continue;
    if (t.type === 'income') p.income += t.amount;
    else if (t.type === 'expense') p.expense += t.amount;
    else if (t.type === 'refund') p.expense -= t.amount;
  }
  let cumE = 0;
  let cumI = 0;
  for (const p of points) {
    p.net = p.income - p.expense;
    cumE += p.expense;
    cumI += p.income;
    p.cumulativeExpense = cumE;
    p.cumulativeIncome = cumI;
  }
  return points;
}

export interface Change {
  current: number;
  previous: number;
  diff: number;
  /** diff / |previous|, or null when previous is 0 (avoids "infinite %" claims). */
  pct: number | null;
}

export function compareValues(current: number, previous: number): Change {
  const diff = current - previous;
  return { current, previous, diff, pct: previous !== 0 ? diff / Math.abs(previous) : null };
}

export interface PeriodComparison {
  current: DateRange;
  previous: DateRange;
  previousMonth: MonthKey;
  /** True when `month` is still in progress, so both ranges are month-to-date. */
  partial: boolean;
  /** Human label of the comparison basis, e.g. "上月同期（1–14 日）" or "上月". */
  label: string;
}

/**
 * Decides which two ranges are compared for "vs last month".
 * For the month in progress we compare month-to-date with the same days of the
 * previous month, so a half month is not compared with a full month.
 */
export function periodComparison(month: MonthKey, today: ISODate): PeriodComparison {
  const previousMonth = addMonths(month, -1);
  const currentFull = monthRange(month);
  const previousFull = monthRange(previousMonth);
  if (monthOf(today) === month) {
    const day = dayOfMonth(today);
    const prevDays = daysInMonth(previousMonth);
    const prevEndDay = Math.min(day, prevDays);
    const { year: py, month: pm } = parseMonth(previousMonth);
    return {
      current: { start: currentFull.start, end: today },
      previous: { start: previousFull.start, end: makeISODate(py, pm, prevEndDay) },
      previousMonth,
      partial: true,
      label: day >= prevDays && day >= daysInMonth(month) ? '上月' : `上月同期（1–${prevEndDay} 日）`,
    };
  }
  return { current: currentFull, previous: previousFull, previousMonth, partial: false, label: '上月' };
}

export function accountBalances(transactions: readonly Transaction[], accounts: readonly Account[]): Map<string, number> {
  const balances = new Map<string, number>();
  for (const a of accounts) balances.set(a.id, a.openingBalance);
  const add = (id: string | null, delta: number) => {
    if (!id || !balances.has(id)) return;
    balances.set(id, (balances.get(id) ?? 0) + delta);
  };
  for (const t of transactions) {
    switch (t.type) {
      case 'income':
      case 'refund':
        add(t.accountId, t.amount);
        break;
      case 'expense':
        add(t.accountId, -t.amount);
        break;
      case 'transfer':
        add(t.accountId, -t.amount);
        add(t.toAccountId, t.amount);
        break;
    }
  }
  return balances;
}

export function normalizeMerchant(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, ' ');
}

export interface MerchantStat {
  key: string;
  title: string;
  count: number;
  amount: number;
}

/** Most frequent expense titles ("merchants") in the given transactions. */
export function topMerchants(transactions: readonly Transaction[], limit = 5): MerchantStat[] {
  const map = new Map<string, MerchantStat>();
  for (const t of transactions) {
    if (t.type !== 'expense') continue;
    const key = normalizeMerchant(t.title);
    const row = map.get(key) ?? { key, title: t.title.trim(), count: 0, amount: 0 };
    row.count += 1;
    row.amount += t.amount;
    map.set(key, row);
  }
  return [...map.values()].sort((a, b) => b.count - a.count || b.amount - a.amount).slice(0, limit);
}

export function largestExpense(transactions: readonly Transaction[]): Transaction | null {
  let best: Transaction | null = null;
  for (const t of transactions) {
    if (t.type !== 'expense') continue;
    if (!best || t.amount > best.amount || (t.amount === best.amount && t.date > best.date)) best = t;
  }
  return best;
}

/** Months (YYYY-MM) that contain at least one transaction, sorted ascending. */
export function monthsWithData(transactions: readonly Transaction[]): MonthKey[] {
  const set = new Set<MonthKey>();
  for (const t of transactions) set.add(monthOf(t.date));
  return [...set].sort();
}
