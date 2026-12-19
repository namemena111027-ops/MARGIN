import type { Budget, MonthKey } from './types';

/**
 * Budget status rules. Thresholds live here and nowhere else.
 *   < 70 %          normal   正常
 *   70 % – < 90 %   caution  注意
 *   90 % – < 100 %  near     接近上限
 *   = 100 %         reached  已達上限
 *   > 100 %         over     超出預算
 */
export const BUDGET_THRESHOLDS = { caution: 70, near: 90 } as const;

export type BudgetLevel = 'normal' | 'caution' | 'near' | 'reached' | 'over';

export const BUDGET_LEVEL_LABEL: Record<BudgetLevel, string> = {
  normal: '正常',
  caution: '注意',
  near: '接近上限',
  reached: '已達上限',
  over: '超出預算',
};

export interface BudgetStatus {
  amount: number;
  /** Net spending (expenses − refunds). Can be negative if refunds exceed spending. */
  spent: number;
  /** amount − spent. Negative when over budget. */
  remaining: number;
  /** max(spent − amount, 0) */
  over: number;
  /** spent / amount (spent clamped at 0). null when the budget amount is 0. */
  ratio: number | null;
  /**
   * Integer percentage for display, floored for values below 100 % so that the
   * displayed number never reaches a threshold the level has not reached.
   */
  percent: number | null;
  level: BudgetLevel;
}

export function budgetStatus(amount: number, spent: number): BudgetStatus {
  const used = Math.max(spent, 0);
  const remaining = amount - spent;
  const over = Math.max(spent - amount, 0);
  if (amount <= 0) {
    return { amount, spent, remaining, over, ratio: null, percent: null, level: used > 0 ? 'over' : 'normal' };
  }
  let level: BudgetLevel;
  // Integer comparisons (no floating point) against the thresholds.
  if (used > amount) level = 'over';
  else if (used === amount) level = 'reached';
  else if (used * 100 >= amount * BUDGET_THRESHOLDS.near) level = 'near';
  else if (used * 100 >= amount * BUDGET_THRESHOLDS.caution) level = 'caution';
  else level = 'normal';
  const ratio = used / amount;
  // Multiply before dividing. 0.29 * 100 is just below 29.
  const raw = (used * 100) / amount;
  const percent = used >= amount ? Math.round(raw) : Math.floor(raw);
  return { amount, spent, remaining, over, ratio, percent, level };
}

export interface MonthBudgets {
  overall: Budget | null;
  byCategory: Map<string, Budget>;
  /** Sum of category budgets; used as an implied overall budget when none is set. */
  categorySum: number;
}

export function budgetsForMonth(budgets: readonly Budget[], month: MonthKey): MonthBudgets {
  let overall: Budget | null = null;
  const byCategory = new Map<string, Budget>();
  let categorySum = 0;
  for (const b of budgets) {
    if (b.month !== month) continue;
    if (b.categoryId === null) overall = b;
    else {
      byCategory.set(b.categoryId, b);
      categorySum += b.amount;
    }
  }
  return { overall, byCategory, categorySum };
}

/** The overall budget amount for a month: explicit if set, otherwise the sum of category budgets (implied). */
export function effectiveOverall(mb: MonthBudgets): { amount: number; implied: boolean } | null {
  if (mb.overall) return { amount: mb.overall.amount, implied: false };
  if (mb.byCategory.size > 0) return { amount: mb.categorySum, implied: true };
  return null;
}
