import type { Account, AppData, Category, Settings } from '../domain/types';

export const SCHEMA_VERSION = 1;

/** The fallback expense category: cannot be deleted; transactions of deleted categories move here. */
export const OTHER_EXPENSE_ID = 'cat_other';
export const OTHER_INCOME_ID = 'cat_income_other';

type CategorySeed = Pick<Category, 'id' | 'name' | 'kind' | 'colorSlot' | 'icon'> & { isSystem?: boolean };

// Color slots index the categorical palette in styles/tokens.css (--cat-0 … --cat-8, --cat-other).
// Slot order follows the validated palette order; colors follow the category, never its rank.
const CATEGORY_SEEDS: CategorySeed[] = [
  { id: 'cat_food', name: '餐飲', kind: 'expense', colorSlot: 1, icon: 'Utensils' },
  { id: 'cat_transport', name: '交通', kind: 'expense', colorSlot: 0, icon: 'TramFront' },
  { id: 'cat_shopping', name: '購物', kind: 'expense', colorSlot: 4, icon: 'ShoppingBag' },
  { id: 'cat_housing', name: '居住', kind: 'expense', colorSlot: 6, icon: 'House' },
  { id: 'cat_entertainment', name: '娛樂', kind: 'expense', colorSlot: 7, icon: 'Clapperboard' },
  { id: 'cat_household', name: '生活用品', kind: 'expense', colorSlot: 2, icon: 'Package' },
  { id: 'cat_education', name: '教育', kind: 'expense', colorSlot: 3, icon: 'GraduationCap' },
  { id: 'cat_medical', name: '醫療', kind: 'expense', colorSlot: 5, icon: 'Stethoscope' },
  { id: 'cat_subscription', name: '訂閱服務', kind: 'expense', colorSlot: 8, icon: 'Repeat' },
  { id: OTHER_EXPENSE_ID, name: '其他', kind: 'expense', colorSlot: -1, icon: 'Shapes', isSystem: true },
  { id: 'cat_salary', name: '薪資', kind: 'income', colorSlot: 5, icon: 'Briefcase' },
  { id: 'cat_bonus', name: '獎金', kind: 'income', colorSlot: 0, icon: 'Gift' },
  { id: 'cat_side', name: '副業收入', kind: 'income', colorSlot: 2, icon: 'Laptop' },
  { id: 'cat_investment', name: '投資收益', kind: 'income', colorSlot: 6, icon: 'TrendingUp' },
  { id: OTHER_INCOME_ID, name: '其他收入', kind: 'income', colorSlot: -1, icon: 'Coins', isSystem: true },
];

export function defaultCategories(): Category[] {
  return CATEGORY_SEEDS.map((c) => ({ ...c, isSystem: c.isSystem ?? false, isDemo: false }));
}

export function defaultAccounts(): Account[] {
  return [
    { id: 'acc_cash', name: '現金', type: 'cash', openingBalance: 0, archived: false, isDemo: false },
    { id: 'acc_bank', name: '銀行帳戶', type: 'bank', openingBalance: 0, archived: false, isDemo: false },
  ];
}

export function defaultSettings(): Settings {
  return {
    currency: 'TWD',
    locale: 'zh-TW',
    theme: 'light',
    motion: 'system',
    dateFormat: 'YYYY/MM/DD',
    onboarded: false,
  };
}

export function emptyAppData(): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    transactions: [],
    categories: defaultCategories(),
    accounts: defaultAccounts(),
    budgets: [],
    goals: [],
    settings: defaultSettings(),
    activity: [],
  };
}

export const ACCOUNT_TYPE_LABEL: Record<Account['type'], string> = {
  cash: '現金',
  bank: '銀行帳戶',
  credit: '信用卡',
  savings: '儲蓄帳戶',
  ewallet: '電子支付',
};

export const TRANSACTION_TYPE_LABEL = {
  income: '收入',
  expense: '支出',
  refund: '退款',
  transfer: '轉帳',
} as const;
