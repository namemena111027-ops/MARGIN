import { DatabaseBackup, Download, FlaskConical, History, RotateCcw, TriangleAlert, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Modal } from '../../components/ui/Modal';
import { Card } from '../../components/ui/misc';
import { formatDate, toLocalISODate } from '../../domain/dates';
import { createBackup, parseBackup, type BackupSummary } from '../../services/backup';
import { readSnapshot, storageUsage } from '../../services/storage';
import type { AppData } from '../../domain/types';
import { clearDemoData, hasDemoData, loadDemoData, resetApp, restoreFromBackup, undoFromSnapshot } from '../../store/actions';
import { store, useAppData, usePersistence } from '../../store/store';
import { toast, useUI } from '../../store/ui';
import { downloadText, readFileAsText } from '../../utils/download';
import styles from './settings.module.css';

const SNAPSHOT_REASON: Record<string, string> = {
  restore: '還原備份前',
  reset: '重設資料前',
  'clear-demo': '清除範例資料前',
  migration: '資料格式升級前',
};

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

export function DataManager() {
  const data = useAppData((d) => d);
  const today = useUI((s) => s.today);
  const { mode } = usePersistence();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ data: AppData; summary: BackupSummary; warnings: string[]; fileName: string } | null>(null);
  const [shownPending, setShownPending] = useState(pending);
  if (pending && pending !== shownPending) setShownPending(pending);
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmClearDemo, setConfirmClearDemo] = useState(false);
  const [resetStep, setResetStep] = useState<0 | 1 | 2>(0);
  const [ack, setAck] = useState(false);
  const [snapshotTick, setSnapshotTick] = useState(0);
  const snapshot = (void snapshotTick, readSnapshot());
  const demo = hasDemoData(data);

  const exportBackup = () => {
    const text = createBackup(store.getData(), __APP_VERSION__);
    downloadText(text, `margin-backup-${toLocalISODate().replaceAll('-', '')}.json`, 'application/json');
    toast.success('已下載備份檔。請妥善保存，檔案包含你的所有財務紀錄。');
  };

  const onFile = async (file: File | undefined) => {
    setImportError(null);
    if (!file) return;
    try {
      const text = await readFileAsText(file);
      const r = parseBackup(text);
      if (!r.ok) {
        setImportError(r.error);
        return;
      }
      setPending({ data: r.data, summary: r.summary, warnings: r.warnings, fileName: file.name });
    } catch {
      setImportError('無法讀取這個檔案。');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const s = shownPending?.summary;

  return (
    <Card title="資料與備份" subtitle="資料只存在這個瀏覽器。建議定期下載備份。" id="data">
      <div>
        <div className={styles.settingRow}>
          <div>
            <div className={styles.settingLabel}>下載備份</div>
            <div className={styles.settingHint}>JSON 檔，包含交易、分類、帳戶、預算、目標與設定，可在其他裝置還原。</div>
          </div>
          <Button icon={<Download size={16} aria-hidden="true" />} onClick={exportBackup} data-testid="backup-export">
            下載備份
          </Button>
        </div>

        <div className={styles.settingRow}>
          <div>
            <div className={styles.settingLabel}>從備份還原</div>
            <div className={styles.settingHint}>會先驗證檔案並顯示摘要，確認後才取代目前資料；還原前的資料會保留一份快照，可復原一次。</div>
            {importError && (
              <p className={styles.settingHint} style={{ color: 'var(--danger)' }} role="alert">
                {importError}
              </p>
            )}
          </div>
          <label className="sr-only" htmlFor="backup-file">
            選擇備份檔
          </label>
          <input id="backup-file" ref={fileRef} type="file" accept=".json,application/json" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} data-testid="backup-file" tabIndex={-1} />
          <Button icon={<Upload size={16} aria-hidden="true" />} onClick={() => fileRef.current?.click()}>
            選擇備份檔
          </Button>
        </div>

        {snapshot && (
          <div className={styles.settingRow}>
            <div>
              <div className={styles.settingLabel}>復原上一次的資料</div>
              <div className={styles.settingHint}>
                保留了{SNAPSHOT_REASON[snapshot.reason] ?? '上次操作前'}的資料（{new Date(snapshot.at).toLocaleString('zh-TW')}）。
              </div>
            </div>
            <Button
              icon={<RotateCcw size={16} aria-hidden="true" />}
              onClick={() => {
                const r = undoFromSnapshot();
                setSnapshotTick((n) => n + 1);
                if (r.ok) toast.success('已復原到先前的資料');
                else toast.error(r.error);
              }}
            >
              復原
            </Button>
          </div>
        )}

        <div className={styles.settingRow}>
          <div>
            <div className={styles.settingLabel}>範例資料</div>
            <div className={styles.settingHint}>{demo ? '目前含有範例資料（標示「範例」）。清除時只會移除範例，保留你自己的紀錄。' : '載入三個月的範例交易、預算與目標，方便了解功能。'}</div>
          </div>
          {demo ? (
            <Button icon={<FlaskConical size={16} aria-hidden="true" />} onClick={() => setConfirmClearDemo(true)} data-testid="settings-clear-demo">
              清除範例資料
            </Button>
          ) : (
            <Button
              icon={<FlaskConical size={16} aria-hidden="true" />}
              onClick={() => {
                const r = loadDemoData(today);
                if (r.ok) toast.success('已載入範例資料');
                else toast.error(r.error);
              }}
            >
              載入範例資料
            </Button>
          )}
        </div>

        <div className={styles.settingRow}>
          <div>
            <div className={styles.settingLabel}>儲存空間</div>
            <div className={styles.settingHint}>
              {mode === 'memory' ? '瀏覽器無法使用本機儲存，資料只存在這個分頁，關閉後會遺失。' : `已使用約 ${formatBytes(storageUsage())}（瀏覽器通常限制約 5 MB）`}
              ・{data.transactions.length} 筆交易
            </div>
          </div>
          <DatabaseBackup size={18} aria-hidden="true" style={{ color: 'var(--text-tertiary)' }} />
        </div>

        <div className={styles.settingRow}>
          <div>
            <div className={styles.settingLabel} style={{ color: 'var(--danger)' }}>
              重設所有資料
            </div>
            <div className={styles.settingHint}>刪除所有交易、分類、帳戶、預算與目標，回到初始狀態。建議先下載備份。</div>
          </div>
          <Button variant="dangerGhost" icon={<History size={16} aria-hidden="true" />} onClick={() => setResetStep(1)} data-testid="reset-open">
            重設資料
          </Button>
        </div>
      </div>

      <Modal
        open={pending !== null}
        onClose={() => setPending(null)}
        title="確認還原備份？"
        description={shownPending?.fileName}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPending(null)} data-autofocus>
              取消
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (!pending) return;
                const r = restoreFromBackup(pending.data);
                if (!r.ok) {
                  toast.error(r.error);
                  return;
                }
                setSnapshotTick((n) => n + 1);
                toast.success(`已還原備份（${pending.summary.transactions} 筆交易）。如需還原前的資料，可在此頁按「復原」。`);
                setPending(null);
              }}
              data-testid="backup-restore-confirm"
            >
              取代目前資料
            </Button>
          </>
        }
      >
        {s && (
          <div className={styles.formStack}>
            <p className={styles.warnBox}>
              <TriangleAlert size={16} aria-hidden="true" />
              <span>目前的 {data.transactions.length} 筆交易與所有設定會被備份內容取代。</span>
            </p>
            <dl className={styles.summaryList}>
              <dt>備份時間</dt>
              <dd>{s.exportedAt ? new Date(s.exportedAt).toLocaleString('zh-TW') : '未知'}</dd>
              <dt>交易</dt>
              <dd>
                {s.transactions} 筆{s.dateRange && `（${formatDate(s.dateRange.start)} – ${formatDate(s.dateRange.end)}）`}
              </dd>
              <dt>分類 / 帳戶</dt>
              <dd>
                {s.categories} / {s.accounts}
              </dd>
              <dt>預算 / 目標</dt>
              <dd>
                {s.budgets} / {s.goals}
              </dd>
              <dt>資料版本</dt>
              <dd>v{s.schemaVersion}</dd>
            </dl>
            {shownPending && shownPending.warnings.length > 0 && (
              <div className={styles.settingHint}>
                已自動修正：
                <ul style={{ margin: '4px 0 0', paddingLeft: '1.2em' }}>
                  {shownPending.warnings.slice(0, 5).map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                  {shownPending.warnings.length > 5 && <li>另有 {shownPending.warnings.length - 5} 項</li>}
                </ul>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmClearDemo}
        title="清除範例資料？"
        message="會移除所有標示為「範例」的交易、預算與目標。你自己新增的紀錄會保留；清除前的資料會保留快照，可在此頁復原一次。"
        confirmLabel="清除範例資料"
        onConfirm={() => {
          const r = clearDemoData();
          setSnapshotTick((n) => n + 1);
          if (!r.ok) {
            toast.error(r.error);
            return false;
          }
          toast.success('已清除範例資料');
          return true;
        }}
        onClose={() => setConfirmClearDemo(false)}
      />

      <Modal
        open={resetStep > 0}
        onClose={() => {
          setResetStep(0);
          setAck(false);
        }}
        title={resetStep === 2 ? '最後確認：重設所有資料' : '重設所有資料？'}
        size="sm"
        footer={
          resetStep === 1 ? (
            <>
              <Button variant="secondary" onClick={() => setResetStep(0)} data-autofocus>
                取消
              </Button>
              <Button variant="secondary" icon={<Download size={16} aria-hidden="true" />} onClick={exportBackup}>
                先下載備份
              </Button>
              <Button variant="danger" onClick={() => setResetStep(2)}>
                繼續
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setResetStep(0);
                  setAck(false);
                }}
                data-autofocus
              >
                取消
              </Button>
              <Button
                variant="danger"
                disabled={!ack}
                onClick={() => {
                  const r = resetApp();
                  if (!r.ok) {
                    toast.error(r.error);
                    return;
                  }
                  setResetStep(0);
                  setAck(false);
                  toast.success('已重設所有資料');
                }}
                data-testid="reset-confirm"
              >
                永久重設
              </Button>
            </>
          )
        }
      >
        {resetStep === 1 ? (
          <p>
            這會刪除這個瀏覽器中的 <strong>{data.transactions.length} 筆交易</strong>、{data.budgets.length} 項預算、{data.goals.length} 個目標，以及自訂的分類與帳戶。
          </p>
        ) : (
          <div className={styles.formStack}>
            <p className={styles.warnBox}>
              <TriangleAlert size={16} aria-hidden="true" />
              <span>重設後會回到初始設定畫面。系統會保留一份重設前的快照，但清除瀏覽器資料後就無法找回。</span>
            </p>
            <label className={styles.check}>
              <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} data-testid="reset-ack" />
              我了解所有資料將被刪除
            </label>
          </div>
        )}
      </Modal>
    </Card>
  );
}
