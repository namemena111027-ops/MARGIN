import { ChartColumn, Table2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '../../components/ui/Button';
import { formatMonthLabel, formatMonthShort, lastMonths, monthOf } from '../../domain/dates';
import { formatCompactMoney, formatMoney } from '../../domain/money';
import { categorySpending } from '../../domain/stats';
import type { CurrencyCode, MonthKey, Transaction } from '../../domain/types';
import { useReducedMotion } from '../../hooks/motion';
import { useThemeColors } from '../../hooks/theme';
import { ChartTooltipBox } from './ChartTooltip';
import styles from './charts.module.css';

interface Point {
  month: MonthKey;
  value: number;
  count: number;
}

interface TooltipLikeProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: unknown }>;
}

/** Net spending of one category per month (single series, so no legend; the title names it). */
export function CategoryTrendChart({
  transactions,
  categoryId,
  categoryName,
  color,
  month,
  months,
  currency,
  height = 220,
}: {
  transactions: readonly Transaction[];
  categoryId: string;
  categoryName: string;
  color: string;
  month: MonthKey;
  months: number;
  currency: CurrencyCode;
  height?: number;
}) {
  const colors = useThemeColors();
  const reduced = useReducedMotion();
  const [table, setTable] = useState(false);
  const data = useMemo<Point[]>(() => {
    const keys = lastMonths(month, months);
    const buckets = new Map<MonthKey, Transaction[]>(keys.map((k) => [k, []]));
    for (const t of transactions) {
      if (t.categoryId !== categoryId) continue;
      buckets.get(monthOf(t.date))?.push(t);
    }
    return keys.map((k) => {
      const s = categorySpending(buckets.get(k) ?? [])[0];
      return { month: k, value: s?.net ?? 0, count: s?.count ?? 0 };
    });
  }, [transactions, categoryId, month, months]);
  const withData = data.filter((d) => d.count > 0);
  const avg = withData.length > 0 ? Math.round(withData.reduce((s, d) => s + d.value, 0) / withData.length) : null;
  const money = (v: number) => formatMoney(v, currency);

  if (withData.length === 0) {
    return <p className={styles.note} style={{ height, display: 'grid', placeItems: 'center', margin: 0 }}>這段期間沒有「{categoryName}」的支出。</p>;
  }

  return (
    <div>
      {table ? (
        <table className={styles.dataTable}>
          <caption className="sr-only">{categoryName}每月支出</caption>
          <thead>
            <tr>
              <th scope="col">月份</th>
              <th scope="col">淨支出</th>
              <th scope="col">筆數</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.month}>
                <td>{formatMonthShort(d.month)}</td>
                <td>{money(d.value)}</td>
                <td>{d.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <figure
          className={styles.chartWrap}
          style={{ height, margin: 0 }}
          role="img"
          aria-label={`${categoryName}最近 ${months} 個月支出：${data.map((d) => `${formatMonthShort(d.month)} ${money(d.value)}`).join('、')}`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 4 }} barCategoryGap="30%">
              <CartesianGrid vertical={false} stroke={colors['chart-grid']} />
              <XAxis dataKey="month" tickLine={false} axisLine={{ stroke: colors['chart-axis'] }} tick={{ fontSize: 12, fill: colors['text-secondary'] }} tickFormatter={(m: string) => formatMonthShort(m)} interval={0} />
              <YAxis width={56} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: colors['text-secondary'] }} tickFormatter={(v: number) => formatCompactMoney(v, currency)} />
              {avg !== null && (
                <ReferenceLine y={avg} stroke={colors['text-tertiary']} strokeDasharray="4 4" ifOverflow="extendDomain" />
              )}
              <Tooltip
                cursor={{ fill: colors['chart-cursor'] }}
                content={(p: TooltipLikeProps) => {
                  const d = p.active ? (p.payload?.[0]?.payload as Point | undefined) : undefined;
                  if (!d) return null;
                  return <ChartTooltipBox title={formatMonthLabel(d.month)} rows={[{ key: 'v', name: categoryName, value: money(d.value), color, shape: 'rect' }]} footer={`${d.count} 筆支出`} />;
                }}
              />
              <Bar dataKey="value" fill={color} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={!reduced} animationDuration={420} />
            </BarChart>
          </ResponsiveContainer>
        </figure>
      )}
      <div className={styles.tableToggle} style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <span className={styles.note} style={{ margin: 0 }}>
          {avg !== null && `虛線：有資料的 ${withData.length} 個月平均 ${money(avg)}`}
        </span>
        <Button size="sm" variant="ghost" aria-pressed={table} icon={table ? <ChartColumn size={14} aria-hidden="true" /> : <Table2 size={14} aria-hidden="true" />} onClick={() => setTable((v) => !v)}>
          {table ? '顯示圖表' : '以表格檢視'}
        </Button>
      </div>
    </div>
  );
}
