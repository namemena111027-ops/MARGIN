import { isValidISODate } from './dates';
import { formatMoney, parseAmount } from './money';
import type { Account, Category, CurrencyCode, ISODate, Transaction, TransactionType } from './types';

export const TITLE_MAX = 80;
export const NOTE_MAX = 500;
export const TAGS_MAX = 10;

export interface TransactionDraft {
  type: TransactionType;
  title: string;
  amountText: string;
  categoryId: string;
  accountId: string;
  toAccountId: string;
  date: ISODate;
  note: string;
  tagsText: string;
  refundOf: string;
}

export type DraftField = keyof TransactionDraft;

export type TransactionInput = Pick<
  Transaction,
  'type' | 'title' | 'amount' | 'categoryId' | 'accountId' | 'toAccountId' | 'date' | 'note' | 'tags' | 'refundOf'
>;

export type ValidationResult =
  | { ok: true; value: TransactionInput }
  | { ok: false; errors: Partial<Record<DraftField, string>> };

export function parseTags(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[,，、#\s]+/)) {
    const tag = raw.trim().slice(0, 24);
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    out.push(tag);
  }
  return out;
}

export function categoryKindFor(type: TransactionType): 'income' | 'expense' | null {
  if (type === 'income') return 'income';
  if (type === 'expense' || type === 'refund') return 'expense';
  return null;
}

/** Sum of refunds already linked to an expense, optionally excluding one refund (when editing it). */
export function refundedAmount(transactions: readonly Transaction[], expenseId: string, excludeId?: string): number {
  let sum = 0;
  for (const t of transactions) {
    if (t.type === 'refund' && t.refundOf === expenseId && t.id !== excludeId) sum += t.amount;
  }
  return sum;
}

export function validateTransactionDraft(
  draft: TransactionDraft,
  ctx: {
    currency: CurrencyCode;
    categories: readonly Category[];
    accounts: readonly Account[];
    transactions: readonly Transaction[];
    editingId?: string;
  },
): ValidationResult {
  const errors: Partial<Record<DraftField, string>> = {};
  const title = draft.title.trim();
  if (!title) errors.title = '請輸入交易名稱';
  else if (title.length > TITLE_MAX) errors.title = `名稱最多 ${TITLE_MAX} 個字`;

  const amount = parseAmount(draft.amountText, ctx.currency);
  if (!amount.ok) errors.amountText = amount.error;
  else if (amount.value <= 0) errors.amountText = '金額必須大於零';

  if (!isValidISODate(draft.date)) errors.date = '請選擇有效的日期';

  const kind = categoryKindFor(draft.type);
  let categoryId: string | null = null;
  if (kind) {
    const cat = ctx.categories.find((c) => c.id === draft.categoryId);
    if (!cat) errors.categoryId = '請選擇分類';
    else if (cat.kind !== kind) errors.categoryId = kind === 'income' ? '收入需使用收入分類' : '支出與退款需使用支出分類';
    else categoryId = cat.id;
  }

  const account = ctx.accounts.find((a) => a.id === draft.accountId);
  if (!account) errors.accountId = '請選擇帳戶';

  let toAccountId: string | null = null;
  if (draft.type === 'transfer') {
    const to = ctx.accounts.find((a) => a.id === draft.toAccountId);
    if (!to) errors.toAccountId = '請選擇轉入帳戶';
    else if (to.id === draft.accountId) errors.toAccountId = '轉出與轉入帳戶不能相同';
    else toAccountId = to.id;
  }

  let refundOf: string | null = null;
  if (draft.type === 'refund' && draft.refundOf) {
    const original = ctx.transactions.find((t) => t.id === draft.refundOf);
    if (!original || original.type !== 'expense' || original.id === ctx.editingId) {
      errors.refundOf = '找不到原始支出，請重新選擇或留空';
    } else {
      refundOf = original.id;
      if (!errors.date && draft.date < original.date) errors.date = '退款日期不能早於原始支出';
      if (amount.ok && amount.value > 0) {
        const already = refundedAmount(ctx.transactions, original.id, ctx.editingId);
        const maxRefund = original.amount - already;
        if (amount.value > maxRefund) {
          errors.amountText = `退款不能超過原始支出尚未退款的金額 ${formatMoney(Math.max(maxRefund, 0), ctx.currency)}`;
        }
      }
      if (!errors.categoryId && categoryId !== original.categoryId) {
        errors.categoryId = '退款分類需與原始支出相同';
      }
    }
  }

  // Validate the purchase as well as the return. Otherwise a later edit
  // could retroactively invalidate a previously correct refund.
  if (ctx.editingId) {
    const returns = ctx.transactions.filter((t) => t.type === 'refund' && t.refundOf === ctx.editingId);
    if (returns.length && draft.type !== 'expense') {
      errors.title = '這筆支出已有退款，請先編輯退款解除關聯，再變更交易類型';
    } else if (returns.length) {
      const refunded = returns.reduce((sum, t) => sum + t.amount, 0);
      if (amount.ok && amount.value < refunded) errors.amountText = '金額不能低於已退款的 ' + formatMoney(refunded, ctx.currency);
      if (returns.some((t) => t.categoryId !== categoryId)) errors.categoryId = '已有關聯退款，請先解除關聯再更換分類';
      if (!errors.date && returns.some((t) => t.date < draft.date)) errors.date = '支出日期不能晚於已關聯的退款';
    }
  }

  if (draft.note.length > NOTE_MAX) errors.note = `備註最多 ${NOTE_MAX} 個字`;
  const tags = parseTags(draft.tagsText);
  if (tags.length > TAGS_MAX) errors.tagsText = `標籤最多 ${TAGS_MAX} 個`;

  if (Object.keys(errors).length > 0 || !amount.ok) return { ok: false, errors };
  return {
    ok: true,
    value: {
      type: draft.type,
      title,
      amount: amount.value,
      categoryId,
      accountId: draft.accountId,
      toAccountId,
      date: draft.date,
      note: draft.note.trim(),
      tags,
      refundOf,
    },
  };
}
