import { CircleAlert, Download, FileUp, TriangleAlert } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { Badge } from '../../components/ui/misc';
import { formatMoney } from '../../domain/money';
import { TRANSACTION_TYPE_LABEL } from '../../data/defaults';
import {
  buildImportPreview,
  commitImport,
  CSV_TEMPLATE,
  defaultImportSelection,
  MAX_IMPORT_BYTES,
  type ImportPreview,
} from '../../services/csv';
import { importTransactions, undoImport } from '../../store/actions';
import { store } from '../../store/store';
import { toast } from '../../store/ui';
import { downloadText, readFileAsText } from '../../utils/download';
import styles from './ImportExport.module.css';

type RowFilter = 'all' | 'issues' | 'duplicates';

/**
 * CSV import: file → validation preview → user confirmation. Nothing is written
 * before the user presses 「匯入」, and the import can be undone afterwards.
 */
export function ImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [fileName, setFileName] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const [rowFilter, setRowFilter] = useState<RowFilter>('all');
  const inputRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setFileName(null);
    setPreview(null);
    setSelected(new Set());
    setReadError(null);
    setRowFilter('all');
    if (inputRef.current) inputRef.current.value = '';
  };

  const close = () => {
    onClose();
    // Clear after the exit animation so the content does not flash empty.
    window.setTimeout(reset, 300);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setReadError(null);
    setPreview(null);
    if (file.size > MAX_IMPORT_BYTES) {
      setReadError('檔案超過 5 MB 上限，請分批匯入。');
      return;
    }
    if (!/\.(csv|txt)$/i.test(file.name) && file.type && !/csv|text\/plain/.test(file.type)) {
      setReadError('請選擇 CSV 檔案（.csv）。');
      return;
    }
    setReading(true);
    try {
      const text = await readFileAsText(file);
      const data = store.getData();
      const p = buildImportPreview(text, { currency: data.settings.currency, categories: data.categories, accounts: data.accounts, transactions: data.transactions });
      setFileName(file.name);
      setPreview(p);
      setSelected(defaultImportSelection(p));
    } catch {
      setReadError('無法讀取這個檔案。請確認檔案未損毀，且編碼為 UTF-8。');
    } finally {
      setReading(false);
    }
  };

  const stats = useMemo(() => {
    if (!preview) return null;
    const valid = preview.rows.filter((r) => r.draft);
    return {
      total: preview.rows.length,
      valid: valid.length,
      errors: preview.rows.filter((r) => !r.draft).length,
      dupExisting: preview.rows.filter((r) => r.duplicateOfExisting).length,
      dupInFile: preview.rows.filter((r) => r.duplicateInFile).length,
      warnings: preview.rows.filter((r) => r.warnings.length > 0).length,
    };
  }, [preview]);

  const visibleRows = useMemo(() => {
    if (!preview) return [];
    if (rowFilter === 'issues') return preview.rows.filter((r) => !r.draft || r.warnings.length > 0);
    if (rowFilter === 'duplicates') return preview.rows.filter((r) => r.duplicateOfExisting || r.duplicateInFile);
    return preview.rows;
  }, [preview, rowFilter]);

  const currency = store.getData().settings.currency;
  const selectableLines = preview ? preview.rows.filter((r) => r.draft).map((r) => r.line) : [];
  const allSelected = selectableLines.length > 0 && selectableLines.every((l) => selected.has(l));

  const confirm = () => {
    if (!preview) return;
    const data = store.getData();
    const ctx = { currency: data.settings.currency, categories: data.categories, accounts: data.accounts, transactions: data.transactions };
    const result = commitImport(preview, selected, ctx);
    const r = importTransactions(result);
    if (!r.ok) {
      toast.error(r.error);
      return;
    }
    toast.success(`已匯入 ${result.transactions.length} 筆交易`, {
      action: {
        label: '復原',
        onAction: () => {
          const u = undoImport(result);
          if (u.ok) toast.info('已復原這次匯入');
          else toast.error(u.error);
        },
      },
    });
    close();
  };

  const footer = preview && !preview.fatalError ? (
    <>
      <Button variant="ghost" onClick={reset}>
        重新選擇檔案
      </Button>
      <Button variant="primary" onClick={confirm} disabled={selected.size === 0} data-testid="import-confirm">
        匯入 {selected.size} 筆
      </Button>
    </>
  ) : (
    <Button onClick={close}>取消</Button>
  );

  return (
    <Modal open={open} onClose={close} title="匯入 CSV" description="先檢查內容，確認後才會寫入。匯入完成後可立即復原。" size="xl" footer={footer}>
      {!preview ? (
        <div className={styles.stack}>
          <label className={styles.drop} data-busy={reading || undefined}>
            <FileUp size={28} aria-hidden="true" />
            <span className={styles.dropTitle}>{reading ? '讀取中…' : '選擇 CSV 檔案'}</span>
            <span className={styles.dropHint}>UTF-8 編碼，最大 5 MB、10,000 列</span>
            <input
              ref={inputRef}
              type="file"
              accept=".csv,text/csv,text/plain"
              className="sr-only"
              onChange={(e) => void onFile(e.target.files?.[0])}
              data-testid="import-file"
              data-autofocus
            />
          </label>
          {readError && (
            <p className={styles.error} role="alert">
              <CircleAlert size={16} aria-hidden="true" /> {readError}
            </p>
          )}
          <div className={styles.help}>
            <h3>格式說明</h3>
            <ul>
              <li>
                必要欄位：<strong>日期、名稱、金額</strong>；可選欄位：類型、分類、帳戶、轉入帳戶、備註、標籤。也接受 date / title / amount 等英文欄名。
              </li>
              <li>日期可用 2026-12-05、2026/12/5 或民國年 115/12/05。為避免誤判，不接受 12/05/2026 這類日月順序不明的格式。</li>
              <li>未填類型時：負數視為支出、正數視為收入。轉帳需填「轉入帳戶」。</li>
              <li>找不到的分類或帳戶會在匯入時自動建立（匯入前會列出）。</li>
              <li>與現有交易完全相同的列預設不勾選；檔案內重複的列會標示但保留，請自行確認。</li>
            </ul>
            <Button size="sm" variant="ghost" icon={<Download size={14} aria-hidden="true" />} onClick={() => downloadText(CSV_TEMPLATE, 'margin-import-template.csv', 'text/csv')}>
              下載範本
            </Button>
          </div>
        </div>
      ) : preview.fatalError ? (
        <div className={styles.stack}>
          <p className={styles.error} role="alert">
            <CircleAlert size={16} aria-hidden="true" /> {preview.fatalError}
          </p>
          <Button onClick={reset}>重新選擇檔案</Button>
        </div>
      ) : (
        <div className={styles.stack}>
          <div className={styles.summary} aria-live="polite">
            <span>
              <strong>{fileName}</strong>：共 {stats!.total} 列
            </span>
            <Badge tone="income">可匯入 {stats!.valid}</Badge>
            {stats!.errors > 0 && <Badge tone="danger">錯誤 {stats!.errors}</Badge>}
            {stats!.dupExisting > 0 && <Badge tone="warning">與現有資料重複 {stats!.dupExisting}</Badge>}
            {stats!.dupInFile > 0 && <Badge tone="warning">檔案內重複 {stats!.dupInFile}</Badge>}
            {stats!.warnings > 0 && <Badge tone="info">提醒 {stats!.warnings}</Badge>}
          </div>

          {(preview.newCategories.length > 0 || preview.newAccounts.length > 0) && (
            <p className={styles.noticeBox}>
              <TriangleAlert size={16} aria-hidden="true" />
              <span>
                匯入時將建立
                {preview.newCategories.length > 0 && <> 分類：{preview.newCategories.map((c) => `${c.name}（${c.kind === 'income' ? '收入' : '支出'}）`).join('、')}</>}
                {preview.newCategories.length > 0 && preview.newAccounts.length > 0 && '；'}
                {preview.newAccounts.length > 0 && <> 帳戶：{preview.newAccounts.join('、')}</>}
                （僅在相關列被選取時建立）
              </span>
            </p>
          )}

          <div className={styles.previewToolbar}>
            <label className={styles.checkLabel}>
              <input
                type="checkbox"
                checked={allSelected}
                onChange={(e) => setSelected(e.target.checked ? new Set(selectableLines) : new Set())}
              />
              全選可匯入的列
            </label>
            <div className={styles.filterBtns} role="group" aria-label="顯示列">
              {(['all', 'issues', 'duplicates'] as const).map((f) => (
                <Button key={f} size="sm" variant={rowFilter === f ? 'secondary' : 'ghost'} aria-pressed={rowFilter === f} onClick={() => setRowFilter(f)}>
                  {f === 'all' ? '全部' : f === 'issues' ? '錯誤與提醒' : '重複'}
                </Button>
              ))}
            </div>
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <caption className="sr-only">匯入預覽</caption>
              <thead>
                <tr>
                  <th scope="col" className={styles.checkCol}>
                    <span className="sr-only">選取</span>
                  </th>
                  <th scope="col">列</th>
                  <th scope="col">日期</th>
                  <th scope="col">類型</th>
                  <th scope="col">名稱</th>
                  <th scope="col" className={styles.num}>
                    金額
                  </th>
                  <th scope="col">分類 / 帳戶</th>
                  <th scope="col">狀態</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.slice(0, 500).map((r) => (
                  <tr key={r.line} data-invalid={!r.draft || undefined}>
                    <td className={styles.checkCol}>
                      <input
                        type="checkbox"
                        disabled={!r.draft}
                        checked={selected.has(r.line)}
                        aria-label={`選取第 ${r.line} 列`}
                        onChange={(e) =>
                          setSelected((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(r.line);
                            else next.delete(r.line);
                            return next;
                          })
                        }
                      />
                    </td>
                    <td className={styles.lineNo}>{r.line}</td>
                    {r.draft ? (
                      <>
                        <td>{r.draft.date}</td>
                        <td>{TRANSACTION_TYPE_LABEL[r.draft.type]}</td>
                        <td className={styles.titleCell}>{r.draft.title}</td>
                        <td className={styles.num}>{formatMoney(r.draft.amount, currency)}</td>
                        <td className={styles.titleCell}>
                          {r.draft.type === 'transfer' ? `${r.draft.accountName} → ${r.draft.toAccountName}` : `${r.draft.categoryName} / ${r.draft.accountName}`}
                        </td>
                      </>
                    ) : (
                      <td colSpan={5} className={styles.titleCell}>
                        {r.cells.join(' · ').slice(0, 120)}
                      </td>
                    )}
                    <td className={styles.statusCell}>
                      {r.errors.map((e) => (
                        <span key={e} className={styles.rowError}>
                          {e}
                        </span>
                      ))}
                      {r.duplicateOfExisting && <span className={styles.rowWarn}>與現有交易相同</span>}
                      {r.duplicateInFile && <span className={styles.rowWarn}>與檔案中前面的列相同</span>}
                      {r.warnings.map((w) => (
                        <span key={w} className={styles.rowInfo}>
                          {w}
                        </span>
                      ))}
                      {r.draft && !r.duplicateOfExisting && !r.duplicateInFile && r.warnings.length === 0 && <span className={styles.rowOk}>可匯入</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {visibleRows.length > 500 && <p className={styles.more}>僅顯示前 500 列；其餘 {visibleRows.length - 500} 列仍會依勾選狀態匯入。</p>}
            {visibleRows.length === 0 && <p className={styles.more}>沒有符合條件的列。</p>}
          </div>
        </div>
      )}
    </Modal>
  );
}
