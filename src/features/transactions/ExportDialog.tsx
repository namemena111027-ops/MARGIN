import { Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { ctl, Field, SelectInput, TextInput } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { formatMonthLabel, monthRange, toLocalISODate } from '../../domain/dates';
import { inRange } from '../../domain/stats';
import type { MonthKey, Transaction } from '../../domain/types';
import { transactionsToCsv } from '../../services/csv';
import { useAppData } from '../../store/store';
import { toast } from '../../store/ui';
import { downloadText } from '../../utils/download';
import styles from './ImportExport.module.css';

type Scope = 'all' | 'filtered' | 'month' | 'range' | 'category';

export function ExportDialog({
  open,
  onClose,
  filtered,
  month,
}: {
  open: boolean;
  onClose: () => void;
  filtered: readonly Transaction[];
  month: MonthKey;
}) {
  const transactions = useAppData((d) => d.transactions);
  const categories = useAppData((d) => d.categories);
  const accounts = useAppData((d) => d.accounts);
  const currency = useAppData((d) => d.settings.currency);
  const [scope, setScope] = useState<Scope>('filtered');
  const mr = monthRange(month);
  const [start, setStart] = useState(mr.start);
  const [end, setEnd] = useState(mr.end);
  const [categoryId, setCategoryId] = useState(categories.find((c) => c.kind === 'expense')?.id ?? '');

  const rangeError = scope === 'range' && (!start || !end || start > end) ? '請選擇有效的起訖日期（開始日不可晚於結束日）' : null;

  const selection = useMemo<readonly Transaction[]>(() => {
    switch (scope) {
      case 'all':
        return transactions;
      case 'filtered':
        return filtered;
      case 'month':
        return inRange(transactions, monthRange(month));
      case 'range':
        return start && end && start <= end ? inRange(transactions, { start, end }) : [];
      case 'category':
        return transactions.filter((t) => t.categoryId === categoryId);
    }
  }, [scope, transactions, filtered, month, start, end, categoryId]);

  const options: { value: Scope; label: string; count: number | null }[] = [
    { value: 'filtered', label: '目前篩選結果', count: filtered.length },
    { value: 'month', label: formatMonthLabel(month), count: inRange(transactions, monthRange(month)).length },
    { value: 'all', label: '全部交易', count: transactions.length },
    { value: 'range', label: '自訂期間', count: null },
    { value: 'category', label: '指定分類', count: null },
  ];

  const doExport = () => {
    if (rangeError || selection.length === 0) return;
    const csv = transactionsToCsv(selection, { categories, accounts, currency });
    const stamp = toLocalISODate().replaceAll('-', '');
    downloadText(csv, `margin-transactions-${stamp}.csv`, 'text/csv');
    toast.success(`已匯出 ${selection.length} 筆交易`);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="匯出 CSV"
      description="檔案只會下載到這台裝置，不會上傳到任何地方。"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" icon={<Download size={16} aria-hidden="true" />} onClick={doExport} disabled={selection.length === 0 || Boolean(rangeError)} data-testid="export-confirm">
            匯出 {selection.length} 筆
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        <fieldset className={styles.radioList}>
          <legend>匯出範圍</legend>
          {options.map((o) => (
            <label key={o.value} className={styles.radio}>
              <input type="radio" name="export-scope" value={o.value} checked={scope === o.value} onChange={() => setScope(o.value)} />
              {o.label}
              {o.count !== null && <span className={styles.radioHint}>{o.count} 筆</span>}
            </label>
          ))}
        </fieldset>
        {scope === 'range' && (
          <div className={styles.rangeRow}>
            <Field label="開始日期" error={rangeError ?? undefined}>
              {(p) => <TextInput {...ctl(p)} type="date" value={start} onChange={(e) => setStart(e.target.value)} />}
            </Field>
            <Field label="結束日期">{(p) => <TextInput {...ctl(p)} type="date" value={end} onChange={(e) => setEnd(e.target.value)} />}</Field>
          </div>
        )}
        {scope === 'category' && (
          <Field label="分類" hint={`${selection.length} 筆`}>
            {(p) => (
              <SelectInput {...ctl(p)} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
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
        )}
        <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
          欄位：日期、類型、名稱、金額、分類、帳戶、轉入帳戶、備註、標籤。檔案可用 Excel 或 Google 試算表開啟，也能再匯入 MARGIN。
        </p>
      </div>
    </Modal>
  );
}
