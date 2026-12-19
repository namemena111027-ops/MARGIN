import { Table2, ChartColumn } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Line, Area, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '../../components/ui/Button';
import { Segmented } from '../../components/ui/misc';
import { dayOfMonth, formatMonthLabel, formatMonthShort, lastMonths, monthOf } from '../../domain/dates';
import { formatCompactMoney, formatMoney } from '../../domain/money';
import { dailySeries, monthlySeries, type DayPoint, type MonthPoint } from '../../domain/stats';
import type { CurrencyCode, ISODate, MonthKey, Transaction } from '../../domain/types';
import { useReducedMotion } from '../../hooks/motion';
import { useThemeColors } from '../../hooks/theme';
import { ChartTooltipBox } from './ChartTooltip';
import styles from './charts.module.css';

export type CashFlowRange = 'month' | '3' | '6' | '12';

const RANGE_OPTIONS: { value: CashFlowRange; label: string }[] = [
  { value: 'month', label: '本月' },
  { value: '3', label: '3 個月' },
  { value: '6', label: '6 個月' },
  { value: '12', label: '12 個月' },
];

interface TooltipLikeProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: unknown }>;
}

const AXIS_TICK = { fontSize: 12 } as const;

/**
 * Cash flow: monthly income / expense bars with a net line (one shared money
 * axis — never two scales), or, for a single month, cumulative income and
 * expense by day. Every number comes from domain/stats.
 */
export function CashFlowChart({
  transactions,
  month,
  today,
  currency,
  height = 235,
  defaultRange = '3',
  showRangeControl = true,
}: {
  transactions: readonly Transaction[];
  month: MonthKey;
  today: ISODate;
  currency: CurrencyCode;
  height?: number;
  defaultRange?: CashFlowRange;
  showRangeControl?: boolean;
}) {
  const [range, setRange] = useState<CashFlowRange>(defaultRange);
  const [showTable, setShowTable] = useState(false);
  const colors = useThemeColors();
  const reduced = useReducedMotion();
  const hatch = useId();

  const monthly = useMemo<MonthPoint[]>(
    () => (range === 'month' ? [] : monthlySeries(transactions, lastMonths(month, Number(range)))),
    [transactions, month, range],
  );
  const daily = useMemo(() => {
    if (range !== 'month') return [];
    const isCurrent = monthOf(today) === month;
    const lastDay = isCurrent ? dayOfMonth(today) : Infinity;
    const points = dailySeries(transactions, month);
    // Include pre-recorded entries in the same period as the totals. Do not
    // extend an empty, flat line into the rest of the current month.
    const lastEntry = points.reduce((last, d) => d.income || d.expense ? d.day : last, 0);
    return points.slice(0, Math.max(lastDay, lastEntry)).map((p) => ({
      ...p, future: p.day > lastDay, cumulativeNet: p.cumulativeIncome - p.cumulativeExpense,
    }));
  }, [transactions, month, today, range]);

  // Months without any record are gaps (null), not zeros, so the chart does not invent a $0 month.
  const monthlyChart = useMemo(
    () => monthly.map((p) => (p.count === 0 ? { month: p.month, income: null, expense: null, net: null } : p)),
    [monthly],
  );
  const hasData = range === 'month' ? daily.some((p) => p.income !== 0 || p.expense !== 0) : monthly.some((p) => p.count > 0);
  const tick = (v: number) => formatCompactMoney(v, currency);
  const money = (v: number) => formatMoney(v, currency);

  const legend =
    range === 'month'
      ? [
          { key: 'i', label: '累計收入', color: colors['chart-income'], shape: 'line' as const },
          { key: 'e', label: '累計支出', color: colors['chart-expense'], shape: 'line' as const },
          { key: 'n', label: '累計結餘', color: colors['chart-net'], shape: 'line' as const },
        ]
      : [
          { key: 'i', label: '收入', color: colors['chart-income'], shape: 'rect' as const },
          { key: 'e', label: '支出', color: colors['chart-expense'], shape: 'rect' as const },
          { key: 'n', label: '淨現金流', color: colors['chart-net'], shape: 'line' as const },
        ];

  const summary =
    range === 'month'
      ? `${formatMonthLabel(month)}每日累計收入、支出與結餘。`
      : `最近 ${range} 個月（${formatMonthShort(monthly[0]?.month ?? month)}–${formatMonthShort(month)}）每月收入、支出與淨現金流。`;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 8 }}>
        <div className={styles.legend} style={{ marginBottom: 0 }} aria-hidden="true">
          {legend.map((l) => (
            <span key={l.key} className={styles.legendItem}>
              <span className={l.shape === 'line' ? styles.keyLine : styles.keyRect} style={{ backgroundColor: l.color }} data-key={l.key} data-range={range} />
              {l.label}
            </span>
          ))}
        </div>
        {showRangeControl && <Segmented label="現金流期間" size="sm" value={range} options={RANGE_OPTIONS} onChange={setRange} />}
      </div>

      {!hasData ? (
        <p className={styles.note} style={{ height, display: 'grid', placeItems: 'center', margin: 0 }}>
          這段期間還沒有收入或支出紀錄。
        </p>
      ) : showTable ? (
        <CashFlowTable range={range} monthly={monthly} daily={daily} money={money} />
      ) : (
        <figure className={styles.chartWrap} style={{ height, margin: 0 }} aria-label={summary} role="img">
          <ResponsiveContainer width="100%" height="100%">
            {range === 'month' ? (
              <ComposedChart data={daily} margin={{ top: 16, right: 20, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="incomeWash" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={colors['chart-income']} stopOpacity={0.19} />
                    <stop offset="1" stopColor={colors['chart-income']} stopOpacity={0.015} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 4" vertical={false} stroke={colors['chart-grid']} />
                <XAxis
                  dataKey="day"
                  tickLine={false}
                  axisLine={{ stroke: colors['chart-axis'] }}
                  tick={{ ...AXIS_TICK, fill: colors['text-secondary'] }}
                  interval="preserveStartEnd"
                  minTickGap={20}
                  tickFormatter={(d: number) => `${d} 日`}
                />
                <YAxis width={48} tickLine={false} axisLine={false} tick={{ ...AXIS_TICK, fill: colors['text-secondary'] }} tickFormatter={tick} />
                <Tooltip
                  cursor={{ stroke: colors['chart-axis'], strokeWidth: 1 }}
                  content={(p: TooltipLikeProps) => {
                    const d = p.active ? (p.payload?.[0]?.payload as (DayPoint & { future: boolean }) | undefined) : undefined;
                    if (!d) return null;
                    return (
                      <ChartTooltipBox
                        title={`${formatMonthLabel(month)} ${d.day} 日${d.future ? "（預記）" : ""}`}
                        rows={[
                          { key: 'i', name: '累計收入', value: money(d.cumulativeIncome), color: colors['chart-income'], shape: 'line' },
                          { key: 'n', name: '累計結餘', value: money(d.cumulativeIncome - d.cumulativeExpense), color: colors['chart-net'], shape: 'line' },
                          { key: 'e', name: '累計支出', value: money(d.cumulativeExpense), color: colors['chart-expense'], shape: 'line' },
                        ]}
                        footer={d.expense !== 0 ? `當日支出 ${money(d.expense)}` : undefined}
                      />
                    );
                  }}
                />
                {daily.some((p) => p.future) && <ReferenceLine x={dayOfMonth(today)} stroke={colors['chart-axis']} strokeDasharray="3 3" label={{ value: '今天', position: 'insideTopRight', fontSize: 11, fill: colors['text-secondary'] }} />}
                <Area type="monotone" dataKey="cumulativeIncome" name="累計收入"
                  stroke={colors['chart-income']} strokeWidth={2.5} fill="url(#incomeWash)" fillOpacity={1}
                  dot={daily.length === 1} activeDot={{ r: 4 }} isAnimationActive={!reduced} animationDuration={320} animationBegin={0} />
                <Line type="monotone" dataKey="cumulativeExpense" name="累計支出"
                  stroke={colors['chart-expense']} strokeDasharray="8 4" strokeWidth={2.5}
                  dot={daily.length === 1} activeDot={{ r: 4 }} isAnimationActive={!reduced} animationDuration={320} animationBegin={0} />
                <Line type="monotone" dataKey="cumulativeNet" name="累計結餘"
                  stroke={colors['chart-net']} strokeDasharray="1 5" strokeLinecap="round" strokeWidth={2.6}
                  dot={daily.length === 1} activeDot={{ r: 4 }} isAnimationActive={!reduced} animationDuration={320} animationBegin={0} />
              </ComposedChart>
            ) : (
              <ComposedChart data={monthlyChart} margin={{ top: 8, right: 8, bottom: 0, left: 4 }} barGap={2} barCategoryGap="28%">
                <defs>
                  <pattern id={hatch} patternUnits="userSpaceOnUse" width="7" height="7">
                    <rect width="7" height="7" fill={colors['chart-expense']} />
                    <path d="M-1 1L1 -1 M0 7L7 0 M6 8L8 6" stroke={colors.surface} strokeWidth="1.5" />
                  </pattern>
                </defs>
                <CartesianGrid strokeDasharray="3 4" vertical={false} stroke={colors['chart-grid']} />
                <XAxis
                  dataKey="month"
                  tickLine={false}
                  axisLine={{ stroke: colors['chart-axis'] }}
                  tick={{ ...AXIS_TICK, fill: colors['text-secondary'] }}
                  tickFormatter={(m: string) => formatMonthShort(m)}
                  interval="preserveStartEnd"
                  minTickGap={4}
                />
                <YAxis width={48} tickLine={false} axisLine={false} tick={{ ...AXIS_TICK, fill: colors['text-secondary'] }} tickFormatter={tick} />
                <ReferenceLine y={0} stroke={colors['chart-axis']} />
                <Tooltip
                  cursor={{ fill: colors['chart-cursor'] }}
                  content={(p: TooltipLikeProps) => {
                    const key = p.active ? (p.payload?.[0]?.payload as { month?: string } | undefined)?.month : undefined;
                    const d = key ? monthly.find((x) => x.month === key) : undefined;
                    if (!d) return null;
                    return (
                      <ChartTooltipBox
                        title={formatMonthLabel(d.month)}
                        rows={[
                          { key: 'i', name: '收入', value: money(d.income), color: colors['chart-income'], shape: 'rect' },
                          { key: 'e', name: '支出', value: money(d.expense), color: colors['chart-expense'], shape: 'rect' },
                          { key: 'n', name: '淨現金流', value: formatMoney(d.net, currency, { sign: 'always' }), color: colors['chart-net'], shape: 'line' },
                        ]}
                        footer={d.count === 0 ? '此月份沒有紀錄' : undefined}
                      />
                    );
                  }}
                />
                <Bar dataKey="income" name="收入" fill={colors['chart-income']} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={!reduced} animationDuration={320} animationBegin={0} />
                <Bar dataKey="expense" name="支出" fill={`url(#${hatch})`} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={!reduced} animationDuration={320} animationBegin={0} />
                <Line
                  type="monotone"
                  dataKey="net"
                  name="淨現金流"
                  stroke={colors['chart-net']}
                  strokeWidth={2}
                  dot={{ r: 3, strokeWidth: 2, stroke: colors.surface, fill: colors['chart-net'] }}
                  activeDot={{ r: 5, strokeWidth: 2, stroke: colors.surface }}
                  isAnimationActive={!reduced}
                  animationDuration={320} animationBegin={0}
                />
              </ComposedChart>
            )}
          </ResponsiveContainer>
        </figure>
      )}

      {hasData && (
        <div className={styles.tableToggle}>
          <Button
            size="sm"
            variant="ghost"
            icon={showTable ? <ChartColumn size={14} aria-hidden="true" /> : <Table2 size={14} aria-hidden="true" />}
            onClick={() => setShowTable((v) => !v)}
            aria-pressed={showTable}
          >
            {showTable ? '顯示圖表' : '以表格檢視'}
          </Button>
        </div>
      )}
    </div>
  );
}

function CashFlowTable({
  range,
  monthly,
  daily,
  money,
}: {
  range: CashFlowRange;
  monthly: MonthPoint[];
  daily: (DayPoint & { future: boolean })[];
  money: (v: number) => string;
}) {
  if (range === 'month') {
    const rows = daily.filter((d) => d.income !== 0 || d.expense !== 0);
    return (
      <div style={{ maxHeight: 320, overflow: 'auto' }}>
        <table className={styles.dataTable}>
          <caption className="sr-only">每日收入與支出</caption>
          <thead>
            <tr>
              <th scope="col">日期</th>
              <th scope="col">當日收入</th>
              <th scope="col">當日支出</th>
              <th scope="col">累計收入</th>
              <th scope="col">累計支出</th>
              <th scope="col">累計結餘</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.date}>
                <td>{d.day} 日{d.future ? "（預記）" : ""}</td>
                <td>{money(d.income)}</td>
                <td>{money(d.expense)}</td>
                <td>{money(d.cumulativeIncome)}</td>
                <td>{money(d.cumulativeExpense)}</td>
                <td>{money(d.cumulativeIncome - d.cumulativeExpense)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <div style={{ overflowX: 'auto' }}>
      <table className={styles.dataTable}>
        <caption className="sr-only">每月收入、支出與淨現金流</caption>
        <thead>
          <tr>
            <th scope="col">月份</th>
            <th scope="col">收入</th>
            <th scope="col">支出</th>
            <th scope="col">淨現金流</th>
          </tr>
        </thead>
        <tbody>
          {monthly.map((m) => (
            <tr key={m.month}>
              <td>{formatMonthShort(m.month)}</td>
              <td>{money(m.income)}</td>
              <td>{money(m.expense)}</td>
              <td>{m.net > 0 ? '+' : m.net < 0 ? '−' : ''}{money(Math.abs(m.net))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
