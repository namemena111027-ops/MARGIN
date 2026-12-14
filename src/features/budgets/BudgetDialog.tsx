import { useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { ctl, Field, MoneyInput, SelectInput } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { addMonths, formatMonthLabel, lastMonths } from '../../domain/dates';
import { currencyInfo, formatMoney, parseAmount, toPlainNumber } from '../../domain/money';
import { categorySpending, computeTotals, inMonth } from '../../domain/stats';
import type { MonthKey } from '../../domain/types';
import { setBudget } from '../../store/actions';
import { useAppData } from '../../store/store';
import { toast } from '../../store/ui';

export type BudgetTarget = { categoryId: string | null; fixed: boolean };

/**
 * Create / edit one monthly budget. `categoryId: null` is the overall budget.
 * Shows last 3 months' actual spending as a reference (not a recommendation).
 */
export function BudgetDialog({ month, target, onClose }: { month: MonthKey; target: BudgetTarget | null; onClose: () => void }) {
  // Keep the last target while the exit animation runs; each opening gets a fresh form (new key).
  const [shown, setShown] = useState<BudgetTarget | null>(target);
  const [session, setSession] = useState(0);
  const [prev, setPrev] = useState<BudgetTarget | null>(target);
  if (target !== prev) {
    setPrev(target);
    if (target) {
      setShown(target);
      setSession((n) => n + 1);
    }
  }
  return <BudgetDialogInner key={session} month={month} target={shown} open={target !== null} onClose={onClose} />;
}

function BudgetDialogInner({ month, target, open, onClose }: { month: MonthKey; target: BudgetTarget | null; open: boolean; onClose: () => void }) {
  const budgets = useAppData((d) => d.budgets);
  const categories = useAppData((d) => d.categories);
  const transactions = useAppData((d) => d.transactions);
  const currency = useAppData((d) => d.settings.currency);
  const expenseCats = categories.filter((c) => c.kind === 'expense');
  const [categoryId, setCategoryId] = useState<string | null>(target?.categoryId ?? null);
  const existing = budgets.find((b) => b.month === month && b.categoryId === categoryId);
  const [text, setText] = useState(existing ? toPlainNumber(existing.amount, currency) : '');
  const [error, setError] = useState<string | undefined>();
  const isOverall = categoryId === null;

  const reference = useMemo(() => {
    const months = lastMonths(addMonths(month, -1), 3);
    const values = months.map((m) => {
      const tx = inMonth(transactions, m);
      return isOverall ? computeTotals(tx).expense : (categorySpending(tx).find((c) => c.categoryId === categoryId)?.net ?? 0);
    });
    const withData = months.filter((m) => inMonth(transactions, m).length > 0).length;
    const avg = withData > 0 ? Math.round(values.reduce((s, v) => s + v, 0) / withData) : null;
    return { avg, withData };
  }, [transactions, month, categoryId, isOverall]);

  const name = isOverall ? '每月總預算' : (categories.find((c) => c.id === categoryId)?.name ?? '分類');

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOverall && !categoryId) {
      setError('請選擇分類');
      return;
    }
    const parsed = parseAmount(text, currency);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    if (parsed.value <= 0) {
      setError('預算金額必須大於零');
      return;
    }
    const r = setBudget(month, categoryId, parsed.value);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    toast.success(`已${existing ? '更新' : '設定'}${formatMonthLabel(month)}${name} ${formatMoney(parsed.value, currency)}`);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={existing ? `編輯${name}` : isOverall ? '設定每月總預算' : '新增分類預算'}
      description={`${formatMonthLabel(month)}・轉帳不計入預算，退款會抵減對應分類的支出。`}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" type="submit" form="budget-form">
            儲存
          </Button>
        </>
      }
    >
      <form id="budget-form" onSubmit={save} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {!target?.fixed && !isOverall && (
          <Field label="分類">
            {(p) => (
              <SelectInput
                {...ctl(p)}
                value={categoryId ?? ''}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  const b = budgets.find((x) => x.month === month && x.categoryId === e.target.value);
                  setText(b ? toPlainNumber(b.amount, currency) : '');
                  setError(undefined);
                }}
              >
                {expenseCats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {budgets.some((b) => b.month === month && b.categoryId === c.id) ? '（已設定）' : ''}
                  </option>
                ))}
              </SelectInput>
            )}
          </Field>
        )}
        <Field
          label="預算金額"
          error={error}
          hint={
            reference.avg !== null
              ? `參考：前 ${reference.withData} 個有資料月份的平均支出為 ${formatMoney(reference.avg, currency)}`
              : '尚無過去月份的支出資料可參考'
          }
        >
          {(p) => (
            <MoneyInput
              {...ctl(p)}
              symbol={currencyInfo(currency).symbol}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError(undefined);
              }}
              data-autofocus
              placeholder="0"
            />
          )}
        </Field>
      </form>
    </Modal>
  );
}
