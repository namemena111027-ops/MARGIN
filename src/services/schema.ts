import { OTHER_EXPENSE_ID, OTHER_INCOME_ID, SCHEMA_VERSION, defaultAccounts, defaultCategories, defaultSettings } from '../data/defaults';
import { isValidISODate, isValidMonthKey } from '../domain/dates';
import { CURRENCY_CODES, MAX_AMOUNT_MINOR } from '../domain/money';
import type {
  Account,
  AccountType,
  ActivityEntry,
  AppData,
  Budget,
  Category,
  Goal,
  GoalEntry,
  Settings,
  Transaction,
  TransactionType,
} from '../domain/types';

/**
 * Structural validation of untrusted data (localStorage contents and backup
 * files). Hard problems (wrong shapes, invalid amounts/dates) reject the whole
 * document. Dangling references are repaired with a warning, so one bad link
 * cannot make an otherwise valid backup unusable.
 */

export type ValidateResult = { ok: true; data: AppData; warnings: string[] } | { ok: false; errors: string[] };

const TX_TYPES: TransactionType[] = ['income', 'expense', 'refund', 'transfer'];
const ACCOUNT_TYPES: AccountType[] = ['cash', 'bank', 'credit', 'savings', 'ewallet'];
const MAX_ERRORS = 20;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, max = 500): string => (typeof v === 'string' ? v.slice(0, max) : '');
const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 64;
const isAmount = (v: unknown, allowNegative = false): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && Math.abs(v) <= MAX_AMOUNT_MINOR && (allowNegative || v >= 0);
const isTimestamp = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));

export function validateAppData(input: unknown): ValidateResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const fail = (msg: string) => {
    if (errors.length < MAX_ERRORS) errors.push(msg);
  };

  if (!isObj(input)) return { ok: false, errors: ['資料格式不正確：不是 JSON 物件'] };
  if (input.schemaVersion !== SCHEMA_VERSION) {
    return { ok: false, errors: [`不支援的資料版本：${String(input.schemaVersion)}`] };
  }
  for (const key of ['transactions', 'categories', 'accounts', 'budgets', 'goals'] as const) {
    if (!Array.isArray(input[key])) fail(`缺少 ${key} 清單`);
  }
  if (errors.length) return { ok: false, errors };

  // Categories
  const categories: Category[] = [];
  const catIds = new Set<string>();
  (input.categories as unknown[]).forEach((c, i) => {
    if (!isObj(c) || !isId(c.id) || (c.kind !== 'income' && c.kind !== 'expense') || !str(c.name, 40).trim()) {
      fail(`分類第 ${i + 1} 筆格式不正確`);
      return;
    }
    if (catIds.has(c.id)) {
      fail(`分類 ID 重複：${c.id}`);
      return;
    }
    catIds.add(c.id);
    const slot = typeof c.colorSlot === 'number' && Number.isInteger(c.colorSlot) && c.colorSlot >= -1 && c.colorSlot <= 8 ? c.colorSlot : -1;
    categories.push({
      id: c.id,
      name: str(c.name, 40).trim(),
      kind: c.kind,
      colorSlot: slot,
      icon: str(c.icon, 40) || 'Shapes',
      isSystem: c.isSystem === true,
      isDemo: c.isDemo === true,
    });
  });
  // The two system fallback categories must always exist.
  for (const sys of defaultCategories().filter((c) => c.isSystem)) {
    if (!catIds.has(sys.id)) {
      categories.push(sys);
      catIds.add(sys.id);
      warnings.push(`已補回系統分類「${sys.name}」`);
    }
  }
  const catKind = new Map(categories.map((c) => [c.id, c.kind]));

  // Accounts
  const accounts: Account[] = [];
  const accIds = new Set<string>();
  (input.accounts as unknown[]).forEach((a, i) => {
    if (!isObj(a) || !isId(a.id) || !str(a.name, 40).trim() || !ACCOUNT_TYPES.includes(a.type as AccountType) || !isAmount(a.openingBalance, true)) {
      fail(`帳戶第 ${i + 1} 筆格式不正確`);
      return;
    }
    if (accIds.has(a.id)) {
      fail(`帳戶 ID 重複：${a.id}`);
      return;
    }
    accIds.add(a.id);
    accounts.push({
      id: a.id,
      name: str(a.name, 40).trim(),
      type: a.type as AccountType,
      openingBalance: a.openingBalance as number,
      archived: a.archived === true,
      isDemo: a.isDemo === true,
    });
  });
  if (accounts.length === 0 && errors.length === 0) {
    accounts.push(...defaultAccounts());
    for (const a of accounts) accIds.add(a.id);
    warnings.push('沒有任何帳戶，已建立預設帳戶');
  }

  // Transactions
  const transactions: Transaction[] = [];
  const txIds = new Set<string>();
  let repairedCategory = 0;
  (input.transactions as unknown[]).forEach((t, i) => {
    const row = `交易第 ${i + 1} 筆`;
    if (!isObj(t) || !isId(t.id)) return fail(`${row}缺少 ID`);
    if (txIds.has(t.id)) return fail(`${row}ID 重複`);
    if (!TX_TYPES.includes(t.type as TransactionType)) return fail(`${row}類型不正確`);
    if (!isAmount(t.amount) || (t.amount as number) <= 0) return fail(`${row}金額不正確`);
    if (!isValidISODate(t.date)) return fail(`${row}日期不正確`);
    if (!str(t.title, 80).trim()) return fail(`${row}缺少名稱`);
    if (!isId(t.accountId) || !accIds.has(t.accountId)) return fail(`${row}帳戶不存在`);
    const type = t.type as TransactionType;
    let toAccountId: string | null = null;
    if (type === 'transfer') {
      if (!isId(t.toAccountId) || !accIds.has(t.toAccountId) || t.toAccountId === t.accountId) return fail(`${row}轉入帳戶不正確`);
      toAccountId = t.toAccountId;
    }
    let categoryId: string | null = null;
    if (type !== 'transfer') {
      const wantKind = type === 'income' ? 'income' : 'expense';
      if (isId(t.categoryId) && catKind.get(t.categoryId) === wantKind) categoryId = t.categoryId;
      else {
        categoryId = wantKind === 'income' ? OTHER_INCOME_ID : OTHER_EXPENSE_ID;
        repairedCategory += 1;
      }
    }
    txIds.add(t.id);
    const created = isTimestamp(t.createdAt) ? t.createdAt : new Date(0).toISOString();
    transactions.push({
      id: t.id,
      type,
      title: str(t.title, 80).trim(),
      amount: t.amount as number,
      categoryId,
      accountId: t.accountId,
      toAccountId,
      refundOf: type === 'refund' && isId(t.refundOf) ? t.refundOf : null,
      date: t.date,
      note: str(t.note, 500),
      tags: Array.isArray(t.tags) ? t.tags.filter((x): x is string => typeof x === 'string').map((x) => x.slice(0, 24)).slice(0, 10) : [],
      isDemo: t.isDemo === true,
      createdAt: created,
      updatedAt: isTimestamp(t.updatedAt) ? t.updatedAt : created,
    });
  });
  if (repairedCategory) warnings.push(`${repairedCategory} 筆交易的分類不存在或不相符，已移至「其他」`);
  // Refund links must point at an existing expense.
  const expenseIds = new Set(transactions.filter((t) => t.type === 'expense').map((t) => t.id));
  let brokenLinks = 0;
  for (const t of transactions) {
    if (t.refundOf && !expenseIds.has(t.refundOf)) {
      t.refundOf = null;
      brokenLinks += 1;
    }
  }
  if (brokenLinks) warnings.push(`${brokenLinks} 筆退款的原始交易不存在，已解除連結`);

  // Budgets
  const budgets: Budget[] = [];
  const budgetKeys = new Set<string>();
  (input.budgets as unknown[]).forEach((b, i) => {
    if (!isObj(b) || !isId(b.id) || !isValidMonthKey(b.month) || !isAmount(b.amount)) return fail(`預算第 ${i + 1} 筆格式不正確`);
    const categoryId = b.categoryId === null ? null : isId(b.categoryId) && catKind.get(b.categoryId) === 'expense' ? b.categoryId : undefined;
    if (categoryId === undefined) {
      warnings.push(`預算第 ${i + 1} 筆的分類不存在，已略過`);
      return;
    }
    const key = `${b.month}|${categoryId ?? '*'}`;
    if (budgetKeys.has(key)) {
      warnings.push(`預算第 ${i + 1} 筆重複，已略過`);
      return;
    }
    budgetKeys.add(key);
    budgets.push({ id: b.id, month: b.month, categoryId, amount: b.amount as number, isDemo: b.isDemo === true });
  });

  // Goals
  const goals: Goal[] = [];
  (input.goals as unknown[]).forEach((g, i) => {
    if (!isObj(g) || !isId(g.id) || !str(g.title, 60).trim() || !isAmount(g.targetAmount) || (g.targetAmount as number) <= 0) {
      return fail(`目標第 ${i + 1} 筆格式不正確`);
    }
    if (g.targetDate !== null && g.targetDate !== undefined && !isValidISODate(g.targetDate)) return fail(`目標第 ${i + 1} 筆日期不正確`);
    const entries: GoalEntry[] = [];
    if (Array.isArray(g.entries)) {
      for (const e of g.entries) {
        if (isObj(e) && isId(e.id) && isValidISODate(e.date) && isAmount(e.amount, true)) {
          entries.push({ id: e.id, date: e.date, amount: e.amount as number, note: str(e.note, 200) });
        }
      }
    }
    const sum = entries.reduce((s, e) => s + e.amount, 0);
    goals.push({
      id: g.id,
      title: str(g.title, 60).trim(),
      targetAmount: g.targetAmount as number,
      currentAmount: sum,
      targetDate: (g.targetDate as string | null | undefined) ?? null,
      note: str(g.note, 500),
      completedAt: isTimestamp(g.completedAt) ? g.completedAt : null,
      entries,
      isDemo: g.isDemo === true,
      createdAt: isTimestamp(g.createdAt) ? g.createdAt : new Date(0).toISOString(),
    });
  });

  // Settings
  const s = isObj(input.settings) ? input.settings : {};
  const def = defaultSettings();
  const settings: Settings = {
    currency: CURRENCY_CODES.includes(s.currency as Settings['currency']) ? (s.currency as Settings['currency']) : def.currency,
    locale: 'zh-TW',
    theme: s.theme === 'dark' || s.theme === 'system' || s.theme === 'light' ? s.theme : def.theme,
    motion: s.motion === 'reduce' ? 'reduce' : 'system',
    dateFormat: s.dateFormat === 'YYYY-MM-DD' || s.dateFormat === 'MM/DD/YYYY' ? s.dateFormat : 'YYYY/MM/DD',
    onboarded: s.onboarded === true,
  };

  const activity: ActivityEntry[] = Array.isArray(input.activity)
    ? input.activity
        .filter((a): a is Obj => isObj(a) && isId(a.id) && isTimestamp(a.at) && typeof a.action === 'string')
        .slice(0, 300)
        .map((a) => ({ id: a.id as string, at: a.at as string, action: a.action as ActivityEntry['action'], summary: str(a.summary, 200) }))
    : [];

  if (errors.length) return { ok: false, errors };
  return { ok: true, warnings, data: { schemaVersion: SCHEMA_VERSION, transactions, categories, accounts, budgets, goals, settings, activity } };
}
