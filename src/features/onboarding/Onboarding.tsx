import { ArrowLeft, ArrowRight, Check, FlaskConical, Lock, Plus, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Button, IconButton } from '../../components/ui/Button';
import { ctl, Field, MoneyInput, SelectInput, TextInput } from '../../components/ui/Field';
import { Wordmark } from '../../components/ui/Logo';
import { Segmented } from '../../components/ui/misc';
import { ACCOUNT_TYPE_LABEL } from '../../data/defaults';
import { generateDemoData } from '../../data/demo';
import { totalsForMonth } from '../../domain/stats';
import { formatMoney } from '../../domain/money';
import { addMonths, formatMonthLabel, monthOf } from '../../domain/dates';
import { newId } from '../../domain/ids';
import { CURRENCIES, CURRENCY_CODES, currencyInfo, parseAmount, toPlainNumber } from '../../domain/money';
import type { Account, AccountType, CurrencyCode, TransactionType } from '../../domain/types';
import { validateTransactionDraft, type TransactionInput } from '../../domain/validation';
import { finishOnboarding, loadDemoData } from '../../store/actions';
import { store, useAppData } from '../../store/store';
import { toast, useUI } from '../../store/ui';
import styles from './Onboarding.module.css';

const STEPS = ['貨幣', '帳戶', '預算', '第一筆交易'] as const;

interface AccountRow {
  id: string;
  name: string;
  type: AccountType;
  opening: string;
}

const CURRENCY_NAME: Record<CurrencyCode, string> = { TWD: '新台幣', USD: '美元', JPY: '日圓', EUR: '歐元', HKD: '港幣' };

// This preview never touches storage. The same deterministic generator
// supplies the opt-in sample ledger on the next screen.
function SampleWindow({ today }: { today: string }) {
  const [offset, setOffset] = useState(0);
  const sample = useMemo(() => generateDemoData(today), [today]);
  const month = addMonths(monthOf(today), offset);
  const totals = totalsForMonth(sample.transactions, month);
  return (
    <section className={styles.window} aria-label="範例收支預覽">
      <div className={styles.sampleTop}>
        <span><FlaskConical size={15} aria-hidden="true" /> 範例資料</span>
        <div>
          <IconButton size="sm" label="預覽前一個月" disabled={offset === -2} onClick={() => setOffset(offset - 1)}><ChevronLeft size={17} /></IconButton>
          {formatMonthLabel(month)}
          <IconButton size="sm" label="預覽下一個月" disabled={offset === 0} onClick={() => setOffset(offset + 1)}><ChevronRight size={17} /></IconButton>
        </div>
      </div>
      <div className={styles.sampleFigure} aria-live="polite">
        <span>本月淨結餘</span>
        <strong key={month}>{formatMoney(totals.net, 'TWD', { sign: 'always' })}</strong>
        <p>收入 {formatMoney(totals.income, 'TWD')} <span>／</span> 支出 {formatMoney(totals.expense, 'TWD')}</p>
      </div>
    </section>
  );
}

export function Onboarding() {
  const today = useUI((s) => s.today);
  const categories = useAppData((d) => d.categories);
  const initialAccounts = useAppData((d) => d.accounts);
  const [step, setStep] = useState(-1); // -1 = welcome
  const [currency, setCurrency] = useState<CurrencyCode>(store.getData().settings.currency);
  const [accounts, setAccounts] = useState<AccountRow[]>(() =>
    initialAccounts.map((a) => ({ id: a.id, name: a.name, type: a.type, opening: a.openingBalance ? toPlainNumber(a.openingBalance, store.getData().settings.currency) : '' })),
  );
  const [accountErrors, setAccountErrors] = useState<Record<string, string>>({});
  const [budgetText, setBudgetText] = useState('');
  const [budgetError, setBudgetError] = useState<string | undefined>();
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [txTitle, setTxTitle] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState('cat_food');
  const [txAccount, setTxAccount] = useState('');
  const [txErrors, setTxErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const symbol = currencyInfo(currency).symbol;
  const month = monthOf(today);

  const go = (next: number) => {
    setStep(next);
    requestAnimationFrame(() => headingRef.current?.focus());
  };

  const plannedAccounts = (): Account[] | null => {
    const errors: Record<string, string> = {};
    const seen = new Set<string>();
    const out: Account[] = [];
    for (const row of accounts) {
      const name = row.name.trim();
      if (!name) errors[row.id] = '請輸入帳戶名稱';
      else if (name.length > 30) errors[row.id] = '名稱最多 30 個字';
      else if (seen.has(name.toLowerCase())) errors[row.id] = '帳戶名稱重複';
      seen.add(name.toLowerCase());
      let openingBalance = 0;
      if (row.opening.trim()) {
        const p = parseAmount(row.opening, currency, { allowNegative: true });
        if (!p.ok) errors[`${row.id}-opening`] = p.error;
        else openingBalance = p.value;
      }
      out.push({ id: row.id, name, type: row.type, openingBalance, archived: false, isDemo: false });
    }
    setAccountErrors(errors);
    return Object.keys(errors).length ? null : out;
  };

  const startDemo = () => {
    setBusy(true);
    const c = loadDemoData(today);
    setBusy(false);
    if (!c.ok) toast.error(c.error);
    else toast.success('已載入範例資料。可在「設定」或上方提示列隨時清除。');
  };

  const finish = (withTransaction: boolean) => {
    const planned = plannedAccounts();
    if (!planned) return go(1);
    let overallBudget: { month: string; amount: number } | null = null;
    if (budgetText.trim()) {
      const p = parseAmount(budgetText, currency);
      if (!p.ok || p.value <= 0) {
        setBudgetError(p.ok ? '預算金額必須大於零' : p.error);
        return go(2);
      }
      overallBudget = { month, amount: p.value };
    }
    let firstTransaction: TransactionInput | null = null;
    if (withTransaction) {
      const v = validateTransactionDraft(
        {
          type: txType,
          title: txTitle,
          amountText: txAmount,
          categoryId: txCategory,
          accountId: txAccount || planned[0]!.id,
          toAccountId: '',
          date: today,
          note: '',
          tagsText: '',
          refundOf: '',
        },
        { currency, categories, accounts: planned, transactions: [] },
      );
      if (!v.ok) {
        setTxErrors(v.errors as Record<string, string>);
        return;
      }
      firstTransaction = v.value;
    }
    const r = finishOnboarding({ currency, accounts: planned, overallBudget, firstTransaction });
    if (!r.ok) toast.error(r.error);
    else toast.success('設定完成！');
  };

  if (step < 0) return (
    <main className={styles.landing}>
      <div className={styles.welcome}>
        <Wordmark size={38} />
        <div className={styles.message}>
          <h1 className={styles.title} ref={headingRef} tabIndex={-1}>
            看清每一筆收支，<br />掌握生活的<span>餘裕</span>。
          </h1>
          <p className={styles.lead}>記下日常開銷，了解錢花在哪裡。從每月收支、剩餘預算到儲蓄目標，都能回到原始紀錄。</p>
          <div className={styles.welcomeActions}>
            <Button variant="primary" onClick={() => go(0)} data-testid="onboarding-start">開始設定 <ArrowRight size={17} aria-hidden="true" /></Button>
            <Button onClick={startDemo} loading={busy} data-testid="onboarding-demo">先用範例資料看看</Button>
          </div>
        </div>
        <p className={styles.local}><Lock size={15} aria-hidden="true" /> 資料只儲存在此瀏覽器，不會自動同步。</p>
      </div>
      <SampleWindow today={today} />
    </main>
  );

  let body: ReactNode = null;
  if (step === 0) {
    body = (
      <>
        <p className={styles.stepLead}>MARGIN 以整數記錄金額，避免小數誤差。之後可在設定中更改。</p>
        <div className={styles.currencyGrid} role="radiogroup" aria-label="貨幣">
          {CURRENCY_CODES.map((c) => (
            <label key={c} className={styles.currencyOption}>
              <input type="radio" name="currency" value={c} checked={currency === c} onChange={() => setCurrency(c)} />
              <span className={styles.currencySymbol}>{CURRENCIES[c].symbol}</span>
              <span>
                {CURRENCY_NAME[c]} <span className={styles.small}>{c}</span>
              </span>
            </label>
          ))}
        </div>
      </>
    );
  } else if (step === 1) {
    body = (
      <>
        <p className={styles.stepLead}>新增你常用的帳戶。期初餘額可留空，之後也能修改。信用卡刷卡記為支出、繳卡費記為轉帳。</p>
        <ul className={styles.accountList}>
          {accounts.map((row, i) => (
            <li key={row.id} className={styles.accountRow}>
              <Field label={`帳戶 ${i + 1} 名稱`} error={accountErrors[row.id]}>
                {(p) => (
                  <TextInput
                    {...ctl(p)}
                    value={row.name}
                    maxLength={30}
                    onChange={(e) => setAccounts((list) => list.map((x) => (x.id === row.id ? { ...x, name: e.target.value } : x)))}
                  />
                )}
              </Field>
              <Field label="類型">
                {(p) => (
                  <SelectInput
                    {...ctl(p)}
                    value={row.type}
                    onChange={(e) => setAccounts((list) => list.map((x) => (x.id === row.id ? { ...x, type: e.target.value as AccountType } : x)))}
                  >
                    {(Object.keys(ACCOUNT_TYPE_LABEL) as AccountType[]).map((k) => (
                      <option key={k} value={k}>
                        {ACCOUNT_TYPE_LABEL[k]}
                      </option>
                    ))}
                  </SelectInput>
                )}
              </Field>
              <Field label="期初餘額" optional error={accountErrors[`${row.id}-opening`]}>
                {(p) => (
                  <MoneyInput
                    {...ctl(p)}
                    symbol={symbol}
                    value={row.opening}
                    placeholder="0"
                    onChange={(e) => setAccounts((list) => list.map((x) => (x.id === row.id ? { ...x, opening: e.target.value } : x)))}
                  />
                )}
              </Field>
              <IconButton
                label={`移除帳戶 ${row.name || i + 1}`}
                tone="danger"
                disabled={accounts.length <= 1}
                onClick={() => setAccounts((list) => list.filter((x) => x.id !== row.id))}
                className={styles.removeBtn}
              >
                <Trash2 size={16} aria-hidden="true" />
              </IconButton>
            </li>
          ))}
        </ul>
        {accounts.length < 8 && (
          <Button
            size="sm"
            variant="ghost"
            icon={<Plus size={14} aria-hidden="true" />}
            onClick={() => setAccounts((list) => [...list, { id: newId('acc'), name: '', type: 'bank', opening: '' }])}
          >
            新增帳戶
          </Button>
        )}
      </>
    );
  } else if (step === 2) {
    body = (
      <>
        <p className={styles.stepLead}>設定{formatMonthLabel(month)}的總支出上限（選填）。之後可在「預算管理」為各分類設定預算。</p>
        <Field label="每月總預算" optional error={budgetError} hint="留空即跳過。">
          {(p) => (
            <MoneyInput
              {...ctl(p)}
              symbol={symbol}
              value={budgetText}
              placeholder="例如 30000"
              onChange={(e) => {
                setBudgetText(e.target.value);
                setBudgetError(undefined);
              }}
            />
          )}
        </Field>
      </>
    );
  } else if (step === 3) {
    const kind = txType === 'income' ? 'income' : 'expense';
    const cats = categories.filter((c) => c.kind === kind);
    body = (
      <>
        <p className={styles.stepLead}>記下今天的一筆收入或支出（選填）。</p>
        <div className={styles.txForm}>
          <Segmented<TransactionType>
            label="類型"
            value={txType}
            onChange={(v) => {
              setTxType(v);
              setTxCategory(v === 'income' ? 'cat_salary' : 'cat_food');
            }}
            options={[
              { value: 'expense', label: '支出' },
              { value: 'income', label: '收入' },
            ]}
          />
          <Field label="名稱" error={txErrors.title}>
            {(p) => <TextInput {...ctl(p)} value={txTitle} onChange={(e) => setTxTitle(e.target.value)} placeholder={txType === 'income' ? '例如：薪資' : '例如：午餐'} maxLength={80} />}
          </Field>
          <Field label="金額" error={txErrors.amountText}>
            {(p) => <MoneyInput {...ctl(p)} symbol={symbol} value={txAmount} onChange={(e) => setTxAmount(e.target.value)} placeholder="0" />}
          </Field>
          <Field label="分類" error={txErrors.categoryId}>
            {(p) => (
              <SelectInput {...ctl(p)} value={txCategory} onChange={(e) => setTxCategory(e.target.value)}>
                {cats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </SelectInput>
            )}
          </Field>
          <Field label="帳戶" error={txErrors.accountId}>
            {(p) => (
              <SelectInput {...ctl(p)} value={txAccount || accounts[0]?.id} onChange={(e) => setTxAccount(e.target.value)}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name || '（未命名帳戶）'}
                  </option>
                ))}
              </SelectInput>
            )}
          </Field>
        </div>
      </>
    );
  }

  return (
    <div className={styles.screen}>
      <main className={styles.panel} aria-labelledby={step >= 0 ? 'onboarding-step-title' : undefined}>
          <div className={styles.stepWrap} key={step}>
            <div className={styles.progressRow}>
              <Wordmark size={24} subtitle={false} />
              <ol className={styles.steps} aria-label="設定步驟">
                {STEPS.map((s, i) => (
                  <li key={s} data-state={i < step ? 'done' : i === step ? 'current' : 'todo'} aria-current={i === step ? 'step' : undefined}>
                    <span className={styles.stepDot} aria-hidden="true">
                      {i < step ? <Check size={12} /> : i + 1}
                    </span>
                    <span className={styles.stepName}>{s}</span>
                  </li>
                ))}
              </ol>
            </div>
            <h1 className={styles.stepTitle} id="onboarding-step-title" ref={headingRef} tabIndex={-1}>
              {step === 0 ? '選擇貨幣' : step === 1 ? '設定帳戶' : step === 2 ? '每月預算' : '第一筆交易'}
            </h1>
            <div className={styles.stepBody}>{body}</div>
            <div className={styles.footer}>
              <Button variant="ghost" icon={<ArrowLeft size={16} aria-hidden="true" />} onClick={() => go(step - 1)}>
                上一步
              </Button>
              <span style={{ flex: 1 }} />
              {step === 1 && (
                <Button variant="primary" onClick={() => plannedAccounts() && go(2)}>
                  下一步
                </Button>
              )}
              {step === 0 && (
                <Button variant="primary" onClick={() => go(1)}>
                  下一步
                </Button>
              )}
              {step === 2 && (
                <>
                  {!budgetText.trim() && (
                    <Button variant="ghost" onClick={() => go(3)}>
                      略過
                    </Button>
                  )}
                  <Button
                    variant="primary"
                    onClick={() => {
                      if (budgetText.trim()) {
                        const p = parseAmount(budgetText, currency);
                        if (!p.ok || p.value <= 0) return setBudgetError(p.ok ? '預算金額必須大於零' : p.error);
                      }
                      go(3);
                    }}
                  >
                    下一步
                  </Button>
                </>
              )}
              {step === 3 && (
                <>
                  <Button onClick={() => finish(false)} data-testid="onboarding-skip-tx">
                    略過並完成
                  </Button>
                  <Button variant="primary" onClick={() => finish(true)} data-testid="onboarding-finish">
                    新增並完成
                  </Button>
                </>
              )}
            </div>
          </div>
      </main>
    </div>
  );
}
