import { useMemo } from 'react';
import { budgetsForMonth } from '../../domain/budget';
import { categorySpending, computeTotals, inMonth, inRange, periodComparison } from '../../domain/stats';
import type { Account, Category } from '../../domain/types';
import { useAppData } from '../../store/store';
import { useUI } from '../../store/ui';

export function useLookups() {
  const categories = useAppData((d) => d.categories);
  const accounts = useAppData((d) => d.accounts);
  return useMemo(
    () => ({
      categories,
      accounts,
      categoryById: new Map<string, Category>(categories.map((c) => [c.id, c])),
      accountById: new Map<string, Account>(accounts.map((a) => [a.id, a])),
    }),
    [categories, accounts],
  );
}

export function useSettings() {
  const currency = useAppData((d) => d.settings.currency);
  const dateFormat = useAppData((d) => d.settings.dateFormat);
  return { currency, dateFormat };
}

/**
 * Everything the month-scoped pages need, computed once per (transactions, month, today).
 * All numbers come from domain/stats.ts — pages never sum amounts themselves.
 */
export function useMonthAnalytics() {
  const transactions = useAppData((d) => d.transactions);
  const budgets = useAppData((d) => d.budgets);
  const month = useUI((s) => s.month);
  const today = useUI((s) => s.today);
  return useMemo(() => {
    const comparison = periodComparison(month, today);
    const monthTx = inMonth(transactions, month);
    const totals = computeTotals(monthTx);
    const current = computeTotals(inRange(transactions, comparison.current));
    const previous = computeTotals(inRange(transactions, comparison.previous));
    const categories = categorySpending(monthTx);
    const futureCount = monthTx.filter((t) => t.date > today).length;
    return {
      month,
      today,
      comparison,
      monthTx,
      totals,
      current,
      previous,
      categories,
      monthBudgets: budgetsForMonth(budgets, month),
      futureCount,
      hasPreviousData: transactions.some((t) => t.date >= comparison.previous.start && t.date <= comparison.previous.end),
    };
  }, [transactions, budgets, month, today]);
}
