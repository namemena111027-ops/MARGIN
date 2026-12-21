import type { Account, Category, CategoryKind, Transaction } from './types';

/** Keep only the newest price per title, category and account. A repeat is
 * always a draft and never imports the source date, tags or notes. */
export function recentEntries(kind: CategoryKind, today: string, rows: readonly Transaction[], accounts: readonly Account[], categories: readonly Category[]) {
  const active = new Set(accounts.filter(a => !a.archived).map(a => a.id));
  const allowed = new Set(categories.filter(c => c.kind === kind).map(c => c.id));
  const newest = new Map<string, Transaction>();
  for (const t of rows) {
    if (t.type !== kind || t.isDemo || t.date > today || !t.categoryId ||
        !active.has(t.accountId) || !allowed.has(t.categoryId)) continue;
    const key = JSON.stringify([t.title, t.categoryId, t.accountId]);
    const prev = newest.get(key);
    if (!prev || t.date > prev.date || (t.date === prev.date && t.createdAt > prev.createdAt)) newest.set(key, t);
  }
  return Array.from(newest.values()).sort((a,b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).slice(0,3);
}

export const amountsTwd: Record<string, number[]> = {
  早餐: [35, 50, 65, 80], 午餐: [80, 100, 120, 150], 晚餐: [100, 120, 150, 200],
  咖啡: [45, 55, 65, 80], 捷運: [20, 25, 30, 40], 購物: [100, 200, 500, 1000],
};
