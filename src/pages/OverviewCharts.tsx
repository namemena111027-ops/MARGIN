import { ArrowRight, Receipt } from 'lucide-react';
import { useMemo } from 'react';
import { navigate } from '../app/router';
import { Card, EmptyState } from '../components/ui/misc';
import { formatMoney } from '../domain/money';
import { CashFlowChart } from '../features/charts/CashFlowChart';
import { buildDonutSlices, SpendingDonut } from '../features/charts/SpendingDonut';
import { useLookups, useSettings, type useMonthAnalytics } from '../features/shared/hooks';
import { useAppData } from '../store/store';
import home from './Overview.module.css';
import styles from './pages.module.css';

export default function OverviewCharts({ analytics: a, isFuture }: {
  analytics: ReturnType<typeof useMonthAnalytics>;
  isFuture: boolean;
}) {
  const transactions = useAppData(d => d.transactions);
  const { categoryById } = useLookups();
  const { currency } = useSettings();
  const money = (v: number) => formatMoney(v, currency);
  const slices = useMemo(() => buildDonutSlices(a.categories, categoryById), [a.categories, categoryById]);
  const credits = a.categories.filter(c => c.net < 0);
  return (
    <div className={home.charts}>
      <Card title="收支趨勢" id="cashflow">
        <CashFlowChart transactions={transactions} month={a.month} today={a.today} currency={currency} height={216}
          defaultRange={a.current.count > 0 && !isFuture ? 'month' : '3'} />
      </Card>
      <Card
        title="支出分類"
        id="breakdown"
        actions={
          <button type="button" className={styles.linkButton} onClick={() => navigate('insights')}>
            完整分析 <ArrowRight size={14} aria-hidden="true" />
          </button>
        }
      >
        {credits.length > 0 && (
          <div className={home.credits}>
            圓環只計正淨支出。下列分類淨退款已從總支出扣除
            {credits.map((row) => (
              <button key={row.categoryId} className={styles.linkButton}
                onClick={() => navigate('transactions', { month: a.month, category: row.categoryId, type: 'expense,refund' })}>
                {categoryById.get(row.categoryId)?.name ?? '其他'} {money(row.net)}
              </button>
            ))}
          </div>
        )}
        {slices.length === 0 && credits.length === 0 ? (
          <EmptyState compact icon={<Receipt size={20} />} title="本月尚無支出">
            新增支出後，這裡會顯示各分類的金額與占比。
          </EmptyState>
        ) : (
          slices.length > 0 && <SpendingDonut
            slices={slices}
            total={slices.reduce((sum, slice) => sum + slice.value, 0)}
            centerLabel={credits.length ? '正淨支出' : '本月支出'}
            currency={currency}
            onSelect={(s) => navigate('transactions', { month: a.month, category: s.categoryIds.join(','), type: 'expense,refund' })}
          />
        )}
      </Card>
    </div>
  );
}
