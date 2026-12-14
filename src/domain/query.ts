import type { Account, Category, ISODate, Transaction, TransactionType } from './types';

export interface TransactionFilter {
  text: string;
  types: TransactionType[];
  categoryIds: string[];
  accountIds: string[];
  start: ISODate | null;
  end: ISODate | null;
  /** Minor units, inclusive. */
  minAmount: number | null;
  maxAmount: number | null;
}

export const EMPTY_FILTER: TransactionFilter = {
  text: '',
  types: [],
  categoryIds: [],
  accountIds: [],
  start: null,
  end: null,
  minAmount: null,
  maxAmount: null,
};

export type SortKey = 'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc' | 'title-asc';

export const SORT_LABELS: Record<SortKey, string> = {
  'date-desc': '日期（最新）',
  'date-asc': '日期（最舊）',
  'amount-desc': '金額（最高）',
  'amount-asc': '金額（最低）',
  'title-asc': '名稱（A–Z）',
};

export function normalizeSearch(text: string): string {
  return text
    .replace(/[！-～]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .toLowerCase()
    .trim();
}

export function isFilterActive(f: TransactionFilter): boolean {
  return (
    f.text.trim() !== '' ||
    f.types.length > 0 ||
    f.categoryIds.length > 0 ||
    f.accountIds.length > 0 ||
    f.start !== null ||
    f.end !== null ||
    f.minAmount !== null ||
    f.maxAmount !== null
  );
}

export function filterTransactions(
  transactions: readonly Transaction[],
  filter: TransactionFilter,
  lookup: { categories: readonly Category[]; accounts: readonly Account[] },
): Transaction[] {
  const needle = normalizeSearch(filter.text);
  const catNames = new Map(lookup.categories.map((c) => [c.id, normalizeSearch(c.name)]));
  const accNames = new Map(lookup.accounts.map((a) => [a.id, normalizeSearch(a.name)]));
  const types = new Set(filter.types);
  const cats = new Set(filter.categoryIds);
  const accs = new Set(filter.accountIds);
  return transactions.filter((t) => {
    if (types.size && !types.has(t.type)) return false;
    if (cats.size && !(t.categoryId && cats.has(t.categoryId))) return false;
    if (accs.size && !accs.has(t.accountId) && !(t.toAccountId && accs.has(t.toAccountId))) return false;
    if (filter.start && t.date < filter.start) return false;
    if (filter.end && t.date > filter.end) return false;
    if (filter.minAmount !== null && t.amount < filter.minAmount) return false;
    if (filter.maxAmount !== null && t.amount > filter.maxAmount) return false;
    if (needle) {
      const haystack = [
        normalizeSearch(t.title),
        normalizeSearch(t.note),
        t.categoryId ? (catNames.get(t.categoryId) ?? '') : '',
        accNames.get(t.accountId) ?? '',
        t.toAccountId ? (accNames.get(t.toAccountId) ?? '') : '',
        ...t.tags.map(normalizeSearch),
      ];
      if (!haystack.some((h) => h.includes(needle))) return false;
    }
    return true;
  });
}

const collator = new Intl.Collator('zh-TW', { numeric: true, sensitivity: 'base' });

export function sortTransactions(transactions: readonly Transaction[], key: SortKey): Transaction[] {
  const list = [...transactions];
  // createdAt is the tie-breaker so ordering is stable and deterministic.
  const byDateDesc = (a: Transaction, b: Transaction) =>
    a.date < b.date ? 1 : a.date > b.date ? -1 : a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0;
  switch (key) {
    case 'date-desc':
      return list.sort(byDateDesc);
    case 'date-asc':
      return list.sort((a, b) => -byDateDesc(a, b));
    case 'amount-desc':
      return list.sort((a, b) => b.amount - a.amount || byDateDesc(a, b));
    case 'amount-asc':
      return list.sort((a, b) => a.amount - b.amount || byDateDesc(a, b));
    case 'title-asc':
      return list.sort((a, b) => collator.compare(a.title, b.title) || byDateDesc(a, b));
  }
}
