import { OTHER_EXPENSE_ID, OTHER_INCOME_ID, defaultAccounts, emptyAppData, TRANSACTION_TYPE_LABEL } from '../data/defaults';
import { generateDemoData } from '../data/demo';
import { newId, nowTimestamp } from '../domain/ids';
import { currencyInfo, formatMoney, rescaleMinor } from '../domain/money';
import type { Account, AppData, Category, CurrencyCode, Goal, ISODate, MonthKey, Settings, Transaction } from '../domain/types';
import type { TransactionInput } from '../domain/validation';
import type { ImportCommit } from '../services/csv';
import { readSnapshot, saveSnapshot, clearSnapshot } from '../services/storage';
import { migrate } from '../services/migrations';
import { validateAppData } from '../services/schema';
import { commit, store, type CommitResult } from './store';

const money = (amount: number) => formatMoney(amount, store.getData().settings.currency);

/* ------------------------------ Transactions ------------------------------ */

export function addTransaction(input: TransactionInput): CommitResult & { id?: string } {
  const id = newId('tx');
  const stamp = nowTimestamp();
  const tx: Transaction = { ...input, id, isDemo: false, createdAt: stamp, updatedAt: stamp };
  const r = commit((d) => ({ ...d, transactions: [...d.transactions, tx] }), {
    action: 'transaction.create',
    summary: `新增${TRANSACTION_TYPE_LABEL[tx.type]}「${tx.title}」${money(tx.amount)}`,
  });
  return r.ok ? { ...r, id } : r;
}

export function updateTransaction(id: string, input: TransactionInput): CommitResult {
  const existing = store.getData().transactions.find((t) => t.id === id);
  if (!existing) return { ok: false, error: '找不到這筆交易，可能已被刪除。' };
  return commit(
    (d) => ({
      ...d,
      transactions: d.transactions.map((t) => {
        if (t.id === id) return { ...t, ...input, updatedAt: nowTimestamp() };
        // An expense that stops being an expense cannot keep refunds linked to it.
        if (input.type !== 'expense' && t.refundOf === id) return { ...t, refundOf: null };
        return t;
      }),
    }),
    { action: 'transaction.update', summary: `修改「${input.title}」${money(input.amount)}` },
  );
}

export interface DeletedTransaction {
  transaction: Transaction;
  unlinkedRefundIds: string[];
}

export function deleteTransaction(id: string): (CommitResult & { deleted?: DeletedTransaction }) {
  const data = store.getData();
  const transaction = data.transactions.find((t) => t.id === id);
  if (!transaction) return { ok: false, error: '找不到這筆交易，可能已被刪除。' };
  const unlinkedRefundIds = data.transactions.filter((t) => t.refundOf === id).map((t) => t.id);
  const r = commit(
    (d) => ({
      ...d,
      transactions: d.transactions.filter((t) => t.id !== id).map((t) => (t.refundOf === id ? { ...t, refundOf: null } : t)),
    }),
    { action: 'transaction.delete', summary: `刪除「${transaction.title}」${money(transaction.amount)}` },
  );
  return r.ok ? { ...r, deleted: { transaction, unlinkedRefundIds } } : r;
}

/** Undo of deleteTransaction: puts the record back exactly and re-links its refunds. */
export function restoreTransaction(deleted: DeletedTransaction): CommitResult {
  const data = store.getData();
  if (data.transactions.some((t) => t.id === deleted.transaction.id)) return { ok: true };
  const accountIds = new Set(data.accounts.map((a) => a.id));
  if (!accountIds.has(deleted.transaction.accountId)) return { ok: false, error: '原帳戶已不存在，無法復原。' };
  const relink = new Set(deleted.unlinkedRefundIds);
  return commit(
    (d) => ({
      ...d,
      transactions: [...d.transactions.map((t) => (relink.has(t.id) && t.refundOf === null ? { ...t, refundOf: deleted.transaction.id } : t)), deleted.transaction],
    }),
    { action: 'transaction.restore', summary: `復原「${deleted.transaction.title}」` },
  );
}

export function importTransactions(result: ImportCommit): CommitResult {
  if (result.transactions.length === 0) return { ok: false, error: '沒有選取任何可匯入的交易。' };
  return commit(
    (d) => ({
      ...d,
      categories: [...d.categories, ...result.categories],
      accounts: [...d.accounts, ...result.accounts],
      transactions: [...d.transactions, ...result.transactions],
    }),
    {
      action: 'transaction.import',
      summary: `從 CSV 匯入 ${result.transactions.length} 筆交易${result.categories.length ? `，新增 ${result.categories.length} 個分類` : ''}${result.accounts.length ? `，新增 ${result.accounts.length} 個帳戶` : ''}`,
    },
  );
}

/** Undo for a CSV import: removes the imported rows and the categories / accounts that import created (if unused). */
export function undoImport(result: ImportCommit): CommitResult {
  const txIds = new Set(result.transactions.map((t) => t.id));
  return commit(
    (d) => {
      const transactions = d.transactions.filter((t) => !txIds.has(t.id));
      const usedCats = new Set(transactions.map((t) => t.categoryId));
      const usedAccs = new Set(transactions.flatMap((t) => [t.accountId, t.toAccountId]));
      const newCatIds = new Set(result.categories.map((c) => c.id));
      const newAccIds = new Set(result.accounts.map((a) => a.id));
      return {
        ...d,
        transactions,
        categories: d.categories.filter((c) => !newCatIds.has(c.id) || usedCats.has(c.id)),
        accounts: d.accounts.filter((a) => !newAccIds.has(a.id) || usedAccs.has(a.id)),
      };
    },
    { action: 'transaction.import', summary: `復原 CSV 匯入（移除 ${result.transactions.length} 筆交易）` },
  );
}

/* --------------------------------- Budgets -------------------------------- */

export function setBudget(month: MonthKey, categoryId: string | null, amount: number): CommitResult {
  if (!Number.isSafeInteger(amount) || amount <= 0) return { ok: false, error: '預算金額必須大於零' };
  const name = categoryId ? (store.getData().categories.find((c) => c.id === categoryId)?.name ?? '分類') : '每月總預算';
  return commit(
    (d) => {
      const existing = d.budgets.find((b) => b.month === month && b.categoryId === categoryId);
      const budgets = existing
        ? d.budgets.map((b) => (b === existing ? { ...b, amount } : b))
        : [...d.budgets, { id: newId('bud'), month, categoryId, amount, isDemo: false }];
      return { ...d, budgets };
    },
    { action: 'budget.set', summary: `設定 ${month} ${name}預算 ${money(amount)}` },
  );
}

export function deleteBudget(id: string): CommitResult {
  const b = store.getData().budgets.find((x) => x.id === id);
  if (!b) return { ok: true };
  return commit((d) => ({ ...d, budgets: d.budgets.filter((x) => x.id !== id) }), {
    action: 'budget.delete',
    summary: `刪除 ${b.month} 預算`,
  });
}

/** Copies budgets of `from` into `to`. Existing budgets in `to` are kept unless overwrite is true. */
export function copyBudgets(from: MonthKey, to: MonthKey, overwrite: boolean): CommitResult & { copied?: number } {
  const source = store.getData().budgets.filter((b) => b.month === from);
  if (source.length === 0) return { ok: false, error: '上個月沒有設定任何預算可以複製。' };
  let copied = 0;
  const r = commit(
    (d) => {
      let budgets = [...d.budgets];
      for (const s of source) {
        const existing = budgets.find((b) => b.month === to && b.categoryId === s.categoryId);
        if (existing && !overwrite) continue;
        if (existing) budgets = budgets.map((b) => (b === existing ? { ...b, amount: s.amount } : b));
        else budgets.push({ id: newId('bud'), month: to, categoryId: s.categoryId, amount: s.amount, isDemo: false });
        copied += 1;
      }
      return copied ? { ...d, budgets } : d;
    },
    { action: 'budget.copy', summary: `複製 ${from} 的預算到 ${to}` },
  );
  return r.ok ? { ...r, copied } : r;
}

/* ---------------------------------- Goals --------------------------------- */

export function addGoal(input: Pick<Goal, 'title' | 'targetAmount' | 'targetDate' | 'note'> & { initialAmount: number; date: ISODate }): CommitResult {
  const goal: Goal = {
    id: newId('goal'),
    title: input.title,
    targetAmount: input.targetAmount,
    targetDate: input.targetDate,
    note: input.note,
    currentAmount: input.initialAmount,
    completedAt: null,
    entries: input.initialAmount ? [{ id: newId('ge'), date: input.date, amount: input.initialAmount, note: '起始金額' }] : [],
    isDemo: false,
    createdAt: nowTimestamp(),
  };
  return commit((d) => ({ ...d, goals: [...d.goals, goal] }), { action: 'goal.create', summary: `建立目標「${goal.title}」` });
}

export function updateGoal(id: string, patch: Partial<Pick<Goal, 'title' | 'targetAmount' | 'targetDate' | 'note'>>): CommitResult {
  return commit((d) => ({ ...d, goals: d.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)) }), {
    action: 'goal.update',
    summary: `修改目標「${patch.title ?? ''}」`,
  });
}

export function deleteGoal(id: string): CommitResult {
  const g = store.getData().goals.find((x) => x.id === id);
  return commit((d) => ({ ...d, goals: d.goals.filter((x) => x.id !== id) }), { action: 'goal.delete', summary: `刪除目標「${g?.title ?? ''}」` });
}

/** Adds (positive) or withdraws (negative) savings. A goal can never go below zero. */
export function addGoalEntry(goalId: string, amount: number, date: ISODate, note: string): CommitResult {
  const goal = store.getData().goals.find((g) => g.id === goalId);
  if (!goal) return { ok: false, error: '找不到這個目標。' };
  if (!Number.isSafeInteger(amount) || amount === 0) return { ok: false, error: '金額必須大於零' };
  if (goal.currentAmount + amount < 0) return { ok: false, error: `最多只能減少 ${money(goal.currentAmount)}` };
  return commit(
    (d) => ({
      ...d,
      goals: d.goals.map((g) =>
        g.id === goalId ? { ...g, currentAmount: g.currentAmount + amount, entries: [...g.entries, { id: newId('ge'), date, amount, note }] } : g,
      ),
    }),
    { action: 'goal.entry', summary: `${goal.title}：${amount > 0 ? '存入' : '減少'} ${money(Math.abs(amount))}` },
  );
}

export function setGoalCompleted(goalId: string, completed: boolean): CommitResult {
  return commit((d) => ({ ...d, goals: d.goals.map((g) => (g.id === goalId ? { ...g, completedAt: completed ? nowTimestamp() : null } : g)) }), {
    action: 'goal.update',
    summary: completed ? '標記目標完成' : '取消目標完成',
  });
}

/* -------------------------- Categories & accounts -------------------------- */

export function addCategory(input: Pick<Category, 'name' | 'kind' | 'colorSlot' | 'icon'>): CommitResult & { id?: string } {
  const name = input.name.trim();
  const data = store.getData();
  if (!name) return { ok: false, error: '請輸入分類名稱' };
  if (data.categories.some((c) => c.kind === input.kind && c.name.toLowerCase() === name.toLowerCase())) return { ok: false, error: '已有同名分類' };
  const id = newId('cat');
  const r = commit((d) => ({ ...d, categories: [...d.categories, { ...input, name, id, isSystem: false, isDemo: false }] }), {
    action: 'category.create',
    summary: `新增分類「${name}」`,
  });
  return r.ok ? { ...r, id } : r;
}

export function updateCategory(id: string, patch: Partial<Pick<Category, 'name' | 'colorSlot' | 'icon'>>): CommitResult {
  const data = store.getData();
  const cat = data.categories.find((c) => c.id === id);
  if (!cat) return { ok: false, error: '找不到分類' };
  const name = patch.name?.trim();
  if (patch.name !== undefined && !name) return { ok: false, error: '請輸入分類名稱' };
  if (name && data.categories.some((c) => c.id !== id && c.kind === cat.kind && c.name.toLowerCase() === name.toLowerCase())) {
    return { ok: false, error: '已有同名分類' };
  }
  return commit((d) => ({ ...d, categories: d.categories.map((c) => (c.id === id ? { ...c, ...patch, ...(name ? { name } : {}) } : c)) }), {
    action: 'category.update',
    summary: `修改分類「${name ?? cat.name}」`,
  });
}

/**
 * Deletes a category. Its transactions move to `reassignTo` (default: the system
 * "其他" category of the same kind) so no transaction is ever orphaned; budgets of
 * the deleted category are removed.
 */
export function deleteCategory(id: string, reassignTo?: string): CommitResult & { moved?: number } {
  const data = store.getData();
  const cat = data.categories.find((c) => c.id === id);
  if (!cat) return { ok: false, error: '找不到分類' };
  if (cat.isSystem) return { ok: false, error: '系統分類無法刪除' };
  const target = reassignTo ?? (cat.kind === 'income' ? OTHER_INCOME_ID : OTHER_EXPENSE_ID);
  const targetCat = data.categories.find((c) => c.id === target);
  if (!targetCat || targetCat.kind !== cat.kind || target === id) return { ok: false, error: '請選擇同類型的其他分類' };
  const moved = data.transactions.filter((t) => t.categoryId === id).length;
  const r = commit(
    (d) => ({
      ...d,
      categories: d.categories.filter((c) => c.id !== id),
      transactions: d.transactions.map((t) => (t.categoryId === id ? { ...t, categoryId: target, updatedAt: nowTimestamp() } : t)),
      budgets: d.budgets.filter((b) => b.categoryId !== id),
    }),
    { action: 'category.delete', summary: `刪除分類「${cat.name}」，${moved} 筆交易移至「${targetCat.name}」` },
  );
  return r.ok ? { ...r, moved } : r;
}

export function addAccount(input: Pick<Account, 'name' | 'type' | 'openingBalance'>): CommitResult & { id?: string } {
  const name = input.name.trim();
  if (!name) return { ok: false, error: '請輸入帳戶名稱' };
  if (store.getData().accounts.some((a) => a.name.toLowerCase() === name.toLowerCase())) return { ok: false, error: '已有同名帳戶' };
  const id = newId('acc');
  const r = commit((d) => ({ ...d, accounts: [...d.accounts, { ...input, name, id, archived: false, isDemo: false }] }), {
    action: 'account.create',
    summary: `新增帳戶「${name}」`,
  });
  return r.ok ? { ...r, id } : r;
}

export function updateAccount(id: string, patch: Partial<Pick<Account, 'name' | 'type' | 'openingBalance' | 'archived'>>): CommitResult {
  const data = store.getData();
  const name = patch.name?.trim();
  if (patch.name !== undefined && !name) return { ok: false, error: '請輸入帳戶名稱' };
  if (name && data.accounts.some((a) => a.id !== id && a.name.toLowerCase() === name.toLowerCase())) return { ok: false, error: '已有同名帳戶' };
  if (patch.archived && data.accounts.filter((a) => !a.archived && a.id !== id).length === 0) return { ok: false, error: '至少需要保留一個使用中的帳戶' };
  return commit((d) => ({ ...d, accounts: d.accounts.map((a) => (a.id === id ? { ...a, ...patch, ...(name ? { name } : {}) } : a)) }), {
    action: 'account.update',
    summary: `修改帳戶「${name ?? data.accounts.find((a) => a.id === id)?.name ?? ''}」`,
  });
}

/** Only accounts without transactions can be deleted; others can be archived. */
export function deleteAccount(id: string): CommitResult {
  const data = store.getData();
  const acc = data.accounts.find((a) => a.id === id);
  if (!acc) return { ok: false, error: '找不到帳戶' };
  if (data.transactions.some((t) => t.accountId === id || t.toAccountId === id)) return { ok: false, error: '此帳戶仍有交易紀錄，無法刪除。可以改為封存。' };
  if (data.accounts.length <= 1) return { ok: false, error: '至少需要保留一個帳戶' };
  return commit((d) => ({ ...d, accounts: d.accounts.filter((a) => a.id !== id) }), { action: 'account.delete', summary: `刪除帳戶「${acc.name}」` });
}

/* ---------------------------------- Settings ------------------------------ */

/**
 * Changing the currency re-scales stored amounts so their nominal value stays the
 * same (NT$1,250 → US$1,250.00). It never applies an exchange rate.
 */
export function updateSettings(patch: Partial<Settings>): CommitResult {
  const data = store.getData();
  const from = data.settings.currency;
  const to: CurrencyCode = patch.currency ?? from;
  const fp = currencyInfo(from).precision;
  const tp = currencyInfo(to).precision;
  const label = Object.keys(patch).join(', ');
  return commit(
    (d) => {
      const next = { ...d, settings: { ...d.settings, ...patch } };
      if (fp === tp) return next;
      const r = (v: number) => rescaleMinor(v, fp, tp);
      return {
        ...next,
        transactions: next.transactions.map((t) => ({ ...t, amount: Math.max(r(t.amount), 1) })),
        budgets: next.budgets.map((b) => ({ ...b, amount: Math.max(r(b.amount), 1) })),
        accounts: next.accounts.map((a) => ({ ...a, openingBalance: r(a.openingBalance) })),
        goals: next.goals.map((g) => {
          const entries = g.entries.map((e) => ({ ...e, amount: r(e.amount) }));
          return { ...g, targetAmount: Math.max(r(g.targetAmount), 1), entries, currentAmount: entries.reduce((s, e) => s + e.amount, 0) };
        }),
      };
    },
    { action: 'settings.update', summary: patch.currency && patch.currency !== from ? `貨幣改為 ${to}` : `更新設定（${label}）` },
  );
}

export interface OnboardingSetup {
  currency: CurrencyCode;
  accounts: Pick<Account, 'id' | 'name' | 'type' | 'openingBalance'>[];
  overallBudget: { month: MonthKey; amount: number } | null;
  firstTransaction: TransactionInput | null;
}

/** Applies everything chosen in onboarding in ONE commit, so a storage failure leaves nothing half-done. */
export function finishOnboarding(setup: OnboardingSetup): CommitResult {
  if (setup.accounts.length === 0) return { ok: false, error: '至少需要一個帳戶' };
  const stamp = nowTimestamp();
  return commit(
    (d) => {
      const accounts: Account[] = setup.accounts.map((a) => ({ ...a, name: a.name.trim(), archived: false, isDemo: false }));
      const budgets = setup.overallBudget
        ? [...d.budgets.filter((b) => !(b.month === setup.overallBudget!.month && b.categoryId === null)), { id: newId('bud'), month: setup.overallBudget.month, categoryId: null, amount: setup.overallBudget.amount, isDemo: false }]
        : d.budgets;
      const transactions = setup.firstTransaction
        ? [...d.transactions, { ...setup.firstTransaction, id: newId('tx'), isDemo: false, createdAt: stamp, updatedAt: stamp }]
        : d.transactions;
      return { ...d, accounts, budgets, transactions, settings: { ...d.settings, currency: setup.currency, onboarded: true } };
    },
    { action: 'settings.update', summary: `完成初始設定（${setup.accounts.length} 個帳戶${setup.overallBudget ? '、每月總預算' : ''}${setup.firstTransaction ? '、第一筆交易' : ''}）` },
  );
}

/* ------------------------------ Data management ---------------------------- */

export function hasDemoData(data: AppData): boolean {
  return data.transactions.some((t) => t.isDemo) || data.goals.some((g) => g.isDemo) || data.budgets.some((b) => b.isDemo) || data.accounts.some((a) => a.isDemo);
}

/** Loads the demo set. Demo accounts replace the untouched default accounts. */
export function loadDemoData(today: ISODate): CommitResult {
  const data = store.getData();
  const demo = generateDemoData(today, data.settings.currency);
  const usedAccountIds = new Set(data.transactions.flatMap((t) => [t.accountId, t.toAccountId ?? '']));
  const defaults = defaultAccounts();
  const untouched = (a: Account) => !usedAccountIds.has(a.id) && !a.archived && a.openingBalance === 0 &&
    defaults.some((b) => a.id === b.id && a.name === b.name && a.type === b.type);
  // Remove pristine default accounts (no transactions, default opening balance) to avoid two "現金" accounts.
  const keptAccounts = data.accounts.filter((a) => !untouched(a) && !a.isDemo);
  // Clearing a sample ledger can promote a used sample account to a
  // personal one. Never reuse that id or overwrite its opening balance.
  const ids = new Map(demo.accounts.map((a) => [a.id, keptAccounts.some((k) => k.id === a.id) ? newId('acc') : a.id]));
  const accounts = demo.accounts.map((a) => ({
    ...a, id: ids.get(a.id)!,
    name: keptAccounts.some((k) => k.name === a.name) ? `${a.name}（範例）` : a.name,
  }));
  const sample = demo.transactions.map((t) => ({
    ...t, accountId: ids.get(t.accountId)!, toAccountId: t.toAccountId ? ids.get(t.toAccountId)! : null,
  }));
  return commit(
    (d) => ({
      ...d,
      settings: { ...d.settings, onboarded: true },
      accounts: [...keptAccounts, ...accounts],
      transactions: [...d.transactions.filter((t) => !t.isDemo), ...sample],
      budgets: [...d.budgets.filter((b) => !b.isDemo), ...demo.budgets.filter((b) => !d.budgets.some((x) => !x.isDemo && x.month === b.month && x.categoryId === b.categoryId))],
      goals: [...d.goals.filter((g) => !g.isDemo), ...demo.goals],
    }),
    { action: 'data.demo.load', summary: `載入範例資料（${demo.transactions.length} 筆交易）` },
  );
}

/**
 * Removes every demo record. Demo accounts still used by the user's own
 * transactions are kept (and become regular accounts).
 */
export function clearDemoData(): CommitResult {
  const data = store.getData();
  if (store.getMode() === 'local' && !saveSnapshot(data, 'clear-demo')) {
    return { ok: false, error: '無法保留復原快照，已取消操作。請先下載備份並釋出儲存空間。' };
  }
  return commit(
    (d) => {
      const removed = new Set(d.transactions.filter((t) => t.isDemo).map((t) => t.id));
      const transactions = d.transactions.filter((t) => !t.isDemo)
        .map((t) => t.refundOf && removed.has(t.refundOf) ? { ...t, refundOf: null } : t);
      const used = new Set(transactions.flatMap((t) => [t.accountId, t.toAccountId ?? '']));
      let accounts = d.accounts.filter((a) => !a.isDemo || used.has(a.id)).map((a) => (a.isDemo ? { ...a, isDemo: false } : a));
      if (accounts.length === 0) accounts = defaultAccounts();
      return {
        ...d,
        transactions,
        accounts,
        budgets: d.budgets.filter((b) => !b.isDemo),
        goals: d.goals.filter((g) => !g.isDemo),
        // A demo category the user has recorded their own transactions under is kept.
        categories: d.categories
          .filter((c) => !c.isDemo || transactions.some((t) => t.categoryId === c.id))
          .map((c) => (c.isDemo ? { ...c, isDemo: false } : c)),
      };
    },
    { action: 'data.demo.clear', summary: '清除範例資料' },
  );
}

export function restoreFromBackup(next: AppData): CommitResult {
  if (store.getMode() === 'local' && !saveSnapshot(store.getData(), 'restore')) {
    return { ok: false, error: '無法保留復原快照，已取消操作。請先下載備份並釋出儲存空間。' };
  }
  return commit(() => ({ ...next, settings: { ...next.settings, onboarded: true } }), {
    action: 'data.restore',
    summary: `從備份還原（${next.transactions.length} 筆交易）`,
  });
}

export function resetApp(): CommitResult {
  if (store.getMode() === 'local' && !saveSnapshot(store.getData(), 'reset')) {
    return { ok: false, error: '無法保留復原快照，已取消操作。請先下載備份並釋出儲存空間。' };
  }
  return commit(() => emptyAppData(), { action: 'data.reset', summary: '重設應用程式' });
}

/** Restores the dataset saved right before the last restore / reset / demo clear. */
export function undoFromSnapshot(): CommitResult {
  const snap = readSnapshot();
  if (!snap) return { ok: false, error: '沒有可以復原的快照。' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(snap.raw);
  } catch {
    return { ok: false, error: '快照已損壞，無法復原。' };
  }
  const m = migrate(parsed);
  if (!m.ok) return { ok: false, error: m.error };
  const v = validateAppData(m.doc);
  if (!v.ok) return { ok: false, error: '快照內容有誤，無法復原。' };
  const r = commit(() => v.data, { action: 'data.restore', summary: '復原到上次操作前的資料' });
  if (r.ok) clearSnapshot();
  return r;
}
