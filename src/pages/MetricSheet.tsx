import { ArrowRight } from 'lucide-react';
import { navigate } from '../app/router';
import { Modal } from '../components/ui/Modal';
import { Button } from '../components/ui/Button';
import { formatDate, formatMonthLabel } from '../domain/dates';
import { formatMoney, formatPercent } from '../domain/money';
import type { Totals } from '../domain/stats';
import type { CurrencyCode, DateFormat } from '../domain/types';
import type { useMonthAnalytics } from '../features/shared/hooks';
import home from './Overview.module.css';

const metrics = {
  income: { title: '本月收入', types: 'income', rule: '只加總收入。轉帳、信用卡繳款與退款都不算收入。' },
  expense: { title: '本月支出', types: 'expense,refund', rule: '刷卡消費在交易日計入，退款在退款日扣除，繳卡費的轉帳不重複計算。' },
  net: { title: '本月淨結餘', types: 'income,expense,refund', rule: '收入減去扣除退款後的支出。帳戶間的轉帳不影響結餘。' },
  savingsRate: { title: '儲蓄率', types: 'income,expense,refund', rule: '淨結餘除以收入。沒有收入時無法計算儲蓄率。' },
};
export type Metric = keyof typeof metrics;

export function MetricSheet({ metric, analytics: a, currency, dateFormat, open, onClose }: {
  metric: Metric;
  analytics: ReturnType<typeof useMonthAnalytics>;
  currency: CurrencyCode;
  dateFormat: DateFormat;
  open: boolean;
  onClose: () => void;
}) {
  const {title, types, rule} = metrics[metric];
  const money = (v: number) => formatMoney(v,currency);
  const display = (data: Totals) => metric === 'savingsRate'
    ? data.savingsRate === null ? '—' : formatPercent(Math.round(data.savingsRate * 1000) / 1000, 1)
    : metric === 'net' ? formatMoney(data.net, currency, { sign: 'always' }) : money(data[metric]);
  const t = a.totals;
  const items: [string, number][] = metric === 'expense' ? [['消費金額',t.grossExpense],['退款金額',t.refunds]]
    : metric === 'income' ? [] : [['收入',t.income],['扣除退款後的支出',t.expense]];
  if (metric === 'savingsRate') items.push(['淨結餘', t.net]);
  const go = (range?: {start: string; end: string}) => {
    onClose();
    navigate('transactions', {type: types, ...(range ?? { month: a.month })});
  };
  return (
    <Modal open={open} onClose={onClose} title={title} description={formatMonthLabel(a.month)}
      footer={<Button block variant="primary" onClick={() => go()}>查看計算明細 <ArrowRight size={17} aria-hidden /></Button>}>
      <div className={home.detail}>
        <strong>{display(t)}</strong>
        <p>{rule}</p>
        {items.map(([label, amount]) => <div key={label}><span>{label}</span><b>{money(amount)}</b></div>)}
        {a.futureCount > 0 && <p>月份總額包含預先記錄的交易。</p>}
        <h3>{a.comparison.partial ? '截至今天，與上月同期比較' : '與上個月比較'}</h3>
        {a.hasPreviousData && a.current.count > 0 ?
          (['current','previous'] as const).map(k => {
            const range = a.comparison[k];
            return <button type="button" key={k} onClick={() => go(range)}>
              <span>{formatDate(range.start,dateFormat)} – {formatDate(range.end,dateFormat)}</span>
              <b>{display(a[k])}</b><ArrowRight size={16} aria-hidden />
            </button>;
          }) : <p>資料不足，暫時無法比較。</p>}
      </div>
    </Modal>
  );
}
