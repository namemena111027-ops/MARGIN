import { ArrowRight } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { SearchField } from '../components/ui/Field';
import { Amount } from '../components/ui/misc';
import { formatShortDate, monthOf } from '../domain/dates';
import { EMPTY_FILTER, filterTransactions, sortTransactions } from '../domain/query';
import { useLookups, useSettings } from '../features/shared/hooks';
import { TransactionGlyph } from '../features/transactions/TransactionList';
import { useAppData } from '../store/store';
import { ui, useUI } from '../store/ui';
import { navigate } from './router';
import styles from './LedgerSearch.module.css';

export function LedgerSearch() {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const month = useUI(s => s.month);
  const transactions = useAppData(s => s.transactions);
  const lookup = useLookups();
  const { currency, dateFormat } = useSettings();
  const text = query.trim();
  const matches = useMemo(() => {
    if (!text || !open) return [];
    return filterTransactions(transactions, { ...EMPTY_FILTER, text }, lookup);
  }, [lookup, text, transactions, open]);
  const local = useMemo(() => sortTransactions(matches.filter(t => monthOf(t.date) === month), 'date-desc'), [matches, month]);
  function search(all = false) {
    setOpen(false);
    navigate('transactions', { ...(text && { q: text }), ...(all && { period: 'all' }) });
    setQuery('');
  }
  return (
    <form className={styles.search} ref={form}
      onSubmit={e => { e.preventDefault(); search(); }}
      onFocus={() => setOpen(true)}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
      onKeyDown={e => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === 'Escape') {
          form.current?.querySelector('input')?.focus();
          setOpen(false);
        }
        if (!text || !open || !['ArrowDown','ArrowUp'].includes(e.key)) return;
        const list = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('input, section button'));
        const i = list.indexOf(document.activeElement as HTMLElement);
        e.preventDefault();
        list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus();
      }}>
      <SearchField value={query} onChange={v => { setQuery(v); setOpen(true); }}
        label="搜尋交易" placeholder="搜尋交易" id="global-search" />
      {!query && <kbd aria-hidden="true">/</kbd>}
      {text && open && (
        <section aria-label="交易搜尋建議" className={styles.results} onMouseDown={e => e.preventDefault()}>
          <p role="status">{month.replace('-', '/')} · {local.length ? `${local.length} 筆符合` : '找不到符合的交易'}</p>
          {local.slice(0,4).map(t => (
            <button key={t.id} type="button" onClick={() => {
              form.current?.querySelector('input')?.focus();
              setOpen(false);
              setQuery('');
              ui.openTransactionForm({ mode:'edit', id:t.id });
            }}>
              <TransactionGlyph t={t} categoryById={lookup.categoryById} />
              <span className={styles.name}>{t.title}<small>{formatShortDate(t.date,dateFormat)}</small></span>
              <Amount type={t.type} amount={t.amount} currency={currency} />
            </button>
          ))}
          {local.length > 0 && <button type="submit">查看本月結果 <ArrowRight size={16} aria-hidden /></button>}
          <button type="button" onClick={() => search(true)}>搜尋所有月份（{matches.length} 筆）<ArrowRight size={16} aria-hidden /></button>
        </section>
      )}
    </form>
  );
}
