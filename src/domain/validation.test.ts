import { describe, expect, it } from 'vitest';
import { defaultAccounts, defaultCategories } from '../data/defaults';
import { tx } from '../test/factories';
import { parseTags, validateTransactionDraft, type TransactionDraft } from './validation';

const base: TransactionDraft = {
  type: 'expense',
  title: '午餐',
  amountText: '120',
  categoryId: 'cat_food',
  accountId: 'acc_cash',
  toAccountId: '',
  date: '2026-12-14',
  note: '',
  tagsText: '',
  refundOf: '',
};
const original = tx({ id: 'orig', type: 'expense', amount: 1_000, categoryId: 'cat_food' });
const ctx = { currency: 'TWD' as const, categories: defaultCategories(), accounts: defaultAccounts(), transactions: [original] };

describe('validateTransactionDraft', () => {
  it('accepts a valid expense', () => {
    const r = validateTransactionDraft(base, ctx);
    expect(r.ok && r.value).toMatchObject({ amount: 120, categoryId: 'cat_food', toAccountId: null });
  });

  it('rejects empty title, zero / negative / malformed amounts and invalid dates', () => {
    const r = validateTransactionDraft({ ...base, title: '  ', amountText: '0', date: '2026-02-30' }, ctx);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.title).toBeDefined();
    expect(r.errors.amountText).toBe('金額必須大於零');
    expect(r.errors.date).toBeDefined();
    const neg = validateTransactionDraft({ ...base, amountText: '-5' }, ctx);
    expect(!neg.ok && neg.errors.amountText).toBe('金額必須大於零');
  });

  it('requires the category kind to match the type', () => {
    const r = validateTransactionDraft({ ...base, type: 'income', categoryId: 'cat_food' }, ctx);
    expect(!r.ok && r.errors.categoryId).toBe('收入需使用收入分類');
  });

  it('transfers need two different existing accounts and no category', () => {
    const same = validateTransactionDraft({ ...base, type: 'transfer', toAccountId: 'acc_cash' }, ctx);
    expect(!same.ok && same.errors.toAccountId).toBe('轉出與轉入帳戶不能相同');
    const ok = validateTransactionDraft({ ...base, type: 'transfer', toAccountId: 'acc_bank' }, ctx);
    expect(ok.ok && ok.value.categoryId).toBeNull();
  });

  it('a linked refund cannot exceed what is left to refund and must use the same category', () => {
    const tooMuch = validateTransactionDraft({ ...base, type: 'refund', refundOf: 'orig', amountText: '1001' }, ctx);
    expect(!tooMuch.ok && tooMuch.errors.amountText).toContain('$1,000');
    const partial = validateTransactionDraft({ ...base, type: 'refund', refundOf: 'orig', amountText: '300' }, ctx);
    expect(partial.ok).toBe(true);
    const withPrev = { ...ctx, transactions: [original, tx({ id: 'r1', type: 'refund', amount: 800, refundOf: 'orig' })] };
    const second = validateTransactionDraft({ ...base, type: 'refund', refundOf: 'orig', amountText: '300' }, withPrev);
    expect(!second.ok && second.errors.amountText).toContain('$200');
    // Editing r1 itself must not count r1 twice.
    const editing = validateTransactionDraft({ ...base, type: 'refund', refundOf: 'orig', amountText: '1000' }, { ...withPrev, editingId: 'r1' });
    expect(editing.ok).toBe(true);
    const wrongCat = validateTransactionDraft({ ...base, type: 'refund', refundOf: 'orig', categoryId: 'cat_transport', amountText: '10' }, ctx);
    expect(!wrongCat.ok && wrongCat.errors.categoryId).toBe('退款分類需與原始支出相同');
  });
});

describe('parseTags', () => {
  it('splits on commas / spaces / #, trims and de-duplicates case-insensitively', () => {
    expect(parseTags('旅行, #出差  Work work、家庭')).toEqual(['旅行', '出差', 'Work', '家庭']);
  });
});

describe('linked expense integrity in both directions', () => {
  const refund = tx({ type: 'refund', amount: 700, refundOf: original.id, date: '2026-12-14' });
  const edit = { ...ctx, editingId: original.id, transactions: [original, refund] };
  const purchase = { ...base, date: original.date, amountText: '1000' };
  it('rejects a reduction below the linked amount, a category switch or a later purchase date', () => {
    expect(validateTransactionDraft({ ...purchase, amountText: '699' }, edit).ok).toBe(false);
    expect(validateTransactionDraft({ ...purchase, categoryId: 'cat_transport' }, edit).ok).toBe(false);
    expect(validateTransactionDraft({ ...purchase, date: '2026-12-15' }, edit).ok).toBe(false);
    expect(validateTransactionDraft({ ...purchase, amountText: '700' }, edit).ok).toBe(true);
  });
  it('prevents self-links and predating but permits a next-month refund', () => {
    const returned = { ...base, type: 'refund' as const, refundOf: original.id };
    expect(validateTransactionDraft(returned, { ...ctx, editingId: original.id }).ok).toBe(false);
    expect(validateTransactionDraft({ ...returned, date: '2026-12-09' }, ctx).ok).toBe(false);
    expect(validateTransactionDraft({ ...returned, date: '2027-01-01' }, ctx).ok).toBe(true);
  });
});
