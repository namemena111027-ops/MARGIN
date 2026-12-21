import { ArrowDownRight, ArrowRight, ArrowUpRight, Calculator, ChevronRight, PenLine, Minus, PiggyBank, Plus, Receipt, Target, Wallet } from 'lucide-react';
import { Component, lazy, Suspense, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { durationMs, prefersReducedMotion } from '../hooks/motion';
import { navigate } from '../app/router';
import { AnimatedNumber } from '../components/ui/AnimatedNumber';
import { Button } from '../components/ui/Button';
import { BudgetLevelBadge, Card, EmptyState, ProgressBar, Skeleton } from '../components/ui/misc';
import { budgetStatus, effectiveOverall } from '../domain/budget';
import { formatDate, formatMonthLabel, monthOf } from '../domain/dates';
import { generateInsights, type Insight } from '../domain/insights';
import { formatMoney, formatPercent } from '../domain/money';
import { dailyAllowance, fixedExpensesSoFar, projectMonthEnd } from '../domain/projection';
import { compareValues, type Change } from '../domain/stats';
import type { CurrencyCode } from '../domain/types';
import { BudgetMeter, BudgetProgressList, categoryBudgetRows } from '../features/budgets/BudgetProgressList';
import { InsightDetailModal } from '../features/insights/InsightDetailModal';
import { InsightList } from '../features/insights/InsightList';
import { useLookups, useMonthAnalytics, useSettings } from '../features/shared/hooks';
import { TransactionGlyph, TransactionList } from '../features/transactions/TransactionList';
import { QuickExpense } from '../features/transactions/QuickExpense';
import { useAppData } from '../store/store';
import { toast, ui } from '../store/ui';
import { sortTransactions } from '../domain/query';
import styles from './pages.module.css';
import { MetricSheet, type Metric } from './MetricSheet';
import home from './Overview.module.css';

// Recording and reading a balance must not wait for the plotting library.
const OverviewCharts = lazy(() => import('./OverviewCharts'));

class ChartBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Card title="圖表暫時無法顯示">
        <p role="alert">仍可記帳與核對收支。請確認網路連線後重新載入頁面。</p>
        <Button onClick={() => navigate('transactions')}>查看交易紀錄</Button>
      </Card>
    );
  }
}

type Polarity = 'up-good' | 'down-good' | 'neutral';

function Delta({ change, polarity, label, format }: { change: Change | null; polarity: Polarity; label: string; format: (v: number) => string }) {
  if (!change) return <span className={styles.kpiDelta}>上期資料不足</span>;
  const { diff, pct } = change;
  const Icon = diff > 0 ? ArrowUpRight : diff < 0 ? ArrowDownRight : Minus;
  const good = polarity === 'neutral' || diff === 0 ? null : (diff > 0) === (polarity === 'up-good');
  const toneClass = good === null ? '' : good ? styles.deltaGood : styles.deltaBad;
  const pctText = pct === null ? '' : ` · ${formatPercent(Math.abs(pct))}`;
  return (
    <span className={styles.kpiDelta} title={`較${label}`}>
      <span data-decline={good === false} className={`${styles.deltaUp} ${toneClass}`}>
        <Icon size={14} aria-hidden="true" />
        {diff === 0 ? '持平' : `${diff > 0 ? '+' : '−'}${format(Math.abs(diff))}${pctText}`}
      </span>
      <span className="sr-only">較{label}</span>
    </span>
  );
}

function Kpi({
  label,
  icon,
  iconTone,
  value,
  format,
  children,
  testId,
  onClick,
}: {
  label: string;
  icon: ReactNode;
  iconTone: string;
  value: number | null;
  format: (v: number) => string;
  children: ReactNode;
  testId: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className={home.stat} data-landscape={testId === 'kpi-net' ? '' : undefined} data-testid={testId} aria-haspopup="dialog" onClick={onClick}>
      <span className={styles.kpiLabel}>
        <span className={styles.kpiIcon} style={{ background: `color-mix(in srgb, ${iconTone} 14%, transparent)`, color: iconTone }} aria-hidden="true">
          {icon}
        </span>
        {label} <ChevronRight className={home.chevron} size={15} aria-hidden />
      </span>
      <span className={home.number} data-long={value !== null && format(value).length > 10}>{value === null ? '—' : <AnimatedNumber value={value} format={format} />}</span>
      {children}
    </button>
  );
}

export default function OverviewPage() {
  const a = useMonthAnalytics();
  const { currency, dateFormat } = useSettings();
  const { categoryById, accountById, categories } = useLookups();
  const transactions = useAppData((d) => d.transactions);
  const budgets = useAppData((d) => d.budgets);
  const goals = useAppData((d) => d.goals);
  const [openInsight, setOpenInsight] = useState<Insight | null>(null);
  const money = (v: number) => formatMoney(v, currency);
  const signed = (v: number) => formatMoney(v, currency, { sign: 'always' });

  const insights = useMemo(
    () => generateInsights(transactions, { month: a.month, today: a.today, currency, categories, budgets }),
    [transactions, a.month, a.today, currency, categories, budgets],
  );
  const budgetRows = useMemo(() => categoryBudgetRows(a.monthBudgets, a.categories, categoryById), [a.monthBudgets, a.categories, categoryById]);
  const recent = useMemo(() => sortTransactions(a.monthTx, 'date-desc').slice(0, 7), [a.monthTx]);

  const [metric, setMetric] = useState<Metric>('net');
  const [showDetail, setShowDetail] = useState(false);
  function inspect(key: Metric) {
    setMetric(key);
    setShowDetail(true);
  }
  const [quick, setQuick] = useState(false);
  // Measure the actual displacement once, including an interrupted movement.
  const reports = useRef<HTMLDivElement>(null);
  const previousTop = useRef<number | undefined>(undefined);
  const receiptNotice = useRef<number | undefined>(undefined);
  function changeQuick(next: boolean) {
    if (next && receiptNotice.current !== undefined) {
      toast.dismiss(receiptNotice.current);
      receiptNotice.current = undefined;
    }
    previousTop.current = reports.current?.getBoundingClientRect().top;
    setQuick(next);
  }
  useLayoutEffect(() => {
    const group = reports.current;
    const before = previousTop.current;
    previousTop.current = undefined;
    if (!group?.animate || before === undefined || prefersReducedMotion()) return;
    const travel = before - group.getBoundingClientRect().top;
    if (!travel) return;
    const style = getComputedStyle(group);
    const shift = group.animate([{ transform: `translateY(${travel}px)` }, { transform: 'none' }],
      { duration: durationMs(style, '--dur-panel'), easing: style.getPropertyValue('--ease-shift').trim() });
    return () => shift.cancel();
  }, [quick]);

  const [savedId, setSavedId] = useState('');
  const saved = a.monthTx.find((t) => t.id === savedId && t.type === 'expense');
  const spent = saved && a.categories.find((item) => item.categoryId === saved.categoryId);
  const receipt = useRef<HTMLButtonElement>(null);
  const source = useRef<DOMRect | undefined>(undefined);

  // Only the real category marker travels. Amounts never interpolate through
  // intermediate numbers, and a failed commit never starts this transition.
  useLayoutEffect(() => {
    const start = source.current;
    source.current = undefined;
    const glyph = receipt.current?.firstElementChild;
    if (!start || !glyph?.animate || prefersReducedMotion()) return;
    const end = glyph.getBoundingClientRect();
    if (!end.width || Math.abs(start.top - end.top) > innerHeight / 2) return;
    const tokens = getComputedStyle(glyph);
    const flight = glyph.animate([
      { transform: `translate(${start.left - end.left}px, ${start.top - end.top}px) scale(${start.width / end.width})` },
      { transform: 'none' },
    ], {
      duration: durationMs(tokens, '--dur-slow'),
      easing: tokens.getPropertyValue('--ease-travel').trim(),
    });
    return () => flight.cancel();
  }, [savedId]);

  function onSaved(id: string, origin?: DOMRect, noticeId?: number) {
    receiptNotice.current = noticeId;
    source.current = origin;
    changeQuick(false);
    setSavedId(id);
    requestAnimationFrame(() => {
      const target = document.getElementById('expense-receipt') ?? document.getElementById('month-summary');
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'nearest' });
    });
  }

  if (transactions.length === 0) return <QuickExpense first onSaved={onSaved} />;

  const prev = a.hasPreviousData ? a.previous : null;
  const label = a.comparison.label;
  const savingsChange =
    prev && a.current.savingsRate !== null && prev.savingsRate !== null
      ? { ...compareValues(Math.round(a.current.savingsRate * 1000), Math.round(prev.savingsRate * 1000)), pct: null }
      : null;
  const monthLabel = formatMonthLabel(a.month);
  const limit = effectiveOverall(a.monthBudgets);
  const budget = limit && budgetStatus(limit.amount, a.totals.expense);
  const isFuture = a.month > monthOf(a.today);

  return (
    <div className={styles.stack}>
      <section id="month-summary" tabIndex={-1} className={home.summary} aria-label="本月關鍵數字">
        <Kpi label="本月淨結餘" icon={<Wallet size={16} />} iconTone="var(--accent)" value={a.totals.net} format={signed} testId="kpi-net" onClick={() => inspect('net')}>
          <span className={styles.kpiDelta}>收入 − 支出，不含轉帳</span>
        </Kpi>
        <div className={home.breakout}>
        <Kpi label="本月收入" icon={<ArrowDownRight size={16} />} iconTone="var(--income)" value={a.totals.income} format={money} testId="kpi-income" onClick={() => inspect('income')}>
          <Delta change={prev ? compareValues(a.current.income, prev.income) : null} polarity="up-good" label={label} format={money} />
        </Kpi>
        <Kpi label="本月支出" icon={<ArrowUpRight size={16} />} iconTone="var(--expense)" value={a.totals.expense} format={money} testId="kpi-expense" onClick={() => inspect('expense')}>
          {prev ? (
            <Delta change={compareValues(a.current.expense, prev.expense)} polarity="down-good" label={label} format={money} />
          ) : (
            <span className={styles.kpiDelta}>{a.totals.refunds > 0 ? `已扣除退款 ${money(a.totals.refunds)}` : '上月無資料可比較'}</span>
          )}
        </Kpi>
        <Kpi
          label="儲蓄率"
          icon={<PiggyBank size={16} />}
          iconTone="var(--info)"
          value={a.totals.savingsRate === null ? null : Math.round(a.totals.savingsRate * 1000)}
          format={(v) => formatPercent(v / 1000, 1)}
          testId="kpi-savings-rate" onClick={() => inspect('savingsRate')}
        >
          {a.totals.savingsRate === null ? (
            <span className={styles.kpiDelta}>本月尚無收入，無法計算</span>
          ) : savingsChange ? (
            <Delta change={savingsChange} polarity="up-good" label={label} format={(v) => `${(v / 10).toFixed(1)} 百分點`} />
          ) : (
            <span className={styles.kpiDelta}>淨現金流 ÷ 收入</span>
          )}
        </Kpi>
        </div>
        <div className={home.period}>
          <button className={home.balance} data-over={!!budget?.over} type="button" onClick={() => navigate('budgets')}>
            {budget ? `${budget.over ? '已超支' : '預算剩餘'} ${money(Math.abs(budget.remaining))}` : '設定本月預算'}
            <ArrowRight size={14} aria-hidden="true" />
          </button>
          <button className={home.balance} type="button" aria-expanded={quick} onClick={() => {
            changeQuick(!quick);
            if (!quick) requestAnimationFrame(() => {
              const touch = window.matchMedia('(pointer: coarse)').matches;
              const target = document.getElementById(touch ? 'quick-expense' : 'expense-line');
              target?.focus({ preventScroll: true });
              target?.scrollIntoView({ block: 'nearest' });
            });
          }}><PenLine size={14} aria-hidden="true" />{quick ? '收起記帳' : '快速記帳'}</button>
          <span>{a.comparison.partial ? `截至 ${formatDate(a.today, dateFormat)}` : monthLabel} · {prev ? `相較${label}` : '上期資料不足'}
          {a.futureCount > 0 && ` · 總額含 ${a.futureCount} 筆未來交易，比較僅計至區間末日`}
          </span>
        </div>
      </section>
      <MetricSheet metric={metric} analytics={a} currency={currency} dateFormat={dateFormat}
        open={showDetail} onClose={() => setShowDetail(false)} />
      {quick ? <QuickExpense first={false} onSaved={onSaved} /> : saved && spent && (
        <button ref={receipt} id="expense-receipt" key={saved.id} className={home.receipt}
          onClick={() => ui.openTransactionForm({ mode: 'edit', id: saved.id })}>
          <TransactionGlyph t={saved} categoryById={categoryById} />
          <span>{saved.title} <strong>{money(-saved.amount)}</strong></span>
          <span>{categoryById.get(spent.categoryId)?.name}本月淨支出 <strong>{money(spent.net)}</strong></span>
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      )}

      <div ref={reports} className={styles.stack}>
        <ChartBoundary>
          <Suspense fallback={
            <div className={home.charts} role="status">
              <Card title="收支趨勢"><span className="sr-only">正在載入圖表</span><Skeleton height={288} /></Card>
              <Card title="支出分類"><Skeleton height={288} /></Card>
            </div>
          }>
            <OverviewCharts analytics={a} isFuture={isFuture} />
          </Suspense>
        </ChartBoundary>

        <div className={home.lower}>
          <MarginCard a={a} currency={currency} isFuture={isFuture} />
          <Card
            title="預算進度"
            id="budget-progress"
            actions={
              <button type="button" className={styles.linkButton} onClick={() => navigate('budgets')}>
                管理預算 <ArrowRight size={14} aria-hidden="true" />
              </button>
            }
          >
            {budgetRows.length === 0 ? (
              <EmptyState
                compact
                icon={<Target size={20} />}
                title="尚未設定分類預算"
                actions={
                  <Button size="sm" onClick={() => navigate('budgets')}>
                    設定預算
                  </Button>
                }
              >
                設定每月分類預算後，可追蹤使用率與剩餘額度。
              </EmptyState>
            ) : (
              <BudgetProgressList rows={budgetRows} currency={currency} limit={5} />
            )}
            {budgetRows.length > 5 && (
              <p className={styles.caption} style={{ marginTop: 12 }}>
                另有 {budgetRows.length - 5} 個分類預算，請至預算管理查看。
              </p>
            )}
          </Card>
        </div>

        <div className={styles.grid}>
          <Card
            className={styles.span7}
            title="最近交易"
            flush
            id="recent"
            actions={
              <button type="button" className={styles.linkButton} onClick={() => navigate('transactions', { month: a.month })}>
                全部交易 <ArrowRight size={14} aria-hidden="true" />
              </button>
            }
          >
            {recent.length === 0 ? (
              <div style={{ padding: '0 20px 20px' }}>
                <EmptyState
                  compact
                  icon={<Receipt size={20} />}
                  title={`${monthLabel}沒有交易`}
                  actions={
                    <Button size="sm" variant="primary" icon={<Plus size={14} aria-hidden="true" />} onClick={() => ui.openTransactionForm({ mode: 'create' })}>
                      新增交易
                    </Button>
                  }
                />
              </div>
            ) : (
              <TransactionList
                transactions={recent}
                categoryById={categoryById}
                accountById={accountById}
                currency={currency}
                dateFormat={dateFormat}
                ariaLabel="最近交易"
              />
            )}
          </Card>
          <div className={`${styles.span5} ${styles.column}`}>
            <Card
              title="資料洞察"
              id="insights"
              actions={
                insights.status === 'ok' && insights.insights.length > 4 ? (
                  <button type="button" className={styles.linkButton} onClick={() => navigate('insights')}>
                    全部 {insights.insights.length} 則 <ArrowRight size={14} aria-hidden="true" />
                  </button>
                ) : undefined
              }
            >
              {insights.status === 'insufficient' ? (
                <p className={styles.muted} data-testid="insights-insufficient">
                  {insights.reason}
                </p>
              ) : (
                <InsightList insights={insights.insights} limit={4} onOpen={setOpenInsight} />
              )}
            </Card>
            <GoalsMini goals={goals} currency={currency} />
          </div>
        </div>

      </div>
      <InsightDetailModal insight={openInsight} onClose={() => setOpenInsight(null)} />
    </div>
  );
}

function MarginCard({ a, currency, isFuture }: { a: ReturnType<typeof useMonthAnalytics>; currency: CurrencyCode; isFuture: boolean }) {
  const [explain, setExplain] = useState(false);
  const money = (v: number) => formatMoney(v, currency);
  const overall = effectiveOverall(a.monthBudgets);
  const status = overall ? budgetStatus(overall.amount, a.totals.expense) : null;
  const allowance = overall ? dailyAllowance({ month: a.month, today: a.today, budget: overall.amount, spent: a.totals.expense }) : null;
  const transactions = useAppData((d) => d.transactions);
  const fixed = useMemo(() => fixedExpensesSoFar(transactions, a.month, a.today), [transactions, a.month, a.today]);
  const projection = projectMonthEnd({
    month: a.month,
    today: a.today,
    expenseSoFar: a.current.expense,
    incomeSoFar: a.current.income,
    fixedSoFar: fixed.total,
  });

  return (
    <Card
      title="本月預算與預估"
      subtitle={overall?.implied ? '總預算為各分類預算加總' : undefined}
      id="margin"
      actions={status ? <BudgetLevelBadge level={status.level} /> : undefined}
    >
      {status && overall ? (
        <div className={styles.statRows}>
          <div>
            <div className={styles.caption}>{status.remaining >= 0 ? '預算剩餘' : '已超出預算'}</div>
            <div className={styles.bigNumber} style={{ color: status.remaining < 0 ? 'var(--danger)' : undefined }} data-testid="budget-remaining">
              <AnimatedNumber value={Math.abs(status.remaining)} format={money} />
            </div>
          </div>
          <BudgetMeter status={status} currency={currency} label="本月總" />
          {allowance && (
            <div className={styles.statRow}>
              <span>每日可用（剩 {allowance.daysLeft} 天）</span>
              <span className={styles.statValue}>{allowance.remaining > 0 ? money(allowance.perDay) : money(0)}</span>
            </div>
          )}
        </div>
      ) : (
        <EmptyState
          compact
          icon={<Target size={20} />}
          title="尚未設定本月預算"
          actions={
            <Button size="sm" onClick={() => navigate('budgets')}>
              設定預算
            </Button>
          }
        >
          設定總預算後，這裡會顯示剩餘額度與每日可用金額。
        </EmptyState>
      )}

      <hr className={styles.divider} />

      <div className={styles.statRows}>
        {projection.status === 'estimate' && !a.current.income && !a.current.expense ? (
          <p className={styles.caption}>尚無可估算的收支，記錄交易後再查看月底預估。</p>
        ) : projection.status === 'estimate' ? (
          <>
            <div className={styles.statRow}>
              <span>預估月底淨結餘</span>
              <strong className={styles.statValue} data-testid="projection-net">
                <AnimatedNumber value={projection.projectedNet} format={money} />
              </strong>
            </div>
            <div className={styles.statRow}>
              <span>月底支出預估</span>
              <span className={styles.statValue} data-testid="projection">
                {money(projection.projectedExpense)}
              </span>
            </div>
            {overall && (
              <div className={styles.statRow}>
                <span>與預算相比</span>
                <span className={styles.statValue} style={{ color: projection.projectedExpense > overall.amount ? 'var(--danger)' : 'var(--income)' }}>
                  {projection.projectedExpense > overall.amount
                    ? `可能超出 ${money(projection.projectedExpense - overall.amount)}`
                    : `預估剩餘 ${money(overall.amount - projection.projectedExpense)}`}
                </span>
              </div>
            )}
            <p className={styles.caption}>簡單趨勢估計，假設本月不再有新收入。</p>
          </>
        ) : (
          <p className={styles.caption}>
            {projection.status === 'insufficient'
              ? `本月剛開始（第 ${projection.daysElapsed} 天），累積滿 ${projection.minDays} 天後才會估算月底支出。`
              : projection.status === 'past'
                ? `此月份已結束，本月支出合計 ${money(a.totals.expense)}。`
                : isFuture
                  ? '此月份尚未開始。'
                  : ''}
          </p>
        )}
        <button type="button" className={styles.linkButton} onClick={() => setExplain((v) => !v)} aria-expanded={explain} aria-controls="margin-explain">
          <Calculator size={14} aria-hidden="true" /> 如何計算？
        </button>
      </div>
      {explain && (
        <div className={styles.explain} id="margin-explain">
          <ul>
            <li>預估月底淨結餘 = 截至今天的收入 − 預估月底支出。</li>
            <li>預算剩餘 = 總預算 − 本月支出（支出已扣除退款，不含轉帳）。</li>
            <li>每日可用 = 預算剩餘 ÷ 本月剩餘天數（含今天）。</li>
            <li>
              月底支出預估 = 每月一次的支出 + 其他支出 ÷ 已過天數 × 本月天數
              {projection.status === 'estimate' &&
                `（${money(projection.fixedSoFar)} + ${money(projection.variableSoFar)} ÷ ${projection.daysElapsed} × ${projection.daysInMonth}）`}
              。
            </li>
            <li>
              每月一次的支出：上個月在相近日期（±3 天）也只出現一次、名稱與分類相同的支出（例如房租、訂閱、水電費），只計一次，不按天數放大。
              {projection.status === 'estimate' &&
                (fixed.items.length > 0
                  ? `本月目前辨識出 ${fixed.items.length} 筆：${fixed.items
                      .slice(0, 4)
                      .map((t) => t.title)
                      .join('、')}${fixed.items.length > 4 ? ' 等' : ''}。`
                  : '本月目前沒有辨識出這類支出。')}
            </li>
            <li>假設之後每天的其他支出速度與目前平均相同、本月不再有收入；這是自動辨識的近似規則，可能誤判，大額一次性支出仍會讓估算偏高。</li>
          </ul>
        </div>
      )}
    </Card>
  );
}

function GoalsMini({ goals, currency }: { goals: ReturnType<typeof useAppData<import('../domain/types').Goal[]>>; currency: CurrencyCode }) {
  const active = goals.filter((g) => !g.completedAt).slice(0, 3);
  return (
    <Card
      title="儲蓄目標"
      id="goals-mini"
      actions={
        <button type="button" className={styles.linkButton} onClick={() => navigate('goals')}>
          全部目標 <ArrowRight size={14} aria-hidden="true" />
        </button>
      }
    >
      {active.length === 0 ? (
        <p className={styles.muted}>{goals.length > 0 ? '所有目標都已完成。' : '尚未建立儲蓄目標。'}</p>
      ) : (
        <div className={styles.statRows}>
          {active.map((g) => {
            const ratio = g.targetAmount > 0 ? g.currentAmount / g.targetAmount : 0;
            const left = Math.max(g.targetAmount - g.currentAmount, 0);
            return (
              <div key={g.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className={styles.statRow}>
                  <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{g.title}</span>
                  <span className={styles.caption}>{formatPercent(Math.min(ratio, 1))}</span>
                </div>
                <ProgressBar ratio={ratio} label={`${g.title}進度 ${formatPercent(Math.min(ratio, 1))}`} />
                <span className={styles.caption}>
                  {left > 0 ? `距離目標還差 ${formatMoney(left, currency)}` : '已達目標金額'}（{formatMoney(g.currentAmount, currency)} / {formatMoney(g.targetAmount, currency)}）
                </span>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
