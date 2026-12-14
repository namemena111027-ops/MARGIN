import { ArrowDown, ArrowUp, Crown, Hash, Receipt, Store } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { navigate } from '../app/router';
import { SelectInput } from '../components/ui/Field';
import { Card, ColorDot, EmptyState, Segmented } from '../components/ui/misc';
import { formatDate, formatMonthLabel } from '../domain/dates';
import { generateInsights, type Insight } from '../domain/insights';
import { formatMoney, formatPercent } from '../domain/money';
import { categorySpending, compareValues, inRange, largestExpense, topMerchants, type Change } from '../domain/stats';
import { CashFlowChart } from '../features/charts/CashFlowChart';
import { CategoryTrendChart } from '../features/charts/CategoryTrendChart';
import { InsightDetailModal } from '../features/insights/InsightDetailModal';
import { InsightList } from '../features/insights/InsightList';
import { useLookups, useMonthAnalytics, useSettings } from '../features/shared/hooks';
import { categoryColor, useThemeColors } from '../hooks/theme';
import { useAppData } from '../store/store';
import { ui } from '../store/ui';
import styles from './pages.module.css';
import s from './InsightsPage.module.css';

type SortCol = 'current' | 'diff' | 'count';

type Polarity = 'up-bad' | 'up-good' | 'neutral';

function ChangeCell({ change, money, polarity = 'up-bad' }: { change: Change; money: (v: number) => string; polarity?: Polarity }) {
  if (change.diff === 0) return <span className={s.flat}>持平</span>;
  const up = change.diff > 0;
  const cls = polarity === 'neutral' ? s.flat : (up === (polarity === 'up-bad')) ? s.up : s.down;
  return (
    <span className={cls}>
      {up ? <ArrowUp size={12} aria-hidden="true" /> : <ArrowDown size={12} aria-hidden="true" />}
      {up ? '增加' : '減少'} {money(Math.abs(change.diff))}
      {change.pct !== null ? `（${formatPercent(Math.abs(change.pct))}）` : ''}
    </span>
  );
}

export default function InsightsPage() {
  const a = useMonthAnalytics();
  const { currency, dateFormat } = useSettings();
  const { categories, categoryById } = useLookups();
  const transactions = useAppData((d) => d.transactions);
  const budgets = useAppData((d) => d.budgets);
  const colors = useThemeColors();
  const [openInsight, setOpenInsight] = useState<Insight | null>(null);
  const [sortCol, setSortCol] = useState<SortCol>('current');
  const [trendMonths, setTrendMonths] = useState<'6' | '12'>('6');
  const money = (v: number) => formatMoney(v, currency);

  const insights = useMemo(
    () => generateInsights(transactions, { month: a.month, today: a.today, currency, categories, budgets }),
    [transactions, a.month, a.today, currency, categories, budgets],
  );

  const { current: currentRange, previous: previousRange } = a.comparison;
  const prevTx = useMemo(() => inRange(transactions, previousRange), [transactions, previousRange]);
  const curTx = useMemo(() => inRange(transactions, currentRange), [transactions, currentRange]);

  const categoryRows = useMemo(() => {
    const cur = categorySpending(curTx);
    const prev = categorySpending(prevTx);
    const ids = new Set([...cur.map((c) => c.categoryId), ...prev.map((c) => c.categoryId)]);
    const rows = [...ids].map((id) => {
      const c = cur.find((x) => x.categoryId === id);
      const p = prev.find((x) => x.categoryId === id);
      return { id, category: categoryById.get(id), change: compareValues(c?.net ?? 0, p?.net ?? 0), share: c?.share ?? null, count: c?.count ?? 0 };
    });
    return rows.sort((x, y) =>
      sortCol === 'current' ? y.change.current - x.change.current : sortCol === 'diff' ? y.change.diff - x.change.diff : y.count - x.count,
    );
  }, [curTx, prevTx, categoryById, sortCol]);

  const expenseCategoriesWithData = categoryRows.filter((r) => r.category && r.category.kind === 'expense');
  const [trendCategory, setTrendCategory] = useState<string>('');
  const trendId = trendCategory || expenseCategoriesWithData[0]?.id || categories.find((c) => c.kind === 'expense')?.id || '';
  const trendCat = categoryById.get(trendId);

  const rankings = useMemo(() => {
    const monthSpend = a.categories.filter((c) => c.net > 0);
    const topCat = monthSpend[0];
    const freqCat = [...a.categories].sort((x, y) => y.count - x.count)[0];
    const largest = largestExpense(a.monthTx);
    const merchant = topMerchants(a.monthTx, 1)[0];
    return { topCat, freqCat, largest, merchant };
  }, [a.categories, a.monthTx]);

  const cmpRows: { label: string; change: Change; format: (v: number) => string; note?: string; polarity: Polarity }[] = [
    { label: '收入', change: compareValues(a.current.income, a.previous.income), format: money, polarity: 'up-good' },
    { label: '總支出', change: compareValues(a.current.expense, a.previous.expense), format: money, note: '已扣除退款', polarity: 'up-bad' },
    { label: '淨現金流', change: compareValues(a.current.net, a.previous.net), format: (v) => formatMoney(v, currency, { sign: 'always' }), polarity: 'up-good' },
    { label: '交易筆數', change: compareValues(a.current.count, a.previous.count), format: (v) => `${v} 筆`, note: '含轉帳', polarity: 'neutral' },
  ];

  if (transactions.length === 0) {
    return (
      <Card>
        <EmptyState icon={<Receipt size={24} />} title="還沒有資料可以分析">
          目前資料不足，累積更多交易後即可查看消費趨勢。
        </EmptyState>
      </Card>
    );
  }

  const rankCard = (icon: ReactNode, label: string, value: ReactNode, detail: ReactNode, testId: string) => (
    <div className={s.rank} data-testid={testId}>
      <span className={s.rankIcon} aria-hidden="true">
        {icon}
      </span>
      <span className={s.rankLabel}>{label}</span>
      <span className={s.rankValue}>{value}</span>
      <span className={s.rankDetail}>{detail}</span>
    </div>
  );

  return (
    <div className={styles.stack}>
      <p className={styles.pageIntroText}>
        {formatMonthLabel(a.month)}・比較基準：{a.comparison.label}
        {a.comparison.partial && `（本月計至 ${formatDate(a.today, dateFormat)}，與上月相同天數比較）`}
        。所有數字皆可追溯到交易明細；分析只描述資料，不推論原因。
      </p>

      <div className={styles.grid}>
        <Card className={styles.span7} title="資料洞察" subtitle="點選查看計算方式與相關交易" id="all-insights">
          {insights.status === 'insufficient' ? (
            <p className={styles.muted} data-testid="insights-insufficient">
              {insights.reason}
            </p>
          ) : (
            <InsightList insights={insights.insights} onOpen={setOpenInsight} />
          )}
        </Card>
        <Card className={styles.span5} title="月份比較" subtitle={`${formatMonthLabel(a.month)} vs ${a.comparison.label}`} id="month-compare">
          <table className={s.cmpTable}>
            <caption className="sr-only">本期與{a.comparison.label}比較</caption>
            <thead>
              <tr>
                <th scope="col">項目</th>
                <th scope="col">本期</th>
                <th scope="col">比較期</th>
              </tr>
            </thead>
            <tbody>
              {cmpRows.map((r) => (
                <tr key={r.label}>
                  <th scope="row">
                    {r.label}
                    {r.note && <span className={s.cmpNote}>{r.note}</span>}
                  </th>
                  <td>
                    <span className={s.cmpValue}>{r.format(r.change.current)}</span>
                    {a.hasPreviousData && <ChangeCell change={r.change} polarity={r.polarity} money={(v) => r.format(v).replace(/^[+-]/, '')} />}
                  </td>
                  <td className={s.cmpPrev}>{a.hasPreviousData ? r.format(r.change.previous) : '—'}</td>
                </tr>
              ))}
              <tr>
                <th scope="row">儲蓄率</th>
                <td>
                  <span className={s.cmpValue}>{a.current.savingsRate === null ? '無收入' : formatPercent(a.current.savingsRate, 1)}</span>
                </td>
                <td className={s.cmpPrev}>{!a.hasPreviousData ? '—' : a.previous.savingsRate === null ? '無收入' : formatPercent(a.previous.savingsRate, 1)}</td>
              </tr>
            </tbody>
          </table>
          {!a.hasPreviousData && <p className={styles.caption} style={{ marginTop: 12 }}>比較期沒有任何紀錄，因此不顯示增減與百分比。</p>}
        </Card>
      </div>

      <Card title="排行" subtitle={formatMonthLabel(a.month)} id="rankings">
        <div className={s.ranks}>
          {rankCard(
            <Crown size={16} />,
            '支出最高分類',
            rankings.topCat ? categoryById.get(rankings.topCat.categoryId)?.name ?? '未分類' : '—',
            rankings.topCat ? `${money(rankings.topCat.net)}・占 ${formatPercent(rankings.topCat.share ?? 0)}` : '本月尚無支出',
            'rank-top-category',
          )}
          {rankCard(
            <Hash size={16} />,
            '消費次數最多分類',
            rankings.freqCat && rankings.freqCat.count > 0 ? categoryById.get(rankings.freqCat.categoryId)?.name ?? '未分類' : '—',
            rankings.freqCat && rankings.freqCat.count > 0 ? `${rankings.freqCat.count} 筆・${money(rankings.freqCat.net)}` : '本月尚無支出',
            'rank-frequent-category',
          )}
          {rankCard(
            <Receipt size={16} />,
            '單筆最高支出',
            rankings.largest ? (
              <button type="button" className={s.rankLink} onClick={() => ui.openTransactionForm({ mode: 'edit', id: rankings.largest!.id })}>
                {rankings.largest.title}
              </button>
            ) : (
              '—'
            ),
            rankings.largest ? `${money(rankings.largest.amount)}・${formatDate(rankings.largest.date, dateFormat)}` : '本月尚無支出',
            'rank-largest',
          )}
          {rankCard(
            <Store size={16} />,
            '最常出現的名稱／商家',
            rankings.merchant ? rankings.merchant.title : '—',
            rankings.merchant ? `${rankings.merchant.count} 次・合計 ${money(rankings.merchant.amount)}` : '本月尚無支出',
            'rank-merchant',
          )}
        </div>
        <p className={styles.caption} style={{ marginTop: 12 }}>
          名稱／商家以支出的交易名稱統計（忽略大小寫與多餘空白）。分類金額為淨支出（支出 − 退款）。
        </p>
      </Card>

      <Card title="收支趨勢" subtitle="每月收入、支出與淨現金流" id="trend">
        <CashFlowChart transactions={transactions} month={a.month} today={a.today} currency={currency} defaultRange="6" height={280} />
      </Card>

      <div className={styles.grid}>
        <Card
          className={styles.span7}
          title="分類分析"
          subtitle={`本期 vs ${a.comparison.label}`}
          id="category-analysis"
          flush
          actions={
            <SelectInput aria-label="分類排序" size_="sm" value={sortCol} onChange={(e) => setSortCol(e.target.value as SortCol)} style={{ width: 'auto' }}>
              <option value="current">依本期金額</option>
              <option value="diff">依增加金額</option>
              <option value="count">依筆數</option>
            </SelectInput>
          }
        >
          {categoryRows.length === 0 ? (
            <p className={styles.muted} style={{ padding: '0 20px 20px' }}>
              本期與比較期都沒有支出。
            </p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className={s.catTable}>
                <caption className="sr-only">分類支出比較</caption>
                <thead>
                  <tr>
                    <th scope="col">分類</th>
                    <th scope="col" className={s.num}>
                      本期
                    </th>
                    <th scope="col" className={s.num}>
                      占比
                    </th>
                    <th scope="col" className={s.num}>
                      比較期
                    </th>
                    <th scope="col">變化</th>
                    <th scope="col" className={s.num}>
                      筆數
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {categoryRows.map((r) => (
                    <tr key={r.id}>
                      <th scope="row">
                        <button
                          type="button"
                          className={s.catBtn}
                          onClick={() => navigate('transactions', { month: a.month, category: r.id, type: 'expense,refund' })}
                        >
                          <ColorDot colorSlot={r.category?.colorSlot ?? -1} />
                          {r.category?.name ?? '未分類'}
                        </button>
                      </th>
                      <td className={s.num}>{money(r.change.current)}</td>
                      <td className={s.num}>{r.share === null ? '—' : formatPercent(r.share, 1)}</td>
                      <td className={s.num}>{money(r.change.previous)}</td>
                      <td>
                        {r.change.previous === 0 && r.change.current !== 0 ? (
                          <span className={s.flat}>比較期無此分類</span>
                        ) : (
                          <ChangeCell change={r.change} money={money} />
                        )}
                      </td>
                      <td className={s.num}>{r.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card
          className={styles.span5}
          title={`分類趨勢：${trendCat?.name ?? '—'}`}
          id="category-trend"
          actions={<Segmented label="趨勢期間" size="sm" value={trendMonths} onChange={setTrendMonths} options={[{ value: '6', label: '6 個月' }, { value: '12', label: '12 個月' }]} />}
        >
          <div style={{ marginBottom: 12 }}>
            <SelectInput aria-label="選擇分類" size_="sm" value={trendId} onChange={(e) => setTrendCategory(e.target.value)}>
              {categories
                .filter((c) => c.kind === 'expense')
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </SelectInput>
          </div>
          {trendCat && (
            <CategoryTrendChart
              transactions={transactions}
              categoryId={trendCat.id}
              categoryName={trendCat.name}
              color={categoryColor(colors, trendCat.colorSlot)}
              month={a.month}
              months={Number(trendMonths)}
              currency={currency}
            />
          )}
        </Card>
      </div>

      <InsightDetailModal insight={openInsight} onClose={() => setOpenInsight(null)} />
    </div>
  );
}
