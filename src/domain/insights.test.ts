import { describe, expect, it } from 'vitest';
import { defaultCategories } from '../data/defaults';
import { tx } from '../test/factories';
import { findPossibleDuplicates, findUnusualExpenses, generateInsights } from './insights';
import type { Budget } from './types';

const categories = defaultCategories();
const ctx = { month: '2026-11', today: '2026-12-14', currency: 'TWD' as const, categories, budgets: [] as Budget[] };

describe('generateInsights', () => {
  it('reports insufficient data instead of inventing conclusions', () => {
    const r = generateInsights([tx({ type: 'expense', amount: 100, date: '2026-11-02' })], ctx);
    expect(r.status).toBe('insufficient');
  });

  it('builds traceable, factual statements for a full month', () => {
    const list = [
      tx({ id: 'p1', type: 'expense', amount: 5_400, categoryId: 'cat_food', date: '2026-10-05' }),
      tx({ id: 'p2', type: 'income', amount: 40_000, categoryId: 'cat_salary', date: '2026-10-05' }),
      tx({ id: 'c1', type: 'expense', amount: 6_200, categoryId: 'cat_food', date: '2026-11-05' }),
      tx({ id: 'c2', type: 'expense', amount: 1_000, categoryId: 'cat_transport', date: '2026-11-06' }),
      tx({ id: 'c3', type: 'income', amount: 40_000, categoryId: 'cat_salary', date: '2026-11-05' }),
      tx({ id: 'c4', type: 'transfer', amount: 5_000, date: '2026-11-07' }),
    ];
    const r = generateInsights(list, ctx);
    expect(r.status).toBe('ok');
    if (r.status !== 'ok') return;
    const byKind = Object.fromEntries(r.insights.map((i) => [i.kind, i]));
    expect(byKind['expense-change']?.text).toBe('本月支出 $7,200，較上月增加 $1,800（+33%）。');
    expect(byKind['expense-change']?.basis.transactionIds.sort()).toEqual(['c1', 'c2']);
    expect(byKind['expense-change']?.basis.previousTransactionIds).toEqual(['p1']);
    expect(byKind['category-change']?.text).toBe('本月交通支出為 $1,000；上月沒有此分類支出。');
    expect(byKind['category-share']?.text).toContain('餐飲是本月最大的支出分類');
    expect(byKind['net']?.text).toBe('本月淨結餘為 $32,800，儲蓄率 82%。');
    expect(byKind['net']?.basis.transactionIds).not.toContain('c4');
  });

  it('uses a month-to-date comparison for the month in progress', () => {
    const list = [
      tx({ type: 'expense', amount: 100, date: '2026-11-03' }),
      tx({ type: 'expense', amount: 9_000, date: '2026-11-25' }),
      tx({ type: 'expense', amount: 200, date: '2026-12-02' }),
      tx({ type: 'expense', amount: 300, date: '2026-12-10' }),
      tx({ type: 'expense', amount: 400, date: '2026-12-12' }),
    ];
    const r = generateInsights(list, { ...ctx, month: '2026-12' });
    if (r.status !== 'ok') throw new Error('expected insights');
    const change = r.insights.find((i) => i.kind === 'expense-change');
    expect(change?.basis.partial).toBe(true);
    expect(change?.basis.change).toMatchObject({ current: 900, previous: 100 });
    expect(change?.text).toContain('本月至今');
    expect(change?.text).toContain('上月同期（1–14 日）');
  });

  it('flags over-budget categories with the over amount', () => {
    const budgets: Budget[] = [{ id: 'b', month: '2026-11', categoryId: 'cat_entertainment', amount: 3_000, isDemo: false }];
    const list = [
      tx({ type: 'expense', amount: 3_200, categoryId: 'cat_entertainment', date: '2026-11-03' }),
      tx({ type: 'expense', amount: 10, date: '2026-11-04' }),
      tx({ type: 'expense', amount: 10, date: '2026-11-05' }),
    ];
    const r = generateInsights(list, { ...ctx, budgets });
    if (r.status !== 'ok') throw new Error('expected insights');
    expect(r.insights.find((i) => i.kind === 'budget')?.text).toBe('娛樂預算已超出 $200（已使用 107%）。');
  });
});

describe('anomaly hints', () => {
  it('groups identical same-day records as possible duplicates', () => {
    const groups = findPossibleDuplicates([
      tx({ type: 'expense', amount: 65, title: '咖啡', date: '2026-12-01' }),
      tx({ type: 'expense', amount: 65, title: '咖啡 ', date: '2026-12-01' }),
      tx({ type: 'expense', amount: 65, title: '咖啡', date: '2026-12-02' }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toHaveLength(2);
  });

  it('flags an expense ≥ 3× the category median of the previous 90 days with ≥ 5 samples', () => {
    const history = [100, 120, 90, 110, 100].map((amount, i) => tx({ type: 'expense', amount, date: `2026-11-0${i + 1}` }));
    const big = tx({ type: 'expense', amount: 400, date: '2026-12-05' });
    const small = tx({ type: 'expense', amount: 250, date: '2026-12-06' });
    const out = findUnusualExpenses([...history, big, small], [big, small]);
    expect(out.map((o) => o.transaction.id)).toEqual([big.id]);
    expect(out[0]?.median).toBe(100);
  });
});
