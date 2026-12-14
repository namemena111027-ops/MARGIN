import { Info } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { formatDate } from '../../domain/dates';
import type { Insight } from '../../domain/insights';
import { formatMoney, formatPercent } from '../../domain/money';
import type { Transaction } from '../../domain/types';
import { useAppData } from '../../store/store';
import { useLookups, useSettings } from '../shared/hooks';
import { TransactionList } from '../transactions/TransactionList';
import styles from './InsightList.module.css';

const MAX_ROWS = 30;

/**
 * Shows exactly where an insight's numbers come from: periods, values,
 * difference, formula and the transactions included.
 */
export function InsightDetailModal({ insight, onClose }: { insight: Insight | null; onClose: () => void }) {
  // Keep the last insight while the exit animation plays.
  const [shown, setShown] = useState<Insight | null>(insight);
  if (insight && insight !== shown) setShown(insight);
  const transactions = useAppData((d) => d.transactions);
  const { categoryById, accountById } = useLookups();
  const { currency, dateFormat } = useSettings();
  const byId = useMemo(() => new Map(transactions.map((t) => [t.id, t])), [transactions]);
  const [which, setWhich] = useState<'current' | 'previous'>('current');

  const b = shown?.basis;
  const pick = (ids: string[] | undefined): Transaction[] =>
    (ids ?? [])
      .map((id) => byId.get(id))
      .filter((t): t is Transaction => Boolean(t))
      .sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : y.amount - x.amount));
  const current = pick(b?.transactionIds);
  const previous = pick(b?.previousTransactionIds);
  const list = which === 'previous' ? previous : current;
  const range = (r: { start: string; end: string }) => `${formatDate(r.start, dateFormat)} – ${formatDate(r.end, dateFormat)}`;
  const money = (v: number) => formatMoney(v, currency);

  return (
    <Modal
      open={insight !== null}
      onClose={() => {
        onClose();
        setWhich('current');
      }}
      title="洞察依據"
      description={shown?.text}
      size="lg"
      footer={<Button onClick={onClose}>關閉</Button>}
    >
      {b && (
        <>
          <section className={styles.detailSection}>
            <h3 className={styles.detailHeading}>計算期間與數值</h3>
            <dl className={styles.facts}>
              <dt>本期</dt>
              <dd>
                {range(b.currentRange)}
                {b.partial && '（月份進行中，計至今天）'}
              </dd>
              {b.previousRange && (
                <>
                  <dt>比較期</dt>
                  <dd>
                    {range(b.previousRange)}
                    {b.comparisonLabel && `（${b.comparisonLabel}）`}
                  </dd>
                </>
              )}
              {b.change && (
                <>
                  <dt>本期金額</dt>
                  <dd>{money(b.change.current)}</dd>
                  <dt>比較期金額</dt>
                  <dd>{money(b.change.previous)}</dd>
                  <dt>差額</dt>
                  <dd>{formatMoney(b.change.diff, currency, { sign: 'always' })}</dd>
                  <dt>變化率</dt>
                  <dd>
                    {b.change.pct === null
                      ? '比較期為 0，不計算百分比'
                      : `${b.change.diff > 0 ? '+' : b.change.diff < 0 ? '−' : ''}${formatPercent(Math.abs(b.change.pct), 1)}`}
                  </dd>
                </>
              )}
              <dt>納入交易</dt>
              <dd>
                {current.length} 筆{previous.length > 0 && `（比較期 ${previous.length} 筆）`}
              </dd>
            </dl>
          </section>

          <section className={styles.detailSection}>
            <h3 className={styles.detailHeading}>計算方式</h3>
            <p className={styles.formula}>{b.formula}</p>
          </section>

          {b.note && (
            <section className={styles.detailSection}>
              <p className={styles.note}>
                <Info size={16} aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} />
                {b.note}
              </p>
            </section>
          )}

          <section className={styles.detailSection}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
              <h3 className={styles.detailHeading} style={{ margin: 0 }}>
                相關交易
              </h3>
              {previous.length > 0 && (
                <div style={{ display: 'flex', gap: 4 }}>
                  <Button size="sm" variant={which === 'current' ? 'secondary' : 'ghost'} aria-pressed={which === 'current'} onClick={() => setWhich('current')}>
                    本期（{current.length}）
                  </Button>
                  <Button size="sm" variant={which === 'previous' ? 'secondary' : 'ghost'} aria-pressed={which === 'previous'} onClick={() => setWhich('previous')}>
                    比較期（{previous.length}）
                  </Button>
                </div>
              )}
            </div>
            {list.length === 0 ? (
              <p className={styles.note}>此期間沒有相關交易。</p>
            ) : (
              <div className={styles.txBox}>
                <TransactionList
                  transactions={list.slice(0, MAX_ROWS)}
                  categoryById={categoryById}
                  accountById={accountById}
                  currency={currency}
                  dateFormat={dateFormat}
                  ariaLabel="相關交易"
                />
                {list.length > MAX_ROWS && <div className={styles.moreRows}>另有 {list.length - MAX_ROWS} 筆未列出。</div>}
              </div>
            )}
          </section>
        </>
      )}
    </Modal>
  );
}
