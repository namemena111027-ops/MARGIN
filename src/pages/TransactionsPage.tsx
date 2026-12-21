import { ChevronLeft, ChevronRight, Download, FileUp, Link2, Pencil, Plus, Receipt, SearchX, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { navigate, useRoute } from '../app/router';
import { Button, IconButton } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { ctl, Field, SearchField, SelectInput, TextInput } from '../components/ui/Field';
import { Amount, Card, ColorDot, EmptyState, TypeBadge } from '../components/ui/misc';
import { formatDate, formatMonthLabel, isValidISODate, isValidMonthKey, monthRange, weekdayLabel } from '../domain/dates';
import { formatMoney, parseAmount } from '../domain/money';
import { EMPTY_FILTER, filterTransactions, isFilterActive, SORT_LABELS, sortTransactions, type SortKey, type TransactionFilter } from '../domain/query';
import { computeTotals } from '../domain/stats';
import type { ISODate, Transaction, TransactionType } from '../domain/types';
import { useMediaQuery } from '../hooks/motion';
import { ExportDialog } from '../features/transactions/ExportDialog';
import { ImportDialog } from '../features/transactions/ImportDialog';
import { deleteWithUndo } from '../features/transactions/TransactionFormModal';
import { TransactionGlyph, TransactionList } from '../features/transactions/TransactionList';
import { useLookups, useSettings } from '../features/shared/hooks';
import { useAppData } from '../store/store';
import { ui, useUI } from '../store/ui';
import styles from './TransactionsPage.module.css';
import pageStyles from './pages.module.css';

const PAGE_SIZE = 50;
type Period = 'month' | 'all' | 'custom';
const TYPE_OPTIONS: { value: TransactionType; label: string }[] = [
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
  { value: 'refund', label: '退款' },
  { value: 'transfer', label: '轉帳' },
];
const TYPES = new Set<string>(TYPE_OPTIONS.map((t) => t.value));

interface PageState {
  filter: TransactionFilter;
  period: Period;
  tag: string;
}

function initialState(params: URLSearchParams): PageState {
  const list = (key: string) => (params.get(key) ?? '').split(',').filter(Boolean);
  const start = params.get('start');
  const end = params.get('end');
  const custom = Boolean(start && end && isValidISODate(start) && isValidISODate(end));
  return {
    period: custom ? 'custom' : params.get('period') === 'all' ? 'all' : 'month',
    tag: params.get('tag') ?? '',
    filter: {
      ...EMPTY_FILTER,
      text: params.get('q') ?? '',
      types: list('type').filter((t) => TYPES.has(t)) as TransactionType[],
      categoryIds: list('category'),
      accountIds: list('account'),
      start: custom ? start : null,
      end: custom ? end : null,
    },
  };
}

/** Route params become the initial state; a new link (e.g. from a chart) remounts the page with fresh filters. */
export default function TransactionsPage() {
  const route = useRoute();
  const key = route.params.toString();
  const month = route.params.get('month');
  useEffect(() => {
    if (route.params.get('focus') !== 'search') return;
    const frame = requestAnimationFrame(() => document.getElementById('transactions-search')?.focus());
    return () => cancelAnimationFrame(frame);
  }, [route.params]);
  useEffect(() => {
    if (month && isValidMonthKey(month)) ui.setMonth(month);
  }, [month]);
  return <TransactionsView key={key} params={route.params} />;
}

function TransactionsView({ params }: { params: URLSearchParams }) {
  const transactions = useAppData((d) => d.transactions);
  const { categories, accounts, categoryById, accountById } = useLookups();
  const { currency, dateFormat } = useSettings();
  const month = useUI((s) => s.month);
  const isMobile = useMediaQuery('(max-width: 767px)');

  const [state, setState] = useState<PageState>(() => initialState(params));
  const [sort, setSort] = useState<SortKey>('date-desc');
  const [showFilters, setShowFilters] = useState(() => initialState(params).filter.categoryIds.length > 0 || params.has('account'));
  const [page, setPage] = useState(0);
  const [importOpen, setImportOpen] = useState(params.get('import') === '1');
  const [exportOpen, setExportOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Transaction | null>(null);
  const [minText, setMinText] = useState('');
  const [maxText, setMaxText] = useState('');

  const selection = useUI(s => s.monthSelection);
  const [lastSelection, setLastSelection] = useState(selection);
  if (selection !== lastSelection) {
    setLastSelection(selection);
    setState({ ...state, period: 'month', filter: { ...state.filter, start: null, end: null } });
    setPage(0);
  }

  const { filter, period, tag } = state;
  const deferredText = useDeferredValue(filter.text);
  const update = (patch: Partial<TransactionFilter>) => {
    setState((s) => ({ ...s, filter: { ...s.filter, ...patch } }));
    setPage(0);
  };

  const minParsed = minText.trim() ? parseAmount(minText, currency) : null;
  const maxParsed = maxText.trim() ? parseAmount(maxText, currency) : null;
  const minError = minParsed && !minParsed.ok ? minParsed.error : undefined;
  const maxError = maxParsed && !maxParsed.ok ? maxParsed.error : undefined;
  const minAmount = minParsed?.ok ? minParsed.value : null;
  const maxAmount = maxParsed?.ok ? maxParsed.value : null;
  const rangeError = minAmount !== null && maxAmount !== null && minAmount > maxAmount ? '最低金額不可大於最高金額' : undefined;
  const customError = period === 'custom' && filter.start && filter.end && filter.start > filter.end ? '開始日期不可晚於結束日期' : undefined;

  const effective: TransactionFilter = useMemo(() => {
    const mr = monthRange(month);
    return {
      ...filter,
      text: deferredText,
      start: period === 'month' ? mr.start : period === 'custom' ? filter.start : null,
      end: period === 'month' ? mr.end : period === 'custom' ? filter.end : null,
      minAmount: rangeError ? null : minAmount,
      maxAmount: rangeError ? null : maxAmount,
    };
  }, [filter, deferredText, period, month, minAmount, maxAmount, rangeError]);

  const filtered = useMemo(() => {
    let list = filterTransactions(transactions, effective, { categories, accounts });
    if (tag) list = list.filter((t) => t.tags.includes(tag));
    return sortTransactions(list, sort);
  }, [transactions, effective, categories, accounts, tag, sort]);

  const totals = useMemo(() => computeTotals(filtered), [filtered]);
  const allTags = useMemo(() => [...new Set(transactions.flatMap((t) => t.tags))].sort((a, b) => a.localeCompare(b, 'zh-TW')), [transactions]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const rows = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  const panelFilterCount =
    filter.types.length + (filter.categoryIds.length ? 1 : 0) + (filter.accountIds.length ? 1 : 0) + (minAmount !== null || maxAmount !== null ? 1 : 0) + (tag ? 1 : 0);
  const anyFilter = period === 'custom' || Boolean(minText || maxText) || isFilterActive({ ...filter, start: null, end: null, minAmount, maxAmount }) || Boolean(tag);

  const clearAll = () => {
    setState((s) => ({ ...s, period: s.period === 'custom' ? 'all' : s.period, filter: { ...EMPTY_FILTER }, tag: '' }));
    setMinText('');
    setMaxText('');
    setPage(0);
  };

  const periodLabel = period === 'month' ? formatMonthLabel(month) : period === 'all' ? '全部期間' : `${filter.start ?? '…'} – ${filter.end ?? '…'}`;
  const catLabel = (ids: string[]) => (ids.length === 1 ? (categoryById.get(ids[0]!)?.name ?? '未知分類') : `${ids.length} 個分類`);

  const chips: { key: string; label: string; clear: () => void }[] = [];
  if (filter.text) chips.push({ key: 'q', label: `搜尋：${filter.text}`, clear: () => update({ text: '' }) });
  if (filter.types.length) chips.push({ key: 't', label: `類型：${filter.types.map((t) => TYPE_OPTIONS.find((o) => o.value === t)?.label).join('、')}`, clear: () => update({ types: [] }) });
  if (filter.categoryIds.length) chips.push({ key: 'c', label: `分類：${catLabel(filter.categoryIds)}`, clear: () => update({ categoryIds: [] }) });
  if (filter.accountIds.length) chips.push({ key: 'a', label: `帳戶：${accountById.get(filter.accountIds[0]!)?.name ?? '未知帳戶'}`, clear: () => update({ accountIds: [] }) });
  if (minAmount !== null || maxAmount !== null)
    chips.push({
      key: 'm',
      label: `金額：${minAmount !== null ? formatMoney(minAmount, currency) : ''}–${maxAmount !== null ? formatMoney(maxAmount, currency) : ''}`,
      clear: () => {
        setMinText('');
        setMaxText('');
      },
    });
  if (tag) chips.push({ key: 'tag', label: `標籤：${tag}`, clear: () => setState((s) => ({ ...s, tag: '' })) });

  const hasAny = transactions.length > 0;

  return (
    <div className={pageStyles.stack}>
      <div className={styles.toolbar}>
        <SearchField
          id="transactions-search"
          className={styles.search}
          value={filter.text}
          onChange={(v) => update({ text: v })}
          label="搜尋交易"
          placeholder="搜尋名稱、商家、分類、備註或標籤"
        />
        <SelectInput
          aria-label="期間"
          value={period}
          onChange={(e) => {
            const p = e.target.value as Period;
            setState((s) => ({
              ...s,
              period: p,
              filter: p === 'custom' && !s.filter.start ? { ...s.filter, ...monthRange(month) } : s.filter,
            }));
            setPage(0);
          }}
          style={{ width: 'auto' }}
        >
          <option value="month">{formatMonthLabel(month)}</option>
          <option value="all">全部期間</option>
          <option value="custom">自訂期間…</option>
        </SelectInput>
        <Button
          icon={<SlidersHorizontal size={16} aria-hidden="true" />}
          onClick={() => setShowFilters((v) => !v)}
          aria-expanded={showFilters}
          aria-controls="tx-filters"
        >
          篩選
          {panelFilterCount > 0 && <span className={styles.filterCount}>{panelFilterCount}</span>}
        </Button>
        <SelectInput aria-label="排序" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} style={{ width: 'auto' }}>
          {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
            <option key={k} value={k}>
              {SORT_LABELS[k]}
            </option>
          ))}
        </SelectInput>
        <span className={styles.spacer} />
        <Button icon={<FileUp size={16} aria-hidden="true" />} onClick={() => setImportOpen(true)}>
          匯入
        </Button>
        <Button icon={<Download size={16} aria-hidden="true" />} onClick={() => setExportOpen(true)} disabled={!hasAny}>
          匯出
        </Button>
      </div>

      {(showFilters || period === 'custom') && (
        <div className={styles.panel} id="tx-filters" role="group" aria-label="篩選條件">
          {period === 'custom' && (
            <>
              <Field label="開始日期" error={customError}>
                {(p) => (
                  <TextInput
                    {...ctl(p)}
                    type="date"
                    value={filter.start ?? ''}
                    onChange={(e) => update({ start: (e.target.value || null) as ISODate | null })}
                  />
                )}
              </Field>
              <Field label="結束日期">
                {(p) => <TextInput {...ctl(p)} type="date" value={filter.end ?? ''} onChange={(e) => update({ end: (e.target.value || null) as ISODate | null })} />}
              </Field>
            </>
          )}
          {showFilters && (
            <>
              <div className={styles.panelWide}>
                <span id="type-filter-label" style={{ fontSize: 13, fontWeight: 500, display: 'block', marginBottom: 8 }}>
                  類型
                </span>
                <div className={styles.chips} role="group" aria-labelledby="type-filter-label">
                  {TYPE_OPTIONS.map((o) => {
                    const on = filter.types.includes(o.value);
                    return (
                      <button
                        key={o.value}
                        type="button"
                        className={styles.chip}
                        aria-pressed={on}
                        onClick={() => update({ types: on ? filter.types.filter((t) => t !== o.value) : [...filter.types, o.value] })}
                      >
                        {o.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <Field label="分類">
                {(p) => (
                  <SelectInput
                    {...ctl(p)}
                    value={filter.categoryIds.length > 1 ? '__multi__' : (filter.categoryIds[0] ?? '')}
                    onChange={(e) => update({ categoryIds: e.target.value && e.target.value !== '__multi__' ? [e.target.value] : e.target.value === '__multi__' ? filter.categoryIds : [] })}
                  >
                    <option value="">全部分類</option>
                    {filter.categoryIds.length > 1 && <option value="__multi__">已選 {filter.categoryIds.length} 個分類</option>}
                    <optgroup label="支出">
                      {categories.filter((c) => c.kind === 'expense').map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="收入">
                      {categories.filter((c) => c.kind === 'income').map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </optgroup>
                  </SelectInput>
                )}
              </Field>
              <Field label="帳戶">
                {(p) => (
                  <SelectInput {...ctl(p)} value={filter.accountIds[0] ?? ''} onChange={(e) => update({ accountIds: e.target.value ? [e.target.value] : [] })}>
                    <option value="">全部帳戶</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                        {a.archived ? '（已封存）' : ''}
                      </option>
                    ))}
                  </SelectInput>
                )}
              </Field>
              <Field label="最低金額" error={minError}>
                {(p) => <TextInput {...ctl(p)} inputMode="decimal" value={minText} onChange={(e) => (setMinText(e.target.value), setPage(0))} placeholder="不限" />}
              </Field>
              <Field label="最高金額" error={maxError ?? rangeError}>
                {(p) => <TextInput {...ctl(p)} inputMode="decimal" value={maxText} onChange={(e) => (setMaxText(e.target.value), setPage(0))} placeholder="不限" />}
              </Field>
              <Field label="標籤">
                {(p) => (
                  <SelectInput {...ctl(p)} value={tag} onChange={(e) => (setState((s) => ({ ...s, tag: e.target.value })), setPage(0))} disabled={allTags.length === 0}>
                    <option value="">{allTags.length === 0 ? '尚無標籤' : '全部標籤'}</option>
                    {allTags.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </SelectInput>
                )}
              </Field>
            </>
          )}
        </div>
      )}

      {chips.length > 0 && (
        <div className={styles.activeFilters} aria-label="已套用的篩選">
          {chips.map((c) => (
            <span key={c.key} className={styles.activeChip}>
              {c.label}
              <button type="button" onClick={c.clear} aria-label={`移除篩選：${c.label}`}>
                <X size={14} aria-hidden="true" />
              </button>
            </span>
          ))}
          <button type="button" className={pageStyles.linkButton} onClick={clearAll}>
            清除全部
          </button>
        </div>
      )}

      {hasAny && (
        <div className={styles.summary} aria-live="polite" data-testid="tx-summary">
          <span>
            {periodLabel}・<strong data-testid="tx-count">{filtered.length}</strong> 筆
          </span>
          <span>
            收入 <strong>{formatMoney(totals.income, currency)}</strong>
          </span>
          <span>
            支出 <strong>{formatMoney(totals.expense, currency)}</strong>
            {totals.refunds > 0 && `（已扣退款 ${formatMoney(totals.refunds, currency)}）`}
          </span>
          <span>
            淨額 <strong>{formatMoney(totals.net, currency, { sign: 'always' })}</strong>
          </span>
          {totals.transferVolume > 0 && <span>轉帳 {formatMoney(totals.transferVolume, currency)}（不計入收支）</span>}
        </div>
      )}

      <Card flush>
        {!hasAny ? (
          <div style={{ padding: 20 }}>
            <EmptyState
              icon={<Receipt size={24} />}
              title="還沒有交易紀錄"
              actions={
                <>
                  <Button variant="primary" icon={<Plus size={16} aria-hidden="true" />} onClick={() => ui.openTransactionForm({ mode: 'create' })}>
                    新增交易
                  </Button>
                  <Button icon={<FileUp size={16} aria-hidden="true" />} onClick={() => setImportOpen(true)}>
                    匯入 CSV
                  </Button>
                </>
              }
            >
              新增或匯入交易後，可在這裡搜尋、篩選與編輯。
            </EmptyState>
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: 20 }}>
            <EmptyState
              icon={<SearchX size={24} />}
              title="找不到符合條件的交易"
              actions={
                <>
                  {anyFilter && <Button onClick={clearAll}>清除篩選</Button>}
                  {period !== 'all' && (
                    <Button variant="ghost" onClick={() => (setState((s) => ({ ...s, period: 'all' })), setPage(0))}>
                      搜尋全部期間
                    </Button>
                  )}
                </>
              }
            >
              {period !== 'all' ? `目前只顯示${periodLabel}。` : '請調整搜尋文字或篩選條件。'}
            </EmptyState>
          </div>
        ) : isMobile ? (
          <MobileGroupedList onDelete={setPendingDelete} rows={rows} categoryById={categoryById} accountById={accountById} currency={currency} dateFormat={dateFormat} />
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table} data-testid="tx-table">
              <caption className="sr-only">
                交易列表，{periodLabel}，共 {filtered.length} 筆，依{SORT_LABELS[sort]}排序
              </caption>
              <thead>
                <tr>
                  <th scope="col">日期</th>
                  <th scope="col">名稱</th>
                  <th scope="col">分類</th>
                  <th scope="col" className={styles.accountCol}>
                    帳戶
                  </th>
                  <th scope="col">類型</th>
                  <th scope="col" className={styles.amountCell}>
                    金額
                  </th>
                  <th scope="col" className={styles.actionsCell}>
                    <span className="sr-only">操作</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => {
                  const cat = t.categoryId ? categoryById.get(t.categoryId) : undefined;
                  const acc = accountById.get(t.accountId)?.name ?? '未知帳戶';
                  const to = t.toAccountId ? (accountById.get(t.toAccountId)?.name ?? '未知帳戶') : '';
                  const sub = [t.note, t.tags.map((x) => `#${x}`).join(' ')].filter(Boolean).join('・');
                  const accountLabel = t.type === 'transfer' ? `${acc} → ${to}` : acc;
                  const hasSub = Boolean(sub || t.refundOf);
                  return (
                    <tr key={t.id} data-testid="transaction-row">
                      <td className={styles.dateCell}>{formatDate(t.date, dateFormat)}</td>
                      <td className={styles.nameCell}>
                        <button type="button" className={styles.titleBtn} onClick={() => ui.openTransactionForm({ mode: 'edit', id: t.id })}>
                          <TransactionGlyph t={t} categoryById={categoryById} size={30} />
                          <span className={styles.titleStack}>
                            <span className={styles.titleText}>
                              {t.title}
                              {t.isDemo && <span className={styles.demoTag}>範例</span>}
                            </span>
                            {/* The account column is hidden on narrower screens; the account then shows here. */}
                            <span className={[styles.subText, !hasSub && styles.subTextNarrowOnly].filter(Boolean).join(' ')}>
                              <span className={styles.inlineAccount}>
                                {accountLabel}
                                {hasSub && '・'}
                              </span>
                              {t.refundOf && (
                                <span className={styles.linkedTag}>
                                  <Link2 size={11} aria-hidden="true" /> 已連結原始支出
                                  {sub && '・'}
                                </span>
                              )}
                              {sub}
                            </span>
                          </span>
                        </button>
                      </td>
                      <td>
                        {t.type === 'transfer' ? (
                          <span className={pageStyles.muted}>—</span>
                        ) : (
                          <span className={styles.catCell}>
                            <ColorDot colorSlot={cat?.colorSlot ?? -1} />
                            {cat?.name ?? '未分類'}
                          </span>
                        )}
                      </td>
                      <td className={`${styles.accountCell} ${styles.accountCol}`}>{accountLabel}</td>
                      <td>
                        <TypeBadge type={t.type} />
                      </td>
                      <td className={styles.amountCell}>
                        <Amount amount={t.amount} type={t.type} currency={currency} />
                      </td>
                      <td className={styles.actionsCell}>
                        <span className={styles.actions}>
                          <IconButton size="sm" label={`編輯「${t.title}」`} onClick={() => ui.openTransactionForm({ mode: 'edit', id: t.id })}>
                            <Pencil size={15} aria-hidden="true" />
                          </IconButton>
                          <IconButton size="sm" tone="danger" label={`刪除「${t.title}」`} onClick={() => setPendingDelete(t)}>
                            <Trash2 size={15} aria-hidden="true" />
                          </IconButton>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {filtered.length > PAGE_SIZE && (
          <nav className={styles.pager} aria-label="分頁">
            <span>
              第 {safePage * PAGE_SIZE + 1}–{Math.min((safePage + 1) * PAGE_SIZE, filtered.length)} 筆，共 {filtered.length} 筆
            </span>
            <span className={styles.pagerButtons}>
              <IconButton bordered size="sm" label="上一頁" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>
                <ChevronLeft size={16} aria-hidden="true" />
              </IconButton>
              <span aria-current="page">
                {safePage + 1} / {pageCount}
              </span>
              <IconButton bordered size="sm" label="下一頁" disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)}>
                <ChevronRight size={16} aria-hidden="true" />
              </IconButton>
            </span>
          </nav>
        )}
      </Card>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="刪除這筆交易？"
        message={
          pendingDelete && (
            <>
              「{pendingDelete.title}」{formatMoney(pendingDelete.amount, currency)}（{formatDate(pendingDelete.date, dateFormat)}）將被刪除，總覽、預算與分析會同步更新。刪除後可在提示中按「復原」。
              {transactions.some((t) => t.refundOf === pendingDelete.id) && ' 與它連結的退款會保留，但改為未連結。'}
            </>
          )
        }
        confirmLabel="刪除"
        onConfirm={() => (pendingDelete ? deleteWithUndo(pendingDelete.id) : false)}
        onClose={() => setPendingDelete(null)}
      />
      <ImportDialog
        open={importOpen}
        onClose={() => {
          setImportOpen(false);
          if (params.get('import') === '1') navigate('transactions');
        }}
      />
      <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} filtered={filtered} month={month} />
    </div>
  );
}

function MobileGroupedList({
  onDelete,
  rows,
  categoryById,
  accountById,
  currency,
  dateFormat,
}: {
  rows: Transaction[];
  onDelete: (t: Transaction) => void;
  categoryById: ReturnType<typeof useLookups>['categoryById'];
  accountById: ReturnType<typeof useLookups>['accountById'];
  currency: ReturnType<typeof useSettings>['currency'];
  dateFormat: ReturnType<typeof useSettings>['dateFormat'];
}) {
  const groups: { date: string; items: Transaction[] }[] = [];
  for (const t of rows) {
    const last = groups[groups.length - 1];
    if (last && last.date === t.date) last.items.push(t);
    else groups.push({ date: t.date, items: [t] });
  }
  return (
    <div>
      {groups.map((g) => (
        <section key={g.items[0]!.id} aria-label={formatDate(g.date, dateFormat)}>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 16px', fontSize: 12, color: 'var(--text-secondary)', background: 'var(--surface-2)', borderTop: '1px solid var(--border)' }}>
            <span>
              {formatDate(g.date, dateFormat)} {weekdayLabel(g.date)}
            </span>
          </div>
          <TransactionList
            transactions={g.items}
            onDelete={onDelete}
            categoryById={categoryById}
            accountById={accountById}
            currency={currency}
            dateFormat={dateFormat}
            ariaLabel={formatDate(g.date, dateFormat)}
          />
        </section>
      ))}
    </div>
  );
}
