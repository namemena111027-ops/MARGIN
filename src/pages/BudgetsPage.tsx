import { Copy, Info, Pencil, Plus, Target, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { navigate } from '../app/router';
import { Button, IconButton } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { BudgetLevelBadge, Card, CategoryIcon, EmptyState } from '../components/ui/misc';
import { BUDGET_LEVEL_LABEL, BUDGET_THRESHOLDS, budgetStatus, effectiveOverall, budgetsForMonth } from '../domain/budget';
import { addMonths, formatMonthLabel } from '../domain/dates';
import { formatMoney } from '../domain/money';
import { BudgetDialog, type BudgetTarget } from '../features/budgets/BudgetDialog';
import { BudgetMeter, categoryBudgetRows } from '../features/budgets/BudgetProgressList';
import { useLookups, useMonthAnalytics, useSettings } from '../features/shared/hooks';
import { copyBudgets, deleteBudget } from '../store/actions';
import { useAppData } from '../store/store';
import { toast } from '../store/ui';
import styles from './pages.module.css';
import b from './BudgetsPage.module.css';

export default function BudgetsPage() {
  const a = useMonthAnalytics();
  const { currency } = useSettings();
  const { categories, categoryById } = useLookups();
  const budgets = useAppData((d) => d.budgets);
  const [target, setTarget] = useState<BudgetTarget | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);
  const money = (v: number) => formatMoney(v, currency);

  const prevMonth = addMonths(a.month, -1);
  const prevBudgets = useMemo(() => budgetsForMonth(budgets, prevMonth), [budgets, prevMonth]);
  const prevCount = prevBudgets.byCategory.size + (prevBudgets.overall ? 1 : 0);
  const currentCount = a.monthBudgets.byCategory.size + (a.monthBudgets.overall ? 1 : 0);

  const overall = effectiveOverall(a.monthBudgets);
  const overallStatus = overall ? budgetStatus(overall.amount, a.totals.expense) : null;
  const rows = useMemo(() => categoryBudgetRows(a.monthBudgets, a.categories, categoryById), [a.monthBudgets, a.categories, categoryById]);
  const unbudgeted = categories
    .filter((c) => c.kind === 'expense' && !a.monthBudgets.byCategory.has(c.id))
    .map((c) => ({ category: c, spent: a.categories.find((s) => s.categoryId === c.id)?.net ?? 0 }))
    .sort((x, y) => y.spent - x.spent);
  const attention = rows.filter((row) => row.status.level !== 'normal');
  const overBudgetSum = rows.reduce((s, r) => s + r.status.amount, 0);

  const doCopy = (overwrite: boolean) => {
    const r = copyBudgets(prevMonth, a.month, overwrite);
    if (!r.ok) {
      toast.error(r.error);
      return false;
    }
    if (r.copied === 0) toast.info('本月已有相同分類的預算，沒有需要複製的項目。');
    else toast.success(`已從${formatMonthLabel(prevMonth)}複製 ${r.copied} 項預算`);
    return true;
  };

  return (
    <div className={styles.stack}>
      <div className={styles.pageIntro}>
        <p className={styles.pageIntroText}>
          {formatMonthLabel(a.month)}・預算以月為單位；支出已扣除退款，轉帳不計入。
        </p>
        <div className={styles.toolbar}>
          <Button
            icon={<Copy size={16} aria-hidden="true" />}
            disabled={prevCount === 0}
            title={prevCount === 0 ? '上個月沒有預算可複製' : undefined}
            onClick={() => (currentCount > 0 ? setCopyOpen(true) : doCopy(false))}
          >
            複製上月預算
          </Button>
          <Button variant="primary" icon={<Plus size={16} aria-hidden="true" />} onClick={() => setTarget({ categoryId: unbudgeted[0]?.category.id ?? categories.find((c) => c.kind === 'expense')?.id ?? null, fixed: false })} disabled={unbudgeted.length === 0}>
            新增分類預算
          </Button>
        </div>
      </div>

      <div className={styles.grid}>
        <Card
          className={`${styles.span5} ${b.hero}`}
          title="每月總預算"
          subtitle={overall?.implied ? '尚未設定總預算，以分類預算加總計算' : undefined}
          id="overall-budget"
          actions={
            <div className={styles.toolbar} style={{ gap: 4 }}>
              {overallStatus && <BudgetLevelBadge level={overallStatus.level} />}
              <Button size="sm" variant="ghost" icon={<Pencil size={14} aria-hidden="true" />} onClick={() => setTarget({ categoryId: null, fixed: true })}>
                {a.monthBudgets.overall ? '編輯' : '設定'}
              </Button>
              {a.monthBudgets.overall && (
                <IconButton size="sm" tone="danger" label="刪除總預算" onClick={() => setPendingDelete({ id: a.monthBudgets.overall!.id, name: '每月總預算' })}>
                  <Trash2 size={15} aria-hidden="true" />
                </IconButton>
              )}
            </div>
          }
        >
          {overall && overallStatus ? (
            <div className={styles.statRows}>
              <div>
                <div className={styles.caption}>{overallStatus.remaining >= 0 ? '剩餘可用' : '已超出'}</div>
                <div className={styles.bigNumber} style={{ color: overallStatus.remaining < 0 ? 'var(--danger)' : undefined }} data-testid="overall-remaining">
                  {money(Math.abs(overallStatus.remaining))}
                </div>
              </div>
              <BudgetMeter status={overallStatus} currency={currency} label="每月總" />
              {a.monthBudgets.overall && a.monthBudgets.byCategory.size > 0 && overBudgetSum !== a.monthBudgets.overall.amount && (
                <p className={styles.caption}>
                  分類預算合計 {money(overBudgetSum)}，{overBudgetSum > a.monthBudgets.overall.amount ? '高於' : '低於'}總預算 {money(Math.abs(overBudgetSum - a.monthBudgets.overall.amount))}。
                </p>
              )}
            </div>
          ) : (
            <EmptyState compact icon={<Target size={20} />} title="尚未設定總預算">
              總預算用來追蹤整個月的支出上限，也會用於總覽的預算餘額。
            </EmptyState>
          )}
        </Card>

        <Card className={styles.span7} title="分類用量" id="budget-legend">
          {rows.length > 0 && <>
            <p className={b.distribution}>
              {rows.map((row) => (
                <span key={row.budgetId} data-level={row.status.level}
                  title={`${row.category.name} · ${row.status.percent ?? 0}%`} />
              ))}
            </p>
            <p className={b.statusText}>{attention.length ? `${attention.length} / ${rows.length} 個分類已用到 ${BUDGET_THRESHOLDS.caution}% 以上` : '各分類使用率都在 70% 以下'}</p>
          </>}
          <ul className={b.legend}>
            {(
              [
                ['normal', `0–${BUDGET_THRESHOLDS.caution - 1}%`],
                ['caution', `${BUDGET_THRESHOLDS.caution}–${BUDGET_THRESHOLDS.near - 1}%`],
                ['near', `${BUDGET_THRESHOLDS.near}–99%`],
                ['reached', '100%'],
                ['over', '超過 100%'],
              ] as const
            ).map(([level, range]) => (
              <li key={level}>
                <BudgetLevelBadge level={level} />
                <span className={b.legendRange}>{range}</span>
                <span className="sr-only">{BUDGET_LEVEL_LABEL[level]}</span>
              </li>
            ))}
          </ul>
          <p className={styles.notice} style={{ marginTop: 12 }}>
            <Info size={16} aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} />
            每格代表一個分類，依使用率排序。淨支出扣除退款後除以預算，最低顯示 0%。
          </p>
        </Card>
      </div>

      <Card title="分類預算" subtitle={rows.length > 0 ? `${rows.length} 個分類・依狀態排序` : undefined} id="category-budgets" flush>
        {rows.length === 0 ? (
          <div style={{ padding: '0 20px 20px' }}>
            <EmptyState
              compact
              icon={<Target size={20} />}
              title={`${formatMonthLabel(a.month)}尚未設定分類預算`}
              actions={
                <>
                  {prevCount > 0 && (
                    <Button icon={<Copy size={16} aria-hidden="true" />} onClick={() => doCopy(false)}>
                      複製上月預算（{prevCount} 項）
                    </Button>
                  )}
                  <Button variant="primary" icon={<Plus size={16} aria-hidden="true" />} onClick={() => setTarget({ categoryId: unbudgeted[0]?.category.id ?? null, fixed: false })}>
                    新增分類預算
                  </Button>
                </>
              }
            >
              為常用分類設定每月上限，達到 {BUDGET_THRESHOLDS.caution}% 與 {BUDGET_THRESHOLDS.near}% 時會提示。
            </EmptyState>
          </div>
        ) : (
          <ul className={b.rows}>
            {rows.map((r) => (
              <li key={r.budgetId} className={b.row} data-testid="budget-row" data-level={r.status.level}>
                <CategoryIcon icon={r.category.icon} colorSlot={r.category.colorSlot} size={34} soft />
                <div className={b.rowBody}>
                  <div className={b.rowTop}>
                    <button type="button" className={b.rowName} onClick={() => navigate('transactions', { month: a.month, category: r.category.id, type: 'expense,refund' })}>
                      {r.category.name}
                    </button>
                    <BudgetLevelBadge level={r.status.level} />
                  </div>
                  <BudgetMeter status={r.status} currency={currency} label={r.category.name} />
                </div>
                <div className={b.rowActions}>
                  <IconButton size="sm" label={`編輯${r.category.name}預算`} onClick={() => setTarget({ categoryId: r.category.id, fixed: true })}>
                    <Pencil size={15} aria-hidden="true" />
                  </IconButton>
                  <IconButton size="sm" tone="danger" label={`刪除${r.category.name}預算`} onClick={() => setPendingDelete({ id: r.budgetId, name: `${r.category.name}預算` })}>
                    <Trash2 size={15} aria-hidden="true" />
                  </IconButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {unbudgeted.length > 0 && (
        <Card title="未設定預算的分類" subtitle="本月支出（已扣退款）" id="unbudgeted" flush>
          <ul className={b.rows}>
            {unbudgeted.map(({ category, spent }) => (
              <li key={category.id} className={b.row}>
                <CategoryIcon icon={category.icon} colorSlot={category.colorSlot} size={34} soft />
                <div className={b.rowBody}>
                  <div className={b.rowTop}>
                    <span className={b.rowNamePlain}>{category.name}</span>
                    <span className={styles.caption} style={{ fontVariantNumeric: 'tabular-nums' }}>
                      本月 {money(spent)}
                    </span>
                  </div>
                </div>
                <div className={b.rowActions}>
                  <Button size="sm" variant="ghost" icon={<Plus size={14} aria-hidden="true" />} onClick={() => setTarget({ categoryId: category.id, fixed: true })}>
                    設定
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <BudgetDialog month={a.month} target={target} onClose={() => setTarget(null)} />
      <ConfirmDialog
        open={pendingDelete !== null}
        title={`刪除${pendingDelete?.name ?? '預算'}？`}
        message={`只會刪除${formatMonthLabel(a.month)}的這項預算，交易紀錄不受影響。`}
        confirmLabel="刪除"
        onConfirm={() => {
          if (!pendingDelete) return false;
          const r = deleteBudget(pendingDelete.id);
          if (!r.ok) {
            toast.error(r.error);
            return false;
          }
          toast.success(`已刪除${pendingDelete.name}`);
          return true;
        }}
        onClose={() => setPendingDelete(null)}
      />
      <CopyBudgetsDialog open={copyOpen} onClose={() => setCopyOpen(false)} fromLabel={formatMonthLabel(prevMonth)} onCopy={doCopy} />
    </div>
  );
}

function CopyBudgetsDialog({ open, onClose, fromLabel, onCopy }: { open: boolean; onClose: () => void; fromLabel: string; onCopy: (overwrite: boolean) => boolean }) {
  return (
    <ConfirmDialog
      open={open}
      title="複製上月預算"
      message={
        <>
          本月已有部分預算。要從{fromLabel}複製哪些項目？
          <br />
          <br />
          「只補上缺少的」會保留本月已設定的金額；若要以上月金額覆蓋，請先刪除本月對應的預算再複製。
        </>
      }
      confirmLabel="只補上缺少的"
      tone="primary"
      onConfirm={() => onCopy(false)}
      onClose={onClose}
    />
  );
}
