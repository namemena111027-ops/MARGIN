/**
 * MARGIN data model (schema version 1).
 *
 * Money is always stored as an integer number of *minor units* of the dataset's
 * base currency (see `money.ts`). For TWD the minor unit is 1 dollar, so
 * NT$1,250 is stored as 1250. Formatting happens only at display time.
 *
 * Dates of transactions are plain local calendar dates ("YYYY-MM-DD") so a
 * transaction can never drift into another month because of UTC conversion.
 */

export type ISODate = string; // YYYY-MM-DD (local calendar date)
export type MonthKey = string; // YYYY-MM
export type Timestamp = string; // ISO 8601 instant, e.g. 2026-12-14T09:30:00.000Z

/**
 * - income   : money earned. Counts toward income.
 * - expense  : money spent. Counts toward expenses (also when paid by credit card).
 * - refund   : money returned for an expense. Offsets expenses of its category
 *              in the month the refund happens. Never counted as income.
 * - transfer : money moving between two of the user's own accounts
 *              (incl. credit-card bill payments and moving money to savings).
 *              Never counted as income or expense.
 */
export type TransactionType = 'income' | 'expense' | 'refund' | 'transfer';

export interface Transaction {
  id: string;
  type: TransactionType;
  title: string;
  /** Positive integer, minor units. The type decides the direction. */
  amount: number;
  /** Required for income / expense / refund (refund uses an expense category). null for transfers. */
  categoryId: string | null;
  /** The account the money leaves (expense, transfer) or enters (income, refund). */
  accountId: string;
  /** Destination account, transfers only. */
  toAccountId: string | null;
  /** Optional link from a refund to the expense it refunds. */
  refundOf: string | null;
  date: ISODate;
  note: string;
  tags: string[];
  /** True for records created by the demo data generator. */
  isDemo: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type CategoryKind = 'expense' | 'income';

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  /** Index into the categorical palette (0-7) or -1 for the neutral "other" color. */
  colorSlot: number;
  /** Name of a lucide icon from the curated set in `components/CategoryIcon`. */
  icon: string;
  /** System categories (the fallback "其他") cannot be deleted. */
  isSystem: boolean;
  isDemo: boolean;
}

export type AccountType = 'cash' | 'bank' | 'credit' | 'savings' | 'ewallet';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  /**
   * Balance before the first recorded transaction, minor units.
   * The current balance is always derived: opening + income + refunds − expenses ± transfers.
   * Credit-card accounts usually start at 0 and go negative (= amount owed).
   */
  openingBalance: number;
  archived: boolean;
  isDemo: boolean;
}

export interface Budget {
  id: string;
  month: MonthKey;
  /** null = the overall monthly budget. */
  categoryId: string | null;
  amount: number;
  isDemo: boolean;
}

export interface GoalEntry {
  id: string;
  date: ISODate;
  /** Positive = saved more, negative = withdrawn. */
  amount: number;
  note: string;
}

export interface Goal {
  id: string;
  title: string;
  targetAmount: number;
  /** Derived from `entries` but stored for quick reads; always kept equal to their sum. */
  currentAmount: number;
  targetDate: ISODate | null;
  note: string;
  completedAt: Timestamp | null;
  entries: GoalEntry[];
  isDemo: boolean;
  createdAt: Timestamp;
}

export type ThemePreference = 'light' | 'dark' | 'system';
export type MotionPreference = 'system' | 'reduce';
export type DateFormat = 'YYYY/MM/DD' | 'YYYY-MM-DD' | 'MM/DD/YYYY';

export interface Settings {
  currency: CurrencyCode;
  locale: 'zh-TW';
  theme: ThemePreference;
  motion: MotionPreference;
  dateFormat: DateFormat;
  onboarded: boolean;
}

export type CurrencyCode = 'TWD' | 'USD' | 'JPY' | 'EUR' | 'HKD';

export type ActivityAction =
  | 'transaction.create'
  | 'transaction.update'
  | 'transaction.delete'
  | 'transaction.restore'
  | 'transaction.import'
  | 'budget.set'
  | 'budget.delete'
  | 'budget.copy'
  | 'goal.create'
  | 'goal.update'
  | 'goal.delete'
  | 'goal.entry'
  | 'category.create'
  | 'category.update'
  | 'category.delete'
  | 'account.create'
  | 'account.update'
  | 'account.delete'
  | 'settings.update'
  | 'data.demo.load'
  | 'data.demo.clear'
  | 'data.restore'
  | 'data.reset';

export interface ActivityEntry {
  id: string;
  at: Timestamp;
  action: ActivityAction;
  summary: string;
}

export interface AppData {
  schemaVersion: number;
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  budgets: Budget[];
  goals: Goal[];
  settings: Settings;
  activity: ActivityEntry[];
}

/** A closed date range of local calendar dates. */
export interface DateRange {
  start: ISODate;
  end: ISODate;
}
