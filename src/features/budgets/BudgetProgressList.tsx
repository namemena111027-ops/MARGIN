import { BudgetLevelBadge, CategoryIcon, ProgressBar } from '../../components/ui/misc';
import { budgetStatus, type BudgetStatus } from '../../domain/budget';
import { formatMoney } from '../../domain/money';
import type { CategorySpend } from '../../domain/stats';
import type { Category, CurrencyCode } from '../../domain/types';
import type { MonthBudgets } from '../../domain/budget';
import styles from './BudgetProgressList.module.css';

export interface CategoryBudgetRow {
  category: Category;
  budgetId: string;
  status: BudgetStatus;
}

const LEVEL_ORDER = { over: 0, reached: 1, near: 2, caution: 3, normal: 4 } as const;

/** Category budgets for a month with their status, most urgent first. */
export function categoryBudgetRows(mb: MonthBudgets, spend: readonly CategorySpend[], categoryById: Map<string, Category>): CategoryBudgetRow[] {
  const rows: CategoryBudgetRow[] = [];
  for (const [categoryId, budget] of mb.byCategory) {
    const category = categoryById.get(categoryId);
    if (!category) continue;
    const spent = spend.find((s) => s.categoryId === categoryId)?.net ?? 0;
    rows.push({ category, budgetId: budget.id, status: budgetStatus(budget.amount, spent) });
  }
  return rows.sort(
    (a, b) => LEVEL_ORDER[a.status.level] - LEVEL_ORDER[b.status.level] || (b.status.ratio ?? 0) - (a.status.ratio ?? 0),
  );
}

export function BudgetMeter({ status, currency, label }: { status: BudgetStatus; currency: CurrencyCode; label: string }) {
  return (
    <>
      <ProgressBar ratio={status.ratio ?? 0} level={status.level} label={`${label}預算使用率 ${status.percent ?? 0}%`} />
      <div className={styles.numbers}>
        <span>
          <span className={styles.spent}>{formatMoney(Math.max(status.spent, 0), currency)}</span> / {formatMoney(status.amount, currency)}
          {status.percent !== null && <>（{status.percent}%）</>}
        </span>
        {status.over > 0 ? (
          <span className={styles.overText}>超出 {formatMoney(status.over, currency)}</span>
        ) : (
          <span>剩餘 {formatMoney(status.remaining, currency)}</span>
        )}
      </div>
    </>
  );
}

export function BudgetProgressList({ rows, currency, limit }: { rows: CategoryBudgetRow[]; currency: CurrencyCode; limit?: number }) {
  const shown = limit ? rows.slice(0, limit) : rows;
  return (
    <ul className={styles.list}>
      {shown.map((r) => (
        <li key={r.budgetId} className={styles.item}>
          <CategoryIcon icon={r.category.icon} colorSlot={r.category.colorSlot} size={28} soft />
          <div className={styles.body}>
            <div className={styles.top}>
              <span className={styles.name}>{r.category.name}</span>
              <BudgetLevelBadge level={r.status.level} />
            </div>
            <BudgetMeter status={r.status} currency={currency} label={r.category.name} />
          </div>
        </li>
      ))}
    </ul>
  );
}
