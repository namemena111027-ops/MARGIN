import { ChevronDown, Trash2, Undo2 } from 'lucide-react';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Field, MoneyInput, SelectInput, TextArea, TextInput } from '../../components/ui/Field';
import { Segmented } from '../../components/ui/misc';
import { Modal } from '../../components/ui/Modal';
import { ACCOUNT_TYPE_LABEL, TRANSACTION_TYPE_LABEL } from '../../data/defaults';
import { formatDate, formatMonthLabel, monthOf } from '../../domain/dates';
import { currencyInfo, formatMoney, toPlainNumber } from '../../domain/money';
import type { Transaction, TransactionType } from '../../domain/types';
import { categoryKindFor, refundedAmount, validateTransactionDraft, type DraftField, type TransactionDraft } from '../../domain/validation';
import { addTransaction, deleteTransaction, restoreTransaction, updateTransaction } from '../../store/actions';
import { store, useAppData } from '../../store/store';
import { toast, ui, useUI, type TransactionDefaults } from '../../store/ui';

import { EntryShortcuts } from './EntryShortcuts';
import styles from './TransactionForm.module.css';

const TYPE_OPTIONS: { value: TransactionType; label: string }[] = [
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
  { value: 'transfer', label: '轉帳' },
  { value: 'refund', label: '退款' },
];

const TYPE_HELP: Record<TransactionType, string> = {
  expense: '花出去的錢。用信用卡付款也記為支出。',
  income: '薪資、獎金等收入。',
  transfer: '在自己的帳戶之間移動資金（例如繳信用卡費、存入儲蓄），不計入收入或支出。',
  refund: '退回的錢會沖減該分類的支出，不算收入。',
};

/** Delete a transaction with an undo toast. Shared by the form and the transaction list. */
export function deleteWithUndo(id: string) {
  const r = deleteTransaction(id);
  if (!r.ok) {
    toast.error(r.error);
    return false;
  }
  const deleted = r.deleted!;
  toast.success(`已刪除「${deleted.transaction.title}」`, {
    action: {
      label: '復原',
      onAction: () => {
        const u = restoreTransaction(deleted);
        if (u.ok) toast.success('已復原交易');
        else toast.error(u.error);
      },
    },
  });
  return true;
}

function draftFrom(tx: Transaction | undefined, defaults: TransactionDefaults | undefined, ctx: { today: string; currency: ReturnType<typeof store.getData>['settings']['currency'] }): TransactionDraft {
  const data = store.getData();
  const firstAccount = data.accounts.find((a) => !a.archived)?.id ?? '';
  if (tx) {
    return {
      type: tx.type,
      title: tx.title,
      amountText: toPlainNumber(tx.amount, ctx.currency),
      categoryId: tx.categoryId ?? '',
      accountId: tx.accountId,
      toAccountId: tx.toAccountId ?? '',
      date: tx.date,
      note: tx.note,
      tagsText: tx.tags.join(', '),
      refundOf: tx.refundOf ?? '',
    };
  }
  const type = defaults?.type ?? 'expense';
  const original = defaults?.refundOf ? data.transactions.find((t) => t.id === defaults.refundOf) : undefined;
  const kind = categoryKindFor(type);
  const firstCat = kind ? (data.categories.find((c) => c.kind === kind)?.id ?? '') : '';
  return {
    type,
    title: original ? `${original.title}退款` : defaults?.title ?? '',
    amountText: defaults?.amountText ?? '',
    categoryId: original?.categoryId ?? defaults?.categoryId ?? firstCat,
    accountId: original?.accountId ?? defaults?.accountId ?? firstAccount,
    toAccountId: data.accounts.find((a) => !a.archived && a.id !== firstAccount)?.id ?? '',
    date: defaults?.date ?? ctx.today,
    note: '',
    tagsText: '',
    refundOf: original?.id ?? '',
  };
}

/** The global add / edit transaction dialog (opened from the header, the FAB and lists). */
export function TransactionFormModal() {
  const form = useUI((s) => s.txForm);
  // A new "session" (fresh form state) starts each time the dialog opens for a target.
  // Closing keeps the same session so the exit animation can play.
  const openKey = form.open ? (form.mode === 'edit' ? `edit-${form.id}` : `create-${JSON.stringify(form.defaults ?? {})}`) : null;
  const [session, setSession] = useState(0);
  const [prevKey, setPrevKey] = useState<string | null>(null);
  if (openKey !== prevKey) {
    setPrevKey(openKey);
    if (openKey !== null) setSession((n) => n + 1);
  }
  if (session === 0) return null;
  return <TransactionFormDialog key={session} />;
}

function TransactionFormDialog() {
  const liveForm = useUI((s) => s.txForm);
  // The target is fixed for the life of this dialog session (also while it animates out).
  const [form] = useState(liveForm);
  const today = useUI((s) => s.today);
  const viewMonth = useUI((s) => s.month);
  const transactions = useAppData((d) => d.transactions);
  const categories = useAppData((d) => d.categories);
  const accounts = useAppData((d) => d.accounts);
  const currency = useAppData((d) => d.settings.currency);
  const dateFormat = useAppData((d) => d.settings.dateFormat);

  const editing = form.open && form.mode === 'edit' ? transactions.find((t) => t.id === form.id) : undefined;
  const [draft, setDraft] = useState<TransactionDraft>(() =>
    draftFrom(editing, form.open && form.mode === 'create' ? form.defaults : undefined, { today, currency }),
  );
  const [errors, setErrors] = useState<Partial<Record<DraftField, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(form.open && form.mode === 'create' && !!form.defaults?.accountId);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const submitting = useRef(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const fieldRefs = useRef<Partial<Record<DraftField, HTMLElement | null>>>({});

  const open = liveForm.open;
  const isEdit = form.open && form.mode === 'edit';
  const missing = isEdit && !editing && open;
  const compact = !isEdit && (draft.type === 'expense' || draft.type === 'income');
  const showDetails = !compact || expanded;
  const kind = categoryKindFor(draft.type);
  const catOptions = useMemo(() => categories.filter((c) => c.kind === kind), [categories, kind]);
  const accountOptions = accounts.filter((a) => !a.archived || a.id === draft.accountId || a.id === draft.toAccountId);
  const refundCandidates = useMemo(() => {
    if (draft.type !== 'refund') return [];
    const matches = transactions
      .filter((t) => t.type === 'expense' && t.id !== editing?.id && (!draft.categoryId || t.categoryId === draft.categoryId))
      .sort((a, b) => b.date.localeCompare(a.date));
    const recent = matches.slice(0, 60);
    const source = matches.find((t) => t.id === draft.refundOf);
    if (source && !recent.includes(source)) recent.unshift(source);
    return recent;
  }, [transactions, draft.type, draft.categoryId, draft.refundOf, editing?.id]);
  const linkedRefunds = editing ? transactions.filter((t) => t.refundOf === editing.id).length : 0;

  const set = <K extends keyof TransactionDraft>(field: K, value: TransactionDraft[K]) => {
    setDraft((d) => ({ ...d, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const changeType = (type: TransactionType) => {
    setDraft((d) => {
      const nextKind = categoryKindFor(type);
      const cat = categories.find((c) => c.id === d.categoryId);
      const categoryId = nextKind ? (cat && cat.kind === nextKind ? cat.id : (categories.find((c) => c.kind === nextKind)?.id ?? '')) : d.categoryId;
      return { ...d, type, categoryId, refundOf: type === 'refund' ? d.refundOf : '' };
    });
    setErrors({});
  };

  const close = () => ui.closeTransactionForm();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (submitting.current) return; // guards double submit (Enter + click)
    const result = validateTransactionDraft(draft, { currency, categories, accounts, transactions, editingId: editing?.id });
    if (!result.ok) {
      setErrors(result.errors);
      const order: DraftField[] = ['title', 'amountText', 'categoryId', 'date', 'accountId', 'toAccountId', 'refundOf', 'note', 'tagsText'];
      const first = order.find((f) => result.errors[f]);
      if (first) {
        if (showDetails || ['title', 'amountText', 'categoryId'].includes(first)) fieldRefs.current[first]?.focus();
        else {
          setExpanded(true);
          requestAnimationFrame(() => fieldRefs.current[first]?.focus());
        }
      }
      return;
    }
    submitting.current = true;
    const r = editing ? updateTransaction(editing.id, result.value) : addTransaction(result.value);
    if (!r.ok) {
      submitting.current = false;
      setFormError(r.error);
      return;
    }
    if (form.open && form.mode === 'create' && 'id' in r && typeof r.id === 'string') form.onCreated?.(r.id);
    const v = result.value;
    const txMonth = monthOf(v.date);
    const amountText = formatMoney(v.amount, currency);
    const verb = editing ? '已更新' : '已新增';
    if (txMonth !== viewMonth) {
      toast.success(`${verb}「${v.title}」${amountText}（${formatMonthLabel(txMonth)}）`, {
        action: { label: '前往該月', onAction: () => ui.setMonth(txMonth) },
      });
    } else {
      toast.success(`${verb}「${v.title}」${amountText}`);
    }
    close();
  };

  const ref = (field: DraftField) => (el: HTMLElement | null) => {
    fieldRefs.current[field] = el;
  };

  const formId = 'transaction-form';
  return (
    <>
      <Modal
        open={open && !confirmDelete}
        onClose={close}
        title={missing ? '找不到交易' : isEdit ? '編輯交易' : '新增交易'}
        description={missing ? undefined : TYPE_HELP[draft.type]}
        initialFocusRef={compact && window.matchMedia('(pointer: coarse)').matches ? undefined : titleRef}
        dismissible={false}
        footer={
          missing ? (
            <Button onClick={close}>關閉</Button>
          ) : (
            <>
              {editing && (
                <div style={{ marginRight: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Button variant="dangerGhost" icon={<Trash2 size={16} aria-hidden="true" />} onClick={() => setConfirmDelete(true)}>
                    刪除
                  </Button>
                  {editing.type === 'expense' && (
                    <Button
                      variant="ghost"
                      icon={<Undo2 size={16} aria-hidden="true" />}
                      onClick={() => ui.openTransactionForm({ mode: 'create', defaults: { type: 'refund', refundOf: editing.id } })}
                    >
                      記錄退款
                    </Button>
                  )}
                </div>
              )}
              <Button variant="secondary" onClick={close}>
                取消
              </Button>
              <Button variant="primary" type="submit" form={formId}>
                {isEdit ? '儲存變更' : '新增'}
              </Button>
            </>
          )
        }
      >
        {missing ? (
          <p>這筆交易可能已在其他分頁被刪除。</p>
        ) : (
          <form id={formId} className={styles.form} onSubmit={submit} noValidate>
            {formError && (
              <p className={styles.formError} role="alert">
                {formError}
              </p>
            )}
            <div className={styles.typeRow}>
              <Segmented label="交易類型" value={draft.type} options={TYPE_OPTIONS} onChange={changeType} />
            </div>

            {compact && kind && <EntryShortcuts key={kind} kind={kind} title={draft.title} amountText={draft.amountText}
              onChoose={choice => {
                setDraft(d => ({ ...d, ...choice }));
                setErrors(e => ({ ...e, title: undefined, amountText: undefined,
                  ...(choice.categoryId && { categoryId: undefined }), ...(choice.accountId && { accountId: undefined }) }));
                setFormError(null);
              }} />}

            <Field label="名稱" error={errors.title} className={styles.full}>
              {({ id, describedBy, invalid }) => (
                <TextInput
                  id={id}
                  ref={(el) => {
                    titleRef.current = el;
                    ref('title')(el);
                  }}
                  value={draft.title}
                  onChange={(e) => set('title', e.target.value)}
                  placeholder={draft.type === 'income' ? '例如：十二月薪資' : draft.type === 'transfer' ? '例如：繳信用卡費' : '例如：午餐便當'}
                  maxLength={80}
                  aria-describedby={describedBy}
                  invalid={invalid}
                  autoComplete="off"
                  enterKeyHint="next"
                />
              )}
            </Field>

            <Field label="金額" error={errors.amountText} className={kind ? styles.amount : styles.full}>
              {({ id, describedBy, invalid }) => (
                <MoneyInput
                  id={id}
                  ref={ref('amountText')}
                  symbol={currencyInfo(currency).symbol}
                  value={draft.amountText}
                  onChange={(e) => set('amountText', e.target.value)}
                  placeholder="0"
                  aria-describedby={describedBy}
                  invalid={invalid}
                />
              )}
            </Field>

            {kind && (
              <Field label="分類" error={errors.categoryId}>
                {({ id, describedBy, invalid }) => (
                  <SelectInput
                    id={id}
                    ref={ref('categoryId')}
                    value={draft.categoryId}
                    onChange={(e) => {
                      set('categoryId', e.target.value);
                      if (compact && !draft.title.trim()) set('title', e.target.selectedOptions[0]?.text ?? '');
                      if (draft.refundOf) set('refundOf', '');
                    }}
                    aria-describedby={describedBy}
                    invalid={invalid}
                  >
                    {!catOptions.some((c) => c.id === draft.categoryId) && <option value="">請選擇分類</option>}
                    {catOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </SelectInput>
                )}
              </Field>
            )}

            {compact && (
              <button type="button" className={styles.disclosure} aria-expanded={expanded} aria-controls="transaction-details"
                onClick={() => setExpanded((value) => !value)}>
                <span>更多選項</span>
                <small>{accounts.find((a) => a.id === draft.accountId)?.name} · {draft.date === today ? '今天' : formatDate(draft.date, dateFormat)}</small>
                <ChevronDown size={16} aria-hidden="true" />
              </button>
            )}
            <div id="transaction-details" className={styles.disclosureBody} inert={!showDetails}>
              <div className={styles.details}>
                <Field label="日期" error={errors.date}>
                  {({ id, describedBy, invalid }) => (
                    <TextInput
                      id={id}
                      ref={ref('date')}
                      type="date"
                      value={draft.date}
                      onChange={(e) => set('date', e.target.value)}
                      aria-describedby={describedBy}
                      invalid={invalid}
                      required
                    />
                  )}
                </Field>

                <Field label={draft.type === 'transfer' ? '轉出帳戶' : draft.type === 'income' || draft.type === 'refund' ? '存入帳戶' : '付款帳戶'} error={errors.accountId}>
                  {({ id, describedBy, invalid }) => (
                    <SelectInput id={id} ref={ref('accountId')} value={draft.accountId} onChange={(e) => set('accountId', e.target.value)} aria-describedby={describedBy} invalid={invalid}>
                      {!draft.accountId && <option value="">請選擇帳戶</option>}
                      {accountOptions.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}（{ACCOUNT_TYPE_LABEL[a.type]}）
                        </option>
                      ))}
                    </SelectInput>
                  )}
                </Field>

                {draft.type === 'transfer' && (
                  <Field label="轉入帳戶" error={errors.toAccountId}>
                    {({ id, describedBy, invalid }) => (
                      <SelectInput id={id} ref={ref('toAccountId')} value={draft.toAccountId} onChange={(e) => set('toAccountId', e.target.value)} aria-describedby={describedBy} invalid={invalid}>
                        <option value="">請選擇帳戶</option>
                        {accountOptions
                          .filter((a) => a.id !== draft.accountId)
                          .map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}（{ACCOUNT_TYPE_LABEL[a.type]}）
                            </option>
                          ))}
                      </SelectInput>
                    )}
                  </Field>
                )}

                {draft.type === 'refund' && (
                  <Field
                    label="原始支出"
                    optional
                    error={errors.refundOf}
                    className={styles.full}
                    hint="列出同類別最近 60 筆。更早的消費可從原交易新增退款，合計不能超過原金額。"
                  >
                    {({ id, describedBy, invalid }) => (
                      <SelectInput id={id} ref={ref('refundOf')} value={draft.refundOf} onChange={(e) => {
                        const original = transactions.find((t) => t.id === e.target.value);
                        setDraft((d) => ({ ...d, refundOf: e.target.value, categoryId: original?.categoryId ?? d.categoryId }));
                      }} aria-describedby={describedBy} invalid={invalid}>
                        <option value="">不連結</option>
                        {refundCandidates.map((t) => {
                          const left = t.amount - refundedAmount(transactions, t.id, editing?.id);
                          return (
                            <option key={t.id} value={t.id} disabled={left <= 0 && t.id !== draft.refundOf}>
                              {formatDate(t.date, dateFormat)} {t.title} {formatMoney(t.amount, currency)}
                              {left < t.amount ? `（可退 ${formatMoney(Math.max(left, 0), currency)}）` : ''}
                            </option>
                          );
                        })}
                      </SelectInput>
                    )}
                  </Field>
                )}

                <Field label="備註" optional error={errors.note} className={styles.full}>
                  {({ id, describedBy, invalid }) => (
                    <TextArea id={id} ref={ref('note')} value={draft.note} onChange={(e) => set('note', e.target.value)} rows={2} maxLength={500} aria-describedby={describedBy} invalid={invalid} />
                  )}
                </Field>

                <Field label="標籤" optional error={errors.tagsText} className={styles.full} hint="以逗號或空格分隔，例如：旅行, 出差">
                  {({ id, describedBy, invalid }) => (
                    <TextInput id={id} ref={ref('tagsText')} value={draft.tagsText} onChange={(e) => set('tagsText', e.target.value)} aria-describedby={describedBy} invalid={invalid} autoComplete="off" />
                  )}
                </Field>
              </div>
            </div>
          </form>
        )}
      </Modal>
      {editing && (
        <ConfirmDialog
          open={confirmDelete}
          title="刪除這筆交易？"
          message={
            <>
              <p>
                「{editing.title}」{TRANSACTION_TYPE_LABEL[editing.type]} {formatMoney(editing.amount, currency)}（{formatDate(editing.date, dateFormat)}）將被刪除，所有統計會重新計算。
              </p>
              {linkedRefunds > 0 && <p style={{ marginTop: 8 }}>這筆支出有 {linkedRefunds} 筆關聯退款，退款會保留但解除連結。</p>}
              <p style={{ marginTop: 8 }}>刪除後的幾秒內可以按「復原」。</p>
            </>
          }
          confirmLabel="刪除"
          onClose={() => setConfirmDelete(false)}
          onConfirm={() => {
            if (deleteWithUndo(editing.id)) close();
          }}
        />
      )}
    </>
  );
}
