import { CalendarClock, Check, ChevronDown, Minus, MoreHorizontal, Pencil, PiggyBank, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button, IconButton } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Badge, Card, EmptyState, ProgressBar } from '../components/ui/misc';
import { diffDays, formatDate } from '../domain/dates';
import { formatMoney, formatPercent } from '../domain/money';
import type { CurrencyCode, DateFormat, Goal, ISODate } from '../domain/types';
import { GoalEntryDialog, GoalFormDialog, type EntryTarget, type GoalFormTarget } from '../features/goals/GoalDialogs';
import { useSettings } from '../features/shared/hooks';
import { deleteGoal, setGoalCompleted } from '../store/actions';
import { useAppData } from '../store/store';
import { toast, useUI } from '../store/ui';
import styles from './pages.module.css';
import g from './GoalsPage.module.css';

/** Months between today and the target date, rounded up, at least 1. */
function monthsUntil(today: ISODate, target: ISODate): number {
  const days = diffDays(today, target);
  return Math.max(1, Math.ceil(days / 30.4375));
}

export default function GoalsPage() {
  const goals = useAppData((d) => d.goals);
  const { currency, dateFormat } = useSettings();
  const today = useUI((s) => s.today);
  const [form, setForm] = useState<GoalFormTarget | null>(null);
  const [entry, setEntry] = useState<EntryTarget | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Goal | null>(null);
  const active = goals.filter((x) => !x.completedAt);
  const done = goals.filter((x) => x.completedAt);
  const totalSaved = active.reduce((s, x) => s + x.currentAmount, 0);
  // Excess in one dedicated fund cannot erase a shortage in another.
  const totalShortfall = active.reduce((s, x) => s + Math.max(0, x.targetAmount - x.currentAmount), 0);
  const totalTarget = active.reduce((s, x) => s + x.targetAmount, 0);

  return (
    <div className={styles.stack}>
      <div className={styles.pageIntro}>
        <p className={styles.pageIntroText}>
          儲蓄目標獨立記錄存入與提領，不會產生收支或轉帳紀錄，也不影響總覽與預算的統計。
        </p>
        <Button variant="primary" icon={<Plus size={16} aria-hidden="true" />} onClick={() => setForm({ mode: 'create' })}>
          新增目標
        </Button>
      </div>

      {goals.length === 0 ? (
        <Card>
          <EmptyState
            icon={<PiggyBank size={24} />}
            title="尚未建立儲蓄目標"
            actions={
              <Button variant="primary" icon={<Plus size={16} aria-hidden="true" />} onClick={() => setForm({ mode: 'create' })}>
                建立第一個目標
              </Button>
            }
          >
            設定目標金額與日期，記錄每次存入，就能看到距離目標還有多少。
          </EmptyState>
        </Card>
      ) : (
        <>
          {active.length > 0 && (
            <div className={g.summary}>
              <div>
                <p>進行中 · {active.length} 個目標</p>
                <strong>{formatMoney(totalSaved, currency)}</strong>
                <span> 已存入</span>
              </div>
              <div className={g.combined}>
                <div>目標總額 {formatMoney(totalTarget, currency)}</div>
                <ProgressBar ratio={totalTarget > 0 ? 1 - totalShortfall / totalTarget : 0} label="各目標達成進度（超額部分不跨目標抵扣）" />
                <div>各目標合計尚差 {formatMoney(totalShortfall, currency)}</div>
              </div>
            </div>
          )}
          <div className={g.grid}>
            {active.map((goal) => (
              <GoalCard
                key={goal.id}
                goal={goal}
                currency={currency}
                dateFormat={dateFormat}
                today={today}
                onEdit={() => setForm({ mode: 'edit', goal })}
                onDeposit={() => setEntry({ goal, direction: 'deposit' })}
                onWithdraw={() => setEntry({ goal, direction: 'withdraw' })}
                onDelete={() => setPendingDelete(goal)}
              />
            ))}
          </div>
          {active.length === 0 && (
            <Card>
              <EmptyState compact icon={<Check size={20} />} title="所有目標都已完成" />
            </Card>
          )}
          {done.length > 0 && (
            <section aria-labelledby="done-goals">
              <h2 id="done-goals" className={g.sectionTitle}>
                已完成（{done.length}）
              </h2>
              <div className={g.grid}>
                {done.map((goal) => (
                  <GoalCard
                    key={goal.id}
                    goal={goal}
                    currency={currency}
                    dateFormat={dateFormat}
                    today={today}
                    onEdit={() => setForm({ mode: 'edit', goal })}
                    onDeposit={() => setEntry({ goal, direction: 'deposit' })}
                    onWithdraw={() => setEntry({ goal, direction: 'withdraw' })}
                    onDelete={() => setPendingDelete(goal)}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <GoalFormDialog target={form} onClose={() => setForm(null)} />
      <GoalEntryDialog target={entry} onClose={() => setEntry(null)} />
      <ConfirmDialog
        open={pendingDelete !== null}
        title={`刪除目標「${pendingDelete?.title ?? ''}」？`}
        message="目標與它的存入紀錄會一併刪除，交易紀錄不受影響。此動作無法復原。"
        confirmLabel="刪除目標"
        onConfirm={() => {
          if (!pendingDelete) return false;
          const r = deleteGoal(pendingDelete.id);
          if (!r.ok) {
            toast.error(r.error);
            return false;
          }
          toast.success(`已刪除目標「${pendingDelete.title}」`);
          return true;
        }}
        onClose={() => setPendingDelete(null)}
      />
    </div>
  );
}

function GoalCard({
  goal,
  currency,
  dateFormat,
  today,
  onEdit,
  onDeposit,
  onWithdraw,
  onDelete,
}: {
  goal: Goal;
  currency: CurrencyCode;
  dateFormat: DateFormat;
  today: ISODate;
  onEdit: () => void;
  onDeposit: () => void;
  onWithdraw: () => void;
  onDelete: () => void;
}) {
  const [showHistory, setShowHistory] = useState(false);
  const [menu, setMenu] = useState(false);
  const money = (v: number) => formatMoney(v, currency);
  const ratio = goal.targetAmount > 0 ? goal.currentAmount / goal.targetAmount : 0;
  const remaining = Math.max(goal.targetAmount - goal.currentAmount, 0);
  const reached = goal.currentAmount >= goal.targetAmount;
  const overdue = !goal.completedAt && !reached && goal.targetDate !== null && goal.targetDate < today;
  const months = goal.targetDate && !overdue && !reached ? monthsUntil(today, goal.targetDate) : null;
  const perMonth = months ? Math.ceil(remaining / months) : null;
  const history = [...goal.entries].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  return (
    <article className={g.card} aria-labelledby={`goal-${goal.id}`} data-testid="goal-card">
      <header className={g.cardHead}>
        <div style={{ minWidth: 0 }}>
          <h3 id={`goal-${goal.id}`} className={g.title}>
            {goal.title}
          </h3>
          <div className={g.badges}>
            {goal.completedAt ? (
              <Badge tone="accent" icon={<Check size={12} aria-hidden="true" />}>
                已完成
              </Badge>
            ) : reached ? (
              <Badge tone="income" icon={<Check size={12} aria-hidden="true" />}>
                已達目標金額
              </Badge>
            ) : overdue ? (
              <Badge tone="warning" icon={<CalendarClock size={12} aria-hidden="true" />}>
                已過目標日期
              </Badge>
            ) : (
              <Badge>進行中</Badge>
            )}
            {goal.isDemo && <Badge tone="info">範例</Badge>}
          </div>
        </div>
        <div className={g.menuWrap}>
          <IconButton size="sm" label={`${goal.title}的更多操作`} aria-expanded={menu} aria-haspopup="true" onClick={() => setMenu((v) => !v)}>
            <MoreHorizontal size={16} aria-hidden="true" />
          </IconButton>
          {menu && (
            <div
              className={g.menu}
              role="menu"
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  setMenu(false);
                }
              }}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setMenu(false);
              }}
            >
              <button type="button" role="menuitem" autoFocus onClick={() => (setMenu(false), onEdit())}>
                <Pencil size={14} aria-hidden="true" /> 編輯
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(false);
                  const r = setGoalCompleted(goal.id, !goal.completedAt);
                  if (r.ok) toast.success(goal.completedAt ? `已將「${goal.title}」移回進行中` : `已將「${goal.title}」標記為完成`);
                  else toast.error(r.error);
                }}
              >
                {goal.completedAt ? <RotateCcw size={14} aria-hidden="true" /> : <Check size={14} aria-hidden="true" />}
                {goal.completedAt ? '移回進行中' : '標記為完成'}
              </button>
              <button type="button" role="menuitem" className={g.danger} onClick={() => (setMenu(false), onDelete())}>
                <Trash2 size={14} aria-hidden="true" /> 刪除
              </button>
            </div>
          )}
        </div>
      </header>

      <div className={g.amounts}>
        <span className={g.current}>{money(goal.currentAmount)}</span>
        <span className={g.target}>/ {money(goal.targetAmount)}</span>
        <span className={g.pct}>{formatPercent(ratio)}</span>
      </div>
      <ProgressBar ratio={ratio} label={`${goal.title}完成度 ${formatPercent(Math.min(ratio, 1))}`} />

      <dl className={g.facts}>
        <div>
          <dt>尚差</dt>
          <dd>{reached ? '已達成' : money(remaining)}</dd>
        </div>
        <div>
          <dt>目標日期</dt>
          <dd>{goal.targetDate ? formatDate(goal.targetDate, dateFormat) : '未設定'}</dd>
        </div>
        {perMonth !== null && (
          <div>
            <dt>每月需存</dt>
            <dd title="尚差金額 ÷ 距目標日期的月數（無條件進位）">
              約 {money(perMonth)}（{months} 個月）
            </dd>
          </div>
        )}
      </dl>
      {goal.note && <p className={g.note}>{goal.note}</p>}

      <div className={g.actions}>
        <Button size="sm" variant="primary" icon={<Plus size={14} aria-hidden="true" />} onClick={onDeposit}>
          存入
        </Button>
        <Button size="sm" icon={<Minus size={14} aria-hidden="true" />} onClick={onWithdraw} disabled={goal.currentAmount <= 0}>
          提領
        </Button>
        <span style={{ flex: 1 }} />
        {history.length > 0 && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setShowHistory((v) => !v)}
            aria-expanded={showHistory}
            icon={<ChevronDown size={14} aria-hidden="true" style={{ transform: showHistory ? 'rotate(180deg)' : undefined, transition: 'transform var(--dur-normal) var(--ease-out)' }} />}
          >
            紀錄（{history.length}）
          </Button>
        )}
      </div>
      {showHistory && (
        <ul className={g.history} aria-label={`${goal.title}的存入紀錄`}>
          {history.slice(0, 20).map((e) => (
            <li key={e.id}>
              <span className={g.historyDate}>{formatDate(e.date, dateFormat)}</span>
              <span className={g.historyNote}>{e.note || (e.amount > 0 ? '存入' : '提領')}</span>
              <span className={e.amount > 0 ? g.plus : g.minus}>{formatMoney(e.amount, currency, { sign: 'always' })}</span>
            </li>
          ))}
          {history.length > 20 && <li className={g.historyNote}>另有 {history.length - 20} 筆較早的紀錄</li>}
        </ul>
      )}
    </article>
  );
}
