import { Check, Coffee, Delete, History, Moon, ShoppingBag, Sun, TramFront, Utensils } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { amountsTwd, recentEntries } from '../../domain/entryShortcuts';
import { currencyInfo, formatMoney, parseAmount, toPlainNumber } from '../../domain/money';
import { suggestExpense } from '../../domain/quickExpense';
import type { CategoryKind } from '../../domain/types';
import { useAppData } from '../../store/store';
import { useUI } from '../../store/ui';
import { useLookups, useSettings } from '../shared/hooks';
import s from './EntryShortcuts.module.css';

const items = [
  ['早餐', Sun], ['午餐', Utensils], ['晚餐', Moon],
  ['咖啡', Coffee], ['捷運', TramFront], ['購物', ShoppingBag],
] as const;

interface Props {
  kind: CategoryKind;
  title: string;
  amountText: string;
  onChoose: (choice: { title: string; amountText: string; accountId?: string; categoryId?: string }) => void;
}

export function EntryShortcuts({ kind, title, amountText, onChoose }: Props) {
  const { categories, accounts, accountById, categoryById } = useLookups();
  const { currency } = useSettings();
  const today = useUI(state => state.today);
  const rows = useAppData(d => d.transactions);
  const recent = useMemo(() => recentEntries(kind, today, rows, accounts, categories),
    [kind, today, rows, accounts, categories]);
  const prices = kind === 'expense' && currency === 'TWD' && Object.hasOwn(amountsTwd, title)
    ? amountsTwd[title] ?? [] : [];
  const options = kind === 'expense'
    ? items.map(([name, Icon]) => ({ name, Icon, id: suggestExpense(name, categories) }))
    : categories.filter(c => c.kind === 'income').slice(0, 6).map(({ name, id }) => ({ name, Icon: null, id }));
  const selected = parseAmount(amountText, currency);

  return (
    <div className={s.shortcuts}>
      {recent.length > 0 && (
        <div>
          <div className={s.caption}><History size={14} aria-hidden="true" />最近記過</div>
          <div className={s.grid}>
            {recent.map(t => {
              const money = formatMoney(t.amount, currency);
              const account = accountById.get(t.accountId)?.name;
              const label = `再記 ${t.title} ${money} · ${categoryById.get(t.categoryId!)?.name} · ${account}`;
              return <button key={t.id} type="button" className={s.repeat} aria-label={label} title={label}
                onClick={() => onChoose({ title: t.title, amountText: toPlainNumber(t.amount, currency),
                  accountId: t.accountId, categoryId: t.categoryId! })}>
                <span>{t.title}</span><b>{money}</b><small>{account}</small>
              </button>;
            })}
          </div>
        </div>
      )}
      <div className={s.grid}>
        {options.map(({ name, Icon, id }) => (
          <button type="button" key={name} aria-pressed={title === name}
            onClick={() => onChoose({ title: name, amountText: title === name ? amountText : '', categoryId: id })}>
            {title === name ? <Check size={17} aria-hidden="true" /> : Icon && <Icon size={17} aria-hidden="true" />}
            <span>{name}</span>
          </button>
        ))}
      </div>
      {!!title.trim() && (
        <div className={s.prices}>
          {prices.map(amount => (
            <button type="button" key={amount} aria-pressed={selected.ok && selected.value === amount}
              onClick={() => onChoose({ title, amountText: String(amount) })}>
              {formatMoney(amount, currency)}
            </button>
          ))}
          <AmountPad label={prices.length ? '自訂' : '點選金額'} onApply={value => onChoose({ title, amountText: value })} />
        </div>
      )}
    </div>
  );
}

function AmountPad({ label, onApply }: { label: string; onApply: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const [digits, setDigits] = useState('');
  const { currency } = useSettings();
  const { precision, symbol } = currencyInfo(currency);
  const result = parseAmount(digits, currency);
  const tooPrecise = (digits.split('.')[1]?.length ?? 0) > precision;
  const error = tooPrecise ? `最多可輸入 ${precision} 位小數，請退一位。`
    : digits && !digits.endsWith('.') && !result.ok ? result.error : '';
  const canApply = !error && result.ok && result.value > 0;
  function append(key: string) {
    setDigits(previous => {
      if (key === '.') return previous.includes('.') ? previous : (previous || '0') + '.';
      const next = (previous + key).replace(/^0+(?=\d)/, '');
      return next.length <= 16 ? next : previous;
    });
  }
  return <>
    <button type="button" aria-haspopup="dialog" onClick={() => { setDigits(''); setOpen(true); }}>{label}</button>
    <Modal title="自訂金額" size="sm" open={open} onClose={() => setOpen(false)} footer={<>
      <Button onClick={() => setOpen(false)}>取消</Button>
      <Button variant="primary" disabled={!canApply} onClick={() => {
        if (!canApply) return;
        onApply(toPlainNumber(result.value, currency));
        setOpen(false);
      }}>套用金額</Button>
    </>}>
      <div className={s.readout}>
        <Button variant="ghost" onClick={() => setDigits('')}>清除</Button>
        <output>{symbol}{digits || '0'}</output>
      </div>
      {error && <p role="alert" className={s.warning}>{error}</p>}
      <div className={s.pad}>
        {['1','2','3','4','5','6','7','8','9',precision ? '.' : '00','0'].map(key =>
          <button key={key} type="button" onClick={() => append(key)}>{key}</button>)}
        <button type="button" aria-label="退一位" onClick={() => setDigits(d => d.slice(0, -1))}>
          <Delete size={22} aria-hidden="true" />
        </button>
      </div>
    </Modal>
  </>;
}
