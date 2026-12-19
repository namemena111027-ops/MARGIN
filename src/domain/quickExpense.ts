import { OTHER_EXPENSE_ID } from '../data/defaults';
import type { Category } from './types';

const rules: [RegExp, string][] = [
  [/交通|捷運|公車|高鐵|火車|計程車|停車|加油/, 'cat_transport'],
  [/房租|水電|管理費|瓦斯/, 'cat_housing'],
  [/訂閱|netflix|spotify/i, 'cat_subscription'],
  [/看診|掛號|藥局|牙醫/, 'cat_medical'],
  [/學費|課程|補習|教材/, 'cat_education'],
  [/電影|展覽|演唱會/, 'cat_entertainment'],
  [/購物|衣服|鞋子/, 'cat_shopping'],
  [/衛生紙|洗衣精|清潔用品/, 'cat_household'],
  [/早餐|午餐|晚餐|宵夜|便當|咖啡|拿鐵|飲料|奶茶|飯糰|麵包|餐費|早午餐|下午茶/, 'cat_food'],
];

// The last token is always the amount. Never strip a minus sign or interpret
// an embedded digit (e.g. 7-11) as money. Validation handles minor units.
export function splitExpense(line: string) {
  const text = line.trim();
  const last = /^(.*\S)\s+(\S+)$/.exec(text);
  if (!last?.[1] || !last[2]) return { title: text, amountText: '' };
  const token = last[2].normalize('NFKC');
  if (!/^[0-9.,]+元?$/.test(token)) return { title: text, amountText: '' };
  return { title: last[1], amountText: token };
}

export function suggestExpense(title: string, categories: readonly Category[]) {
  const id = rules.find(([pattern]) => pattern.test(title))?.[1];
  return categories.find((c) => c.kind === 'expense' && c.name === title)?.id
    ?? categories.find((c) => c.kind === 'expense' && c.id === id)?.id
    ?? OTHER_EXPENSE_ID;
}
