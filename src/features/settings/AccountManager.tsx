import { Archive, ArchiveRestore, Banknote, CreditCard, Landmark, Pencil, PiggyBank, Plus, Smartphone, Trash2, type LucideIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button, IconButton } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { ctl, Field, MoneyInput, SelectInput, TextInput } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { Badge, Card } from '../../components/ui/misc';
import { ACCOUNT_TYPE_LABEL } from '../../data/defaults';
import { currencyInfo, formatMoney, parseAmount, toPlainNumber } from '../../domain/money';
import { accountBalances } from '../../domain/stats';
import type { Account, AccountType } from '../../domain/types';
import { addAccount, deleteAccount, updateAccount } from '../../store/actions';
import { useAppData } from '../../store/store';
import { toast } from '../../store/ui';
import styles from './settings.module.css';

const TYPE_ICON: Record<AccountType, LucideIcon> = { cash: Banknote, bank: Landmark, credit: CreditCard, savings: PiggyBank, ewallet: Smartphone };

type Target = { mode: 'create' } | { mode: 'edit'; account: Account };

export function AccountManager() {
  const accounts = useAppData((d) => d.accounts);
  const transactions = useAppData((d) => d.transactions);
  const currency = useAppData((d) => d.settings.currency);
  const [target, setTarget] = useState<Target | null>(null);
  const [session, setSession] = useState(0);
  const [toDelete, setToDelete] = useState<Account | null>(null);
  const balances = useMemo(() => accountBalances(transactions, accounts), [transactions, accounts]);
  const usage = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of transactions) {
      m.set(t.accountId, (m.get(t.accountId) ?? 0) + 1);
      if (t.toAccountId) m.set(t.toAccountId, (m.get(t.toAccountId) ?? 0) + 1);
    }
    return m;
  }, [transactions]);

  const open = (t: Target) => {
    setSession((n) => n + 1);
    setTarget(t);
  };

  return (
    <Card
      title="帳戶管理"
      subtitle="餘額 = 期初餘額 + 收入 + 退款 − 支出 ± 轉帳。信用卡為負數代表尚未繳清的金額。"
      id="accounts"
      flush
      actions={
        <Button size="sm" icon={<Plus size={14} aria-hidden="true" />} onClick={() => open({ mode: 'create' })}>
          新增帳戶
        </Button>
      }
    >
      <ul className={styles.list}>
        {accounts.map((a) => {
          const Icon = TYPE_ICON[a.type];
          const balance = balances.get(a.id) ?? a.openingBalance;
          const used = usage.get(a.id) ?? 0;
          return (
            <li key={a.id} className={styles.row} data-testid="account-row">
              <span style={{ width: 30, height: 30, borderRadius: 6, display: 'grid', placeItems: 'center', background: 'var(--surface-sunken)', color: 'var(--text-secondary)' }} aria-hidden="true">
                <Icon size={16} />
              </span>
              <div className={styles.rowMain}>
                <span className={styles.rowName}>
                  <span>{a.name}</span>
                  {a.archived && <Badge>已封存</Badge>}
                  {a.isDemo && <Badge tone="info">範例</Badge>}
                </span>
                <span className={styles.rowMeta}>
                  {ACCOUNT_TYPE_LABEL[a.type]}・{used} 筆交易・餘額{' '}
                  <span style={{ color: balance < 0 ? 'var(--expense)' : 'var(--text-primary)', fontWeight: 500 }}>{formatMoney(balance, currency)}</span>
                </span>
              </div>
              <div className={styles.rowActions}>
                <IconButton size="sm" label={`編輯帳戶「${a.name}」`} onClick={() => open({ mode: 'edit', account: a })}>
                  <Pencil size={15} aria-hidden="true" />
                </IconButton>
                <IconButton
                  size="sm"
                  label={a.archived ? `取消封存「${a.name}」` : `封存「${a.name}」`}
                  onClick={() => {
                    const r = updateAccount(a.id, { archived: !a.archived });
                    if (r.ok) toast.success(a.archived ? `已取消封存「${a.name}」` : `已封存「${a.name}」，新增交易時不再顯示`);
                    else toast.error(r.error);
                  }}
                >
                  {a.archived ? <ArchiveRestore size={15} aria-hidden="true" /> : <Archive size={15} aria-hidden="true" />}
                </IconButton>
                <IconButton
                  size="sm"
                  tone="danger"
                  label={used > 0 ? `「${a.name}」有交易紀錄，無法刪除（可封存）` : `刪除帳戶「${a.name}」`}
                  disabled={used > 0}
                  onClick={() => setToDelete(a)}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </IconButton>
              </div>
            </li>
          );
        })}
      </ul>
      <AccountDialog key={session} target={target} onClose={() => setTarget(null)} />
      <ConfirmDialog
        open={toDelete !== null}
        title={`刪除帳戶「${toDelete?.name ?? ''}」？`}
        message="這個帳戶沒有任何交易紀錄，刪除後無法復原。"
        confirmLabel="刪除帳戶"
        onConfirm={() => {
          if (!toDelete) return false;
          const r = deleteAccount(toDelete.id);
          if (!r.ok) {
            toast.error(r.error);
            return false;
          }
          toast.success(`已刪除帳戶「${toDelete.name}」`);
          return true;
        }}
        onClose={() => setToDelete(null)}
      />
    </Card>
  );
}

function AccountDialog({ target, onClose }: { target: Target | null; onClose: () => void }) {
  const currency = useAppData((d) => d.settings.currency);
  const [frozen] = useState(target);
  const t = target ?? frozen;
  const editing = t?.mode === 'edit' ? t.account : null;
  const [name, setName] = useState(editing?.name ?? '');
  const [type, setType] = useState<AccountType>(editing?.type ?? 'bank');
  const [opening, setOpening] = useState(editing ? toPlainNumber(editing.openingBalance, currency) : '');
  const [errors, setErrors] = useState<{ name?: string; opening?: string }>({});

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!name.trim()) next.name = '請輸入帳戶名稱';
    else if (name.trim().length > 30) next.name = '名稱最多 30 個字';
    let openingBalance = 0;
    if (opening.trim()) {
      const p = parseAmount(opening, currency, { allowNegative: true });
      if (!p.ok) next.opening = p.error;
      else openingBalance = p.value;
    }
    setErrors(next);
    if (next.name || next.opening) return;
    const r = editing ? updateAccount(editing.id, { name, type, openingBalance }) : addAccount({ name, type, openingBalance });
    if (!r.ok) return setErrors({ name: r.error });
    toast.success(editing ? `已更新帳戶「${name.trim()}」` : `已新增帳戶「${name.trim()}」`);
    onClose();
  };

  return (
    <Modal
      open={target !== null}
      onClose={onClose}
      title={editing ? '編輯帳戶' : '新增帳戶'}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" type="submit" form="account-form">
            儲存
          </Button>
        </>
      }
    >
      <form id="account-form" className={styles.formStack} onSubmit={submit} noValidate>
        <Field label="帳戶名稱" error={errors.name}>
          {(p) => <TextInput {...ctl(p)} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} data-autofocus placeholder="例如：郵局帳戶" />}
        </Field>
        <Field label="類型" hint={type === 'credit' ? '信用卡刷卡記為「支出」，繳卡費記為「轉帳」（銀行 → 信用卡），避免重複計算。' : undefined}>
          {(p) => (
            <SelectInput {...ctl(p)} value={type} onChange={(e) => setType(e.target.value as AccountType)}>
              {(Object.keys(ACCOUNT_TYPE_LABEL) as AccountType[]).map((k) => (
                <option key={k} value={k}>
                  {ACCOUNT_TYPE_LABEL[k]}
                </option>
              ))}
            </SelectInput>
          )}
        </Field>
        <Field label="期初餘額" optional error={errors.opening} hint="開始記帳時帳戶內的金額。信用卡若有未繳款可填負數。">
          {(p) => <MoneyInput {...ctl(p)} symbol={currencyInfo(currency).symbol} value={opening} onChange={(e) => setOpening(e.target.value)} placeholder="0" />}
        </Field>
      </form>
    </Modal>
  );
}
