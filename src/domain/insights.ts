import { budgetStatus, budgetsForMonth } from './budget';
import { addDays, monthOf, monthRange } from './dates';
import { formatMoney, formatPercent } from './money';
import {
  categorySpending,
  compareValues,
  computeTotals,
  inRange,
  largestExpense,
  normalizeMerchant,
  periodComparison,
  type Change,
} from './stats';
import type { Budget, Category, CurrencyCode, DateRange, ISODate, MonthKey, Transaction } from './types';

/**
 * Rule-based, explainable insights. Every insight carries an `InsightBasis`
 * describing exactly which ranges, numbers and transactions produced it, so the
 * UI can show "how was this calculated". No insight gives advice or claims a cause.
 */

export type InsightKind =
  | 'expense-change'
  | 'category-change'
  | 'category-share'
  | 'budget'
  | 'net'
  | 'largest'
  | 'possible-duplicate'
  | 'unusual-amount';

export type InsightTone = 'neutral' | 'positive' | 'attention';

export interface InsightBasis {
  currentRange: DateRange;
  previousRange?: DateRange;
  comparisonLabel?: string;
  partial: boolean;
  categoryId?: string | null;
  change?: Change;
  formula: string;
  /** Transactions that make up the current value. */
  transactionIds: string[];
  /** Transactions that make up the previous value, when compared. */
  previousTransactionIds?: string[];
  note?: string;
}

export interface Insight {
  id: string;
  kind: InsightKind;
  tone: InsightTone;
  text: string;
  basis: InsightBasis;
}

export interface InsightContext {
  month: MonthKey;
  today: ISODate;
  currency: CurrencyCode;
  categories: readonly Category[];
  budgets: readonly Budget[];
}

export const MIN_TRANSACTIONS_FOR_INSIGHTS = 3;

export type InsightsResult =
  | { status: 'insufficient'; reason: string }
  | { status: 'ok'; insights: Insight[] };

function signedChangeText(change: Change, currency: CurrencyCode): string {
  const dir = change.diff > 0 ? '增加' : '減少';
  const amount = formatMoney(Math.abs(change.diff), currency);
  const pct = change.pct === null ? '' : `（${change.diff > 0 ? '+' : '−'}${formatPercent(Math.abs(change.pct))}）`;
  return `${dir} ${amount}${pct}`;
}

const expenseLike = (t: Transaction) => t.type === 'expense' || t.type === 'refund';

export function generateInsights(transactions: readonly Transaction[], ctx: InsightContext): InsightsResult {
  const { month, today, currency, categories } = ctx;
  if (month > monthOf(today)) return { status: 'insufficient', reason: '這個月份尚未開始。' };

  const cmp = periodComparison(month, today);
  const current = inRange(transactions, cmp.current);
  const previous = inRange(transactions, cmp.previous);
  const catName = (id: string | null | undefined) => categories.find((c) => c.id === id)?.name ?? '未分類';

  if (current.length < MIN_TRANSACTIONS_FOR_INSIGHTS) {
    return { status: 'insufficient', reason: '目前資料不足，累積更多交易後即可查看消費趨勢。' };
  }

  const insights: Insight[] = [];
  const curTotals = computeTotals(current);
  const prevTotals = computeTotals(previous);
  const hasPrevious = previous.some(expenseLike) || previous.some((t) => t.type === 'income');
  const periodWord = cmp.partial ? '本月至今' : '本月';

  // 1. Total expense vs previous period.
  if (hasPrevious && (curTotals.expense !== 0 || prevTotals.expense !== 0)) {
    const change = compareValues(curTotals.expense, prevTotals.expense);
    const text =
      change.diff === 0
        ? `${periodWord}支出 ${formatMoney(change.current, currency)}，與${cmp.label}相同。`
        : `${periodWord}支出 ${formatMoney(change.current, currency)}，較${cmp.label}${signedChangeText(change, currency)}。`;
    insights.push({
      id: 'expense-change',
      kind: 'expense-change',
      tone: change.diff > 0 ? 'attention' : 'neutral',
      text,
      basis: {
        currentRange: cmp.current,
        previousRange: cmp.previous,
        comparisonLabel: cmp.label,
        partial: cmp.partial,
        change,
        formula: '總支出 = 支出合計 − 退款合計（不含轉帳）；差額 = 本期 − 比較期；百分比 = 差額 ÷ 比較期',
        transactionIds: current.filter(expenseLike).map((t) => t.id),
        previousTransactionIds: previous.filter(expenseLike).map((t) => t.id),
      },
    });
  }

  // 2. Category with the largest absolute increase.
  const curCats = categorySpending(current);
  const prevCats = categorySpending(previous);
  if (hasPrevious) {
    let best: { id: string; change: Change } | null = null;
    const ids = new Set([...curCats.map((c) => c.categoryId), ...prevCats.map((c) => c.categoryId)]);
    for (const id of ids) {
      const cur = curCats.find((c) => c.categoryId === id)?.net ?? 0;
      const prev = prevCats.find((c) => c.categoryId === id)?.net ?? 0;
      const change = compareValues(cur, prev);
      if (change.diff > 0 && (!best || change.diff > best.change.diff)) best = { id, change };
    }
    if (best) {
      const name = catName(best.id);
      const text =
        best.change.previous === 0
          ? `${periodWord}${name}支出為 ${formatMoney(best.change.current, currency)}；${cmp.label}沒有此分類支出。`
          : `${periodWord}${name}支出為 ${formatMoney(best.change.current, currency)}，較${cmp.label}${signedChangeText(best.change, currency)}。`;
      const id = best.id;
      insights.push({
        id: `category-change-${id}`,
        kind: 'category-change',
        tone: 'attention',
        text,
        basis: {
          currentRange: cmp.current,
          previousRange: cmp.previous,
          comparisonLabel: cmp.label,
          partial: cmp.partial,
          categoryId: id,
          change: best.change,
          formula: '分類支出 = 該分類支出 − 該分類退款；挑選金額增加最多的分類',
          transactionIds: current.filter((t) => expenseLike(t) && t.categoryId === id).map((t) => t.id),
          previousTransactionIds: previous.filter((t) => expenseLike(t) && t.categoryId === id).map((t) => t.id),
        },
      });
    }
  }

  // 3. Largest category share.
  const top = curCats.find((c) => c.share !== null);
  if (top && top.share !== null) {
    insights.push({
      id: `category-share-${top.categoryId}`,
      kind: 'category-share',
      tone: 'neutral',
      text: `${catName(top.categoryId)}是${periodWord}最大的支出分類，佔總支出的 ${formatPercent(top.share, 1)}（${formatMoney(top.net, currency)}）。`,
      basis: {
        currentRange: cmp.current,
        partial: cmp.partial,
        categoryId: top.categoryId,
        formula: '佔比 = 該分類淨支出 ÷ 所有淨支出為正的分類合計',
        transactionIds: current.filter((t) => expenseLike(t) && t.categoryId === top.categoryId).map((t) => t.id),
      },
    });
  }

  // 4. Budgets that need attention (whole month, not month-to-date).
  const fullMonth = monthRange(month);
  const monthTx = inRange(transactions, fullMonth);
  const monthCats = categorySpending(monthTx);
  const mb = budgetsForMonth(ctx.budgets, month);
  for (const [categoryId, budget] of mb.byCategory) {
    const spent = monthCats.find((c) => c.categoryId === categoryId)?.net ?? 0;
    const status = budgetStatus(budget.amount, spent);
    if (status.level === 'normal' || status.level === 'caution') continue;
    const name = catName(categoryId);
    const text =
      status.level === 'over'
        ? `${name}預算已超出 ${formatMoney(status.over, currency)}（已使用 ${status.percent}%）。`
        : `${name}預算已使用 ${status.percent}%，剩餘 ${formatMoney(status.remaining, currency)}。`;
    insights.push({
      id: `budget-${categoryId}`,
      kind: 'budget',
      tone: 'attention',
      text,
      basis: {
        currentRange: fullMonth,
        partial: cmp.partial,
        categoryId,
        formula: `使用率 = 分類淨支出 ${formatMoney(spent, currency)} ÷ 預算 ${formatMoney(budget.amount, currency)}`,
        transactionIds: monthTx.filter((t) => expenseLike(t) && t.categoryId === categoryId).map((t) => t.id),
      },
    });
  }

  // 5. Net result.
  insights.push({
    id: 'net',
    kind: 'net',
    tone: curTotals.net >= 0 ? 'positive' : 'attention',
    text:
      curTotals.savingsRate === null
        ? `${periodWord}淨結餘為 ${formatMoney(curTotals.net, currency)}（尚無收入，無法計算儲蓄率）。`
        : `${periodWord}淨結餘為 ${formatMoney(curTotals.net, currency)}，儲蓄率 ${formatPercent(curTotals.savingsRate)}。`,
    basis: {
      currentRange: cmp.current,
      partial: cmp.partial,
      formula: '淨結餘 = 收入 − 總支出；儲蓄率 = 淨結餘 ÷ 收入',
      transactionIds: current.filter((t) => t.type !== 'transfer').map((t) => t.id),
    },
  });

  // 6. Largest single expense.
  const largest = largestExpense(current);
  if (largest) {
    insights.push({
      id: `largest-${largest.id}`,
      kind: 'largest',
      tone: 'neutral',
      text: `${periodWord}單筆最高支出是「${largest.title}」${formatMoney(largest.amount, currency)}（${catName(largest.categoryId)}）。`,
      basis: {
        currentRange: cmp.current,
        partial: cmp.partial,
        categoryId: largest.categoryId,
        formula: '在期間內所有支出交易中取金額最大者',
        transactionIds: [largest.id],
      },
    });
  }

  // 7. Possible duplicates — a hint, never a verdict.
  for (const group of findPossibleDuplicates(monthTx)) {
    const first = group[0]!;
    insights.push({
      id: `dup-${first.id}`,
      kind: 'possible-duplicate',
      tone: 'attention',
      text: `${first.date} 有 ${group.length} 筆內容相同的「${first.title}」${formatMoney(first.amount, currency)}，請確認是否重複記錄。`,
      basis: {
        currentRange: fullMonth,
        partial: cmp.partial,
        formula: '同一天、同帳戶、同類型、同金額且名稱相同的交易',
        transactionIds: group.map((t) => t.id),
        note: '這只是提示：連續購買相同商品是正常情況，系統不會自動刪除任何交易。',
      },
    });
  }

  // 8. Unusually large expenses compared with the category's recent history.
  for (const u of findUnusualExpenses(transactions, monthTx)) {
    insights.push({
      id: `unusual-${u.transaction.id}`,
      kind: 'unusual-amount',
      tone: 'attention',
      text: `「${u.transaction.title}」${formatMoney(u.transaction.amount, currency)} 是${catName(u.transaction.categoryId)}近 90 天單筆中位數（${formatMoney(u.median, currency)}）的 ${u.multiple.toFixed(1)} 倍。`,
      basis: {
        currentRange: fullMonth,
        partial: cmp.partial,
        categoryId: u.transaction.categoryId,
        formula: `比較基準：同分類前 90 天 ${u.sampleSize} 筆支出的中位數`,
        transactionIds: [u.transaction.id],
        note: '金額偏高不代表消費不合理，僅供核對輸入是否正確。',
      },
    });
  }

  if (insights.length === 0) {
    return { status: 'insufficient', reason: '目前資料不足，累積更多交易後即可查看消費趨勢。' };
  }
  return { status: 'ok', insights };
}

/** Groups of ≥2 transactions sharing date, account, type, amount and normalized title. */
export function findPossibleDuplicates(transactions: readonly Transaction[]): Transaction[][] {
  const groups = new Map<string, Transaction[]>();
  for (const t of transactions) {
    const key = [t.date, t.accountId, t.type, t.amount, normalizeMerchant(t.title)].join('|');
    const g = groups.get(key);
    if (g) g.push(t);
    else groups.set(key, [t]);
  }
  return [...groups.values()].filter((g) => g.length >= 2);
}

export const UNUSUAL_MULTIPLE = 3;
export const UNUSUAL_MIN_SAMPLES = 5;

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : Math.round((s[mid - 1]! + s[mid]!) / 2);
}

export function findUnusualExpenses(
  all: readonly Transaction[],
  candidates: readonly Transaction[],
): { transaction: Transaction; median: number; multiple: number; sampleSize: number }[] {
  const out: { transaction: Transaction; median: number; multiple: number; sampleSize: number }[] = [];
  for (const t of candidates) {
    if (t.type !== 'expense' || !t.categoryId) continue;
    const from = addDays(t.date, -90);
    const history = all.filter(
      (h) => h.type === 'expense' && h.categoryId === t.categoryId && h.id !== t.id && h.date >= from && h.date < t.date,
    );
    if (history.length < UNUSUAL_MIN_SAMPLES) continue;
    const med = median(history.map((h) => h.amount));
    if (med > 0 && t.amount >= med * UNUSUAL_MULTIPLE) {
      out.push({ transaction: t, median: med, multiple: t.amount / med, sampleSize: history.length });
    }
  }
  return out.sort((a, b) => b.multiple - a.multiple).slice(0, 3);
}
