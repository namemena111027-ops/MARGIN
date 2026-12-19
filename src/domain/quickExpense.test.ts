import { describe, expect, it } from 'vitest';
import { defaultCategories } from '../data/defaults';
import { splitExpense, suggestExpense } from './quickExpense';
import { parseAmount } from './money';

describe('一行支出', () => {
  it('keeps title words and full width digits separate', () => {
    expect(splitExpense(' 7-11 冰咖啡　１，２５０元 ')).toEqual({ title: '7-11 冰咖啡', amountText: '1,250元' });
    expect(parseAmount(splitExpense('書 2.50').amountText, 'USD')).toMatchObject({ value: 250 });
  });
  it.each(['午餐', '65', '咖啡 -65', '咖啡 1.25', '餐費 1,25', '捷運65', '書 USD10'])('does not accept %s as a TWD expense', (line) => {
    expect(parseAmount(splitExpense(line).amountText, 'TWD').ok).toBe(false);
  });
  it('suggests only available expense categories, including custom names', () => {
    const cats = defaultCategories();
    expect(suggestExpense('冰咖啡', cats)).toBe('cat_food');
    expect(suggestExpense('捷運', cats)).toBe('cat_transport');
    expect(suggestExpense('咖啡', cats.slice(1))).toBe('cat_other');
    expect(suggestExpense('薪資', cats)).toBe('cat_other');
    expect(suggestExpense('材料', [...cats, { ...cats[0]!, id: 'art', name: '材料' }])).toBe('art');
  });
});
