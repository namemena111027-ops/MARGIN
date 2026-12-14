import type { Transaction } from '../domain/types';

let seq = 0;

/** Builds a valid transaction for tests; override any field. */
export function tx(partial: Partial<Transaction> & Pick<Transaction, 'type' | 'amount'>): Transaction {
  seq += 1;
  const isCategorized = partial.type !== 'transfer';
  return {
    id: `t${seq}`,
    title: `交易 ${seq}`,
    categoryId: isCategorized ? (partial.type === 'income' ? 'cat_salary' : 'cat_food') : null,
    accountId: 'acc_bank',
    toAccountId: partial.type === 'transfer' ? 'acc_cash' : null,
    refundOf: null,
    date: '2026-12-10',
    note: '',
    tags: [],
    isDemo: false,
    createdAt: `2026-12-10T00:00:${String(seq % 60).padStart(2, '0')}.000Z`,
    updatedAt: `2026-12-10T00:00:${String(seq % 60).padStart(2, '0')}.000Z`,
    ...partial,
  };
}
