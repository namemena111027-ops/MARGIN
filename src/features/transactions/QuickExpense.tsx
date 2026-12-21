import { ArrowRight, ChevronDown, FileUp, FlaskConical, PenLine, SlidersHorizontal, Wallet } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { prefersReducedMotion } from '../../hooks/motion';
import { navigate } from '../../app/router';
import { Button } from '../../components/ui/Button';
import { CategoryIcon } from '../../components/ui/misc';
import { formatDate, monthOf } from '../../domain/dates';
import { formatMoney } from '../../domain/money';
import { splitExpense, suggestExpense } from '../../domain/quickExpense';
import { validateTransactionDraft } from '../../domain/validation';
import { addTransaction, loadDemoData } from '../../store/actions';
import { useAppData } from '../../store/store';
import { toast, ui, useUI } from '../../store/ui';
import { useLookups, useSettings } from '../shared/hooks';
import { EntryShortcuts } from './EntryShortcuts';
import s from './QuickExpense.module.css';

export function QuickExpense({ first, onSaved }: { first: boolean; onSaved: (id: string, origin?: DOMRect, noticeId?: number) => void }) {
  const { categories, accounts, categoryById } = useLookups();
  const transactions = useAppData((d) => d.transactions);
  const { currency, dateFormat } = useSettings();
  const today = useUI((state) => state.today);
  const [line, setLine] = useState('');
  const [manual, setManual] = useState('');
  const [chosen, setChosen] = useState('');
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const glyph = useRef<HTMLSpanElement>(null);
  const submitted = useRef(false);
  const { title, amountText } = splitExpense(line);
  const categoryId = manual || suggestExpense(title, categories);
  const category = categoryById.get(categoryId);
  const active = accounts.filter((a) => !a.archived);
  const accountId = chosen || active[0]?.id || '';
  const result = validateTransactionDraft({
    type: 'expense', title, amountText, categoryId, accountId, date: today,
    note: '', tagsText: '', toAccountId: '', refundOf: '',
  }, { currency, categories, accounts, transactions });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (submitted.current) return;
    if (!result.ok) {
      setError(!amountText ? '請點選金額，或用空格分開名稱和金額，例如「咖啡 65」。' : Object.values(result.errors)[0] ?? '請檢查輸入內容');
      if (amountText || !window.matchMedia('(pointer: coarse)').matches) input.current?.focus();
      return;
    }
    submitted.current = true;
    const origin = prefersReducedMotion() ? undefined : glyph.current?.getBoundingClientRect();
    const r = addTransaction(result.value);
    if (!r.ok) {
      submitted.current = false;
      setError(r.error);
      return;
    }
    ui.setMonth(monthOf(today));
    const noticeId = toast.success(`已記下「${title}」 · ${category?.name} ${formatMoney(-result.value.amount, currency)}`);
    onSaved(r.id!, origin, noticeId);
  }

  return (
    <div>
      <form className={s.entry} data-landscape-frame="" id="quick-expense" tabIndex={-1} onSubmit={submit} aria-label="快速記帳">
        <div className={s.writer}>
          <div className={s.kicker}><PenLine size={16} aria-hidden="true" /> 快速記帳 <span>今天 · {formatDate(today, dateFormat)}</span></div>
          <h2><label htmlFor="expense-line">{first ? '今天花了什麼？' : '再記一筆支出'}</label></h2>
          <p id="line-tip">點選項目和金額，或直接輸入「咖啡 65」。</p>
          <EntryShortcuts kind="expense" title={title} amountText={amountText} onChoose={choice => {
            setLine(choice.amountText ? choice.title + ' ' + choice.amountText : choice.title);
            if (choice.categoryId) setManual(choice.accountId ? choice.categoryId : '');
            if (choice.accountId) setChosen(choice.accountId);
            setError('');
            if (choice.amountText) requestAnimationFrame(() => {
              input.current?.form?.querySelector('button[type=submit]')?.scrollIntoView({ block: 'nearest' });
            });
          }} />
          <input ref={input} id="expense-line" value={line} autoComplete="off" maxLength={110}
            onChange={(e) => { setLine(e.target.value); setError(''); }}
            placeholder="例如　咖啡 65" aria-describedby={error ? 'line-error' : 'line-tip'} aria-invalid={!!error}
            onKeyDown={(e) => { if (e.key === 'Enter' && e.nativeEvent.isComposing) e.preventDefault(); }} />
          {error && <p id="line-error" role="alert">{error}</p>}
          <div className={s.pickers}>
            <label>
              {category && <span ref={glyph} key={category.id}><CategoryIcon icon={category.icon} colorSlot={category.colorSlot} size={26} soft /></span>}
              <span>{category?.name ?? '選擇分類'}</span><ChevronDown size={15} aria-hidden="true" />
              <select aria-label="支出分類" value={categoryId} onChange={(e) => { setManual(e.target.value);
                const name = categoryById.get(e.target.value)?.name;
                if (!line.trim() && name && !splitExpense(name).amountText) setLine(name);
                setError(''); }}>
                {manual && <option value="">恢復自動建議</option>}
                {categories.filter((c) => c.kind === 'expense').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label>
              <Wallet size={17} aria-hidden="true" /><span>{active.find((a) => a.id === accountId)?.name ?? '選擇帳戶'}</span>
              <ChevronDown size={15} aria-hidden="true" />
              <select aria-label="付款帳戶" value={accountId} onChange={(e) => { setChosen(e.target.value); setError(''); }}>
                {active.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </label>
            <Button variant="ghost" icon={<SlidersHorizontal size={16} />} onClick={() => ui.openTransactionForm({
              mode: 'create', onCreated: onSaved, defaults: { title, amountText, categoryId, accountId, date: today },
            })}>更多選項</Button>
          </div>
        </div>
        <div className={s.review} data-landscape="">
          <div className={s.preview} role="status" aria-atomic="true">
            <span>支出預覽 · {currency}</span>
            <strong key={result.ok ? result.value.amount : 'empty'}>{result.ok ? formatMoney(-result.value.amount, currency) : '—'}</strong>
            <p key={categoryId}>{title ? `${category?.name ?? '選擇分類'} · ${title}` : '尚未記帳'}</p>
          </div>
          <Button type="submit" variant="primary" disabled={!line.trim()}>記下支出 <ArrowRight size={17} aria-hidden="true" /></Button>
        </div>
      </form>
      {first && <div className={s.alternatives}>
        <Button variant="ghost" icon={<FileUp size={16} />} onClick={() => navigate('transactions', { import: '1' })}>匯入 CSV</Button>
        <Button variant="ghost" icon={<FlaskConical size={16} />} onClick={() => {
          const r = loadDemoData(today);
          if (r.ok) toast.success('已載入範例資料，可隨時在設定中清除。');
          else toast.error(r.error);
        }}>載入範例資料</Button>
      </div>}
    </div>
  );
}
