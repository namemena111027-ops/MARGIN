import { addDays, addMonths, daysInMonth, isValidISODate, makeISODate, monthOf, parseMonth } from '../domain/dates';
import { currencyInfo, rescaleMinor } from '../domain/money';
import type { Account, Budget, CurrencyCode, Goal, ISODate, MonthKey, Transaction, TransactionType } from '../domain/types';

/**
 * Deterministic, fictional demo data: the two previous full months plus the
 * current month up to `today`. Every record is flagged `isDemo: true` and can be
 * removed with "清除範例資料". All numbers shown in MARGIN for the demo are
 * computed from these transactions — nothing is hard-coded in the UI.
 */

export const DEMO_ACCOUNT_IDS = {
  cash: 'acc_demo_cash',
  bank: 'acc_demo_bank',
  card: 'acc_demo_card',
  savings: 'acc_demo_savings',
} as const;

export interface DemoData {
  transactions: Transaction[];
  accounts: Account[];
  budgets: Budget[];
  goals: Goal[];
}

/** mulberry32 — tiny seeded PRNG so the same month always yields the same demo. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateDemoData(today: ISODate, currency: CurrencyCode = 'TWD'): DemoData {
  if (!isValidISODate(today)) throw new Error('generateDemoData: invalid date');
  const currentMonth = monthOf(today);
  const months: MonthKey[] = [addMonths(currentMonth, -2), addMonths(currentMonth, -1), currentMonth];
  const { year, month } = parseMonth(currentMonth);
  const random = rng(year * 100 + month);
  const between = (min: number, max: number, step = 5) => Math.round((min + random() * (max - min)) / step) * step;
  const chance = (p: number) => random() < p;

  const precision = currencyInfo(currency).precision;
  const money = (twd: number) => rescaleMinor(twd, 0, precision);

  const transactions: Transaction[] = [];
  let seq = 0;
  const add = (
    m: MonthKey,
    day: number,
    type: TransactionType,
    title: string,
    amount: number,
    categoryId: string | null,
    accountId: string,
    extra: Partial<Transaction> = {},
  ): Transaction | null => {
    const { year: y, month: mm } = parseMonth(m);
    if (day < 1 || day > daysInMonth(m)) return null;
    const date = makeISODate(y, mm, day);
    if (date > today) return null;
    seq += 1;
    const stamp = new Date(Date.UTC(y, mm - 1, day, 1, 0, seq % 60)).toISOString();
    const t: Transaction = {
      id: `tx_demo_${m.replace('-', '')}_${seq.toString().padStart(3, '0')}`,
      type,
      title,
      amount: money(amount),
      categoryId,
      accountId,
      toAccountId: null,
      refundOf: null,
      date,
      note: '',
      tags: [],
      isDemo: true,
      createdAt: stamp,
      updatedAt: stamp,
      ...extra,
    };
    transactions.push(t);
    return t;
  };
  const { cash, bank, card, savings } = DEMO_ACCOUNT_IDS;

  months.forEach((m) => {
    const dim = daysInMonth(m);
    // Fixed items
    add(m, 1, 'expense', '房租', 15_000, 'cat_housing', bank);
    // Three ATM withdrawals a month cover the cash spending below (~NT$9–10k a month).
    add(m, 2, 'transfer', 'ATM 提款', 4_000, null, bank, { toAccountId: cash });
    add(m, 12, 'transfer', 'ATM 提款', 4_000, null, bank, { toAccountId: cash });
    add(m, 5, 'income', '薪資', 52_000, 'cat_salary', bank, { note: '每月 5 日入帳' });
    add(m, 6, 'transfer', '轉存儲蓄帳戶', 10_000, null, bank, { toAccountId: savings });
    add(m, 8, 'expense', '影音串流月費', 390, 'cat_subscription', card, { tags: ['訂閱'] });
    add(m, 12, 'expense', '水電瓦斯費', between(1_050, 1_650, 10), 'cat_housing', bank);
    add(m, 15, 'expense', '音樂串流月費', 149, 'cat_subscription', card, { tags: ['訂閱'] });
    add(m, 22, 'transfer', 'ATM 提款', 4_000, null, bank, { toAccountId: cash });
    add(m, 20, 'expense', '雲端儲存空間', 90, 'cat_subscription', card, { tags: ['訂閱'] });
    add(m, 21, 'expense', '手機月租費', 599, 'cat_household', bank);

    // Daily life
    for (let day = 1; day <= dim; day += 1) {
      const { year: y, month: mm } = parseMonth(m);
      const weekday = new Date(Date.UTC(y, mm - 1, day)).getUTCDay();
      const workday = weekday >= 1 && weekday <= 5;
      if (workday) {
        if (chance(0.7)) add(m, day, 'expense', '早餐', between(45, 95), 'cat_food', cash);
        add(m, day, 'expense', chance(0.5) ? '午餐便當' : '午餐麵店', between(95, 170), 'cat_food', cash);
        if (chance(0.35)) add(m, day, 'expense', '咖啡', between(55, 140), 'cat_food', card);
        if (chance(0.12)) add(m, day, 'expense', '計程車', between(180, 380), 'cat_transport', card);
      } else {
        if (chance(0.55)) add(m, day, 'expense', '早午餐', between(160, 320), 'cat_food', card);
        if (chance(0.3)) add(m, day, 'expense', '電影票', between(320, 640, 10), 'cat_entertainment', card);
      }
      if (chance(0.6)) add(m, day, 'expense', '晚餐', between(110, 320), 'cat_food', chance(0.5) ? cash : card);
    }
    for (const day of [3, 13, 23]) add(m, day, 'expense', '悠遊卡加值', 500, 'cat_transport', cash);
    for (const day of [7, 17, 27]) add(m, day, 'expense', '超市採買', between(620, 1_480, 10), 'cat_household', card);
    add(m, 10, 'expense', '朋友聚餐', between(780, 1_650, 10), 'cat_food', card, { tags: ['社交'] });
    add(m, 24, 'expense', '家庭聚餐', between(1_200, 2_200, 10), 'cat_food', card);
    add(m, 11, 'expense', '藥妝店', between(220, 560, 10), 'cat_household', cash);
    add(m, 14, 'expense', '診所掛號', between(150, 450, 10), 'cat_medical', cash);
    add(m, 9, 'expense', '網購', between(450, 1_800, 10), 'cat_shopping', card);
    add(m, 26, 'expense', '書店', between(380, 620, 10), 'cat_education', card);
  });

  // Month-specific events (make months differ; all still computed, nothing hard-coded).
  const [m0, m1, m2] = months as [MonthKey, MonthKey, MonthKey];
  add(m0, 18, 'income', '接案設計費', 8_000, 'cat_side', bank);
  add(m0, 19, 'expense', '冬季外套', 2_680, 'cat_shopping', card);
  add(m0, 22, 'expense', '線上課程', 1_500, 'cat_education', card, { tags: ['學習'] });
  const order = add(m1, 4, 'expense', '網購耳機', 3_290, 'cat_shopping', card, { note: '後來退貨' });
  if (order) add(m1, 12, 'refund', '網購耳機退款', 3_290, 'cat_shopping', card, { refundOf: order.id, note: '整筆退款' });
  add(m1, 18, 'income', '接案設計費', 6_500, 'cat_side', bank);
  add(m1, 20, 'expense', '演唱會門票', 3_200, 'cat_entertainment', card);
  add(m1, 28, 'income', '股利', 1_280, 'cat_investment', bank);
  add(m1, 29, 'expense', '紅包禮金', 1_200, 'cat_other', cash);
  add(m2, 3, 'expense', '牙醫', 680, 'cat_medical', cash);
  // Two identical coffees on the same day: realistic, and surfaces the "possible duplicate" hint.
  add(m2, 4, 'expense', '咖啡', 65, 'cat_food', cash);
  add(m2, 4, 'expense', '咖啡', 65, 'cat_food', cash);
  add(m2, 9, 'expense', '桌遊店', 450, 'cat_entertainment', card);
  const gift = add(m2, 11, 'expense', '交換禮物', 600, 'cat_shopping', card);
  if (gift) add(m2, 13, 'refund', '交換禮物部分退款', 150, 'cat_shopping', card, { refundOf: gift.id, note: '部分退款' });

  // Credit-card bills: each month pays the previous month's card spending.
  // A bill payment is a transfer (bank → card), never a second expense.
  months.forEach((m, monthIndex) => {
    if (monthIndex === 0) return;
    const prev = months[monthIndex - 1]!;
    const due = transactions
      .filter((t) => t.accountId === card && monthOf(t.date) === prev)
      .reduce((s, t) => s + (t.type === 'expense' ? t.amount : t.type === 'refund' ? -t.amount : 0), 0);
    if (due <= 0) return;
    const { year: y, month: mm } = parseMonth(m);
    const date = makeISODate(y, mm, 25);
    if (date > today) return;
    seq += 1;
    transactions.push({
      id: `tx_demo_${m.replace('-', '')}_${seq.toString().padStart(3, '0')}`,
      type: 'transfer',
      title: '信用卡繳款',
      amount: due,
      categoryId: null,
      accountId: bank,
      toAccountId: card,
      refundOf: null,
      date,
      note: `繳清 ${parseMonth(prev).month} 月帳單`,
      tags: [],
      isDemo: true,
      createdAt: `${date}T02:00:00.000Z`,
      updatedAt: `${date}T02:00:00.000Z`,
    });
  });

  const accounts: Account[] = [
    { id: cash, name: '現金', type: 'cash', openingBalance: money(2_500), archived: false, isDemo: true },
    { id: bank, name: '銀行帳戶', type: 'bank', openingBalance: money(68_000), archived: false, isDemo: true },
    { id: card, name: '信用卡', type: 'credit', openingBalance: 0, archived: false, isDemo: true },
    { id: savings, name: '儲蓄帳戶', type: 'savings', openingBalance: money(120_000), archived: false, isDemo: true },
  ];

  const budgetPlan: [string | null, number][] = [
    [null, 34_000],
    ['cat_food', 9_000],
    ['cat_transport', 2_200],
    ['cat_shopping', 4_000],
    ['cat_entertainment', 3_000],
    ['cat_household', 3_500],
    ['cat_subscription', 700],
  ];
  const budgets: Budget[] = months.flatMap((m) =>
    budgetPlan.map(([categoryId, amount]) => ({
      id: `bud_demo_${m.replace('-', '')}_${categoryId ?? 'total'}`,
      month: m,
      categoryId,
      amount: money(amount),
      isDemo: true,
    })),
  );

  const goal = (id: string, title: string, target: number, saved: number[], monthsAhead: number, note: string): Goal => {
    const entries = saved.map((amount, i) => ({
      id: `${id}_e${i}`,
      date: addDays(today, -30 * (saved.length - 1 - i)),
      amount: money(amount),
      note: i === 0 ? '開始存' : '',
    }));
    const { year: y, month: mm } = parseMonth(addMonths(currentMonth, monthsAhead));
    return {
      id,
      title,
      targetAmount: money(target),
      currentAmount: entries.reduce((s, e) => s + e.amount, 0),
      targetDate: makeISODate(y, mm, 1),
      note,
      completedAt: null,
      entries,
      isDemo: true,
      createdAt: `${entries[0]!.date}T00:00:00.000Z`,
    };
  };
  const goals: Goal[] = [
    goal('goal_demo_emergency', '緊急預備金', 30_000, [6_000, 3_000, 3_000], 8, '目標是三個月生活費'),
    goal('goal_demo_laptop', '新筆電', 45_000, [10_000, 4_000, 4_000], 5, ''),
    goal('goal_demo_trip', '旅行基金', 20_000, [3_000, 2_000, 2_000], 7, '明年夏天'),
  ];

  return { transactions, accounts, budgets, goals };
}
