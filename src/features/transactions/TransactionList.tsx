import { SwipeRow } from './SwipeRow';
import { ArrowLeftRight } from 'lucide-react';
import { Amount, CategoryIcon } from '../../components/ui/misc';
import { formatShortDate } from '../../domain/dates';
import type { Account, Category, CurrencyCode, DateFormat, Transaction } from '../../domain/types';
import { ui } from '../../store/ui';
import styles from './TransactionList.module.css';

export function transactionMeta(t: Transaction, categoryById: Map<string, Category>, accountById: Map<string, Account>): string {
  const account = accountById.get(t.accountId)?.name ?? '未知帳戶';
  if (t.type === 'transfer') {
    const to = t.toAccountId ? (accountById.get(t.toAccountId)?.name ?? '未知帳戶') : '未知帳戶';
    return `${account} → ${to}`;
  }
  const category = t.categoryId ? (categoryById.get(t.categoryId)?.name ?? '未分類') : '未分類';
  return `${category} · ${account}`;
}

export function TransactionGlyph({ t, categoryById, size = 32 }: { t: Transaction; categoryById: Map<string, Category>; size?: number }) {
  if (t.type === 'transfer') {
    return (
      <span className={styles.typeIcon} style={{ width: size, height: size }} aria-hidden="true">
        <ArrowLeftRight size={Math.round(size * 0.5)} />
      </span>
    );
  }
  const c = t.categoryId ? categoryById.get(t.categoryId) : undefined;
  return <CategoryIcon icon={c?.icon ?? 'Shapes'} colorSlot={c?.colorSlot ?? -1} size={size} soft />;
}

/** Compact, clickable transaction rows (Overview "recent", mobile transaction list). */
export function TransactionList({
  transactions,
  categoryById,
  accountById,
  currency,
  dateFormat,
  ariaLabel,
  onDelete,
}: {
  transactions: readonly Transaction[];
  categoryById: Map<string, Category>;
  accountById: Map<string, Account>;
  currency: CurrencyCode;
  dateFormat: DateFormat;
  ariaLabel: string;
  onDelete?: (t: Transaction) => void;
}) {
  return (
    <ul className={styles.list} aria-label={ariaLabel}>
      {transactions.map((t) => (
        <SwipeRow key={t.id} title={t.title}
          onEdit={() => ui.openTransactionForm({ mode: 'edit', id: t.id })}
          onDelete={onDelete ? () => onDelete(t) : undefined}>
            <TransactionGlyph t={t} categoryById={categoryById} />
            <span className={styles.main}>
              <span className={styles.title}>
                <span className={styles.titleText}>{t.title}</span>
                {t.isDemo && <span className={styles.demoTag}>範例</span>}
              </span>
              <span className={styles.meta}>{transactionMeta(t, categoryById, accountById)}</span>
            </span>
            <span className={styles.right}>
              <Amount amount={t.amount} type={t.type} currency={currency} />
              <span className={styles.date}>{formatShortDate(t.date, dateFormat)}</span>
            </span>
        </SwipeRow>
      ))}
    </ul>
  );
}
