import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { ctl, Field, MoneyInput, TextArea, TextInput } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { isValidISODate } from '../../domain/dates';
import { currencyInfo, formatMoney, parseAmount, toPlainNumber } from '../../domain/money';
import type { Goal } from '../../domain/types';
import { addGoal, addGoalEntry, updateGoal } from '../../store/actions';
import { useAppData } from '../../store/store';
import { toast, useUI } from '../../store/ui';

/** Keeps the last value while a modal plays its exit animation; bumps a key on every new opening. */
function useSession<T>(value: T | null): { shown: T | null; session: number } {
  const [shown, setShown] = useState<T | null>(value);
  const [session, setSession] = useState(0);
  const [prev, setPrev] = useState<T | null>(value);
  if (value !== prev) {
    setPrev(value);
    if (value !== null) {
      setShown(value);
      setSession((n) => n + 1);
    }
  }
  return { shown, session };
}

export type GoalFormTarget = { mode: 'create' } | { mode: 'edit'; goal: Goal };

export function GoalFormDialog({ target, onClose }: { target: GoalFormTarget | null; onClose: () => void }) {
  const { shown, session } = useSession(target);
  return <GoalForm key={session} target={shown} open={target !== null} onClose={onClose} />;
}

function GoalForm({ target, open, onClose }: { target: GoalFormTarget | null; open: boolean; onClose: () => void }) {
  const currency = useAppData((d) => d.settings.currency);
  const today = useUI((s) => s.today);
  const goal = target?.mode === 'edit' ? target.goal : null;
  const [title, setTitle] = useState(goal?.title ?? '');
  const [targetText, setTargetText] = useState(goal ? toPlainNumber(goal.targetAmount, currency) : '');
  const [initialText, setInitialText] = useState('');
  const [date, setDate] = useState(goal?.targetDate ?? '');
  const [note, setNote] = useState(goal?.note ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!title.trim()) next.title = '請輸入目標名稱';
    else if (title.trim().length > 60) next.title = '名稱最多 60 個字';
    const t = parseAmount(targetText, currency);
    if (!t.ok) next.target = t.error;
    else if (t.value <= 0) next.target = '目標金額必須大於零';
    let initial = 0;
    if (!goal && initialText.trim()) {
      const i = parseAmount(initialText, currency);
      if (!i.ok) next.initial = i.error;
      else initial = i.value;
    }
    if (date && !isValidISODate(date)) next.date = '日期格式不正確';
    if (note.length > 300) next.note = '備註最多 300 個字';
    setErrors(next);
    if (Object.keys(next).length > 0 || !t.ok) return;
    const payload = { title: title.trim(), targetAmount: t.value, targetDate: date || null, note: note.trim() };
    const r = goal ? updateGoal(goal.id, payload) : addGoal({ ...payload, initialAmount: initial, date: today });
    if (!r.ok) {
      toast.error(r.error);
      return;
    }
    toast.success(goal ? `已更新目標「${payload.title}」` : `已建立目標「${payload.title}」`);
    onClose();
  };

  const symbol = currencyInfo(currency).symbol;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={goal ? '編輯儲蓄目標' : '新增儲蓄目標'}
      description="儲蓄目標獨立記錄，不會產生收入、支出或轉帳，也不影響收支統計。"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" type="submit" form="goal-form">
            {goal ? '儲存' : '建立目標'}
          </Button>
        </>
      }
    >
      <form id="goal-form" onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Field label="目標名稱" error={errors.title}>
          {(p) => <TextInput {...ctl(p)} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="例如：緊急預備金" data-autofocus />}
        </Field>
        <Field label="目標金額" error={errors.target}>
          {(p) => <MoneyInput {...ctl(p)} symbol={symbol} value={targetText} onChange={(e) => setTargetText(e.target.value)} placeholder="0" />}
        </Field>
        {!goal && (
          <Field label="目前已存" optional error={errors.initial} hint="已經存下的金額，之後可隨時存入或提領。">
            {(p) => <MoneyInput {...ctl(p)} symbol={symbol} value={initialText} onChange={(e) => setInitialText(e.target.value)} placeholder="0" />}
          </Field>
        )}
        <Field label="目標日期" optional error={errors.date}>
          {(p) => <TextInput {...ctl(p)} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}
        </Field>
        <Field label="備註" optional error={errors.note}>
          {(p) => <TextArea {...ctl(p)} value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={300} />}
        </Field>
      </form>
    </Modal>
  );
}

export type EntryTarget = { goal: Goal; direction: 'deposit' | 'withdraw' };

export function GoalEntryDialog({ target, onClose }: { target: EntryTarget | null; onClose: () => void }) {
  const { shown, session } = useSession(target);
  return <GoalEntryForm key={session} target={shown} open={target !== null} onClose={onClose} />;
}

function GoalEntryForm({ target, open, onClose }: { target: EntryTarget | null; open: boolean; onClose: () => void }) {
  const currency = useAppData((d) => d.settings.currency);
  const today = useUI((s) => s.today);
  const [text, setText] = useState('');
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [dateError, setDateError] = useState<string | undefined>();
  const withdraw = target?.direction === 'withdraw';

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    const parsed = parseAmount(text, currency);
    if (!parsed.ok) return setError(parsed.error);
    if (parsed.value <= 0) return setError('金額必須大於零');
    if (withdraw && parsed.value > target.goal.currentAmount) return setError(`最多可提領 ${formatMoney(target.goal.currentAmount, currency)}`);
    if (!isValidISODate(date)) return setDateError('請選擇日期');
    const r = addGoalEntry(target.goal.id, withdraw ? -parsed.value : parsed.value, date, note.trim().slice(0, 200));
    if (!r.ok) return setError(r.error);
    toast.success(`${target.goal.title}：已${withdraw ? '提領' : '存入'} ${formatMoney(parsed.value, currency)}`);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={withdraw ? '從目標提領' : '存入目標'}
      description={target ? `「${target.goal.title}」目前 ${formatMoney(target.goal.currentAmount, currency)} / ${formatMoney(target.goal.targetAmount, currency)}` : undefined}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" type="submit" form="goal-entry-form">
            {withdraw ? '提領' : '存入'}
          </Button>
        </>
      }
    >
      <form id="goal-entry-form" onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Field label="金額" error={error}>
          {(p) => (
            <MoneyInput
              {...ctl(p)}
              symbol={currencyInfo(currency).symbol}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError(undefined);
              }}
              placeholder="0"
              data-autofocus
            />
          )}
        </Field>
        <Field label="日期" error={dateError}>
          {(p) => <TextInput {...ctl(p)} type="date" value={date} onChange={(e) => (setDate(e.target.value), setDateError(undefined))} />}
        </Field>
        <Field label="備註" optional>
          {(p) => <TextInput {...ctl(p)} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />}
        </Field>
      </form>
    </Modal>
  );
}
