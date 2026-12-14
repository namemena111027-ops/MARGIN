import { CircleAlert, Database, FlaskConical } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { clearDemoData, hasDemoData } from '../store/actions';
import { store, usePersistence, useAppData } from '../store/store';
import { toast } from '../store/ui';
import { downloadText } from '../utils/download';
import { listPreservedCorruptData, removeKey } from '../services/storage';
import styles from './Banners.module.css';

export function Banners() {
  const demo = useAppData(hasDemoData);
  const { mode, boot, lastSaveError } = usePersistence();
  const [confirmClear, setConfirmClear] = useState(false);
  const [corruptDismissed, setCorruptDismissed] = useState(false);

  return (
    <div className={styles.stack}>
      {mode === 'memory' && (
        <div className={[styles.banner, styles.warn].join(' ')} role="status">
          <Database size={18} aria-hidden="true" />
          <p className={styles.text}>
            <strong>這個瀏覽器無法使用本機儲存</strong>（可能是無痕模式或已停用網站資料）。資料只會保留到關閉此分頁為止，請記得匯出備份。
          </p>
        </div>
      )}
      {lastSaveError && (
        <div className={[styles.banner, styles.error].join(' ')} role="alert">
          <CircleAlert size={18} aria-hidden="true" />
          <p className={styles.text}>
            <strong>最近一次變更沒有被儲存。</strong>
            {lastSaveError}
          </p>
        </div>
      )}
      {boot.kind === 'corrupt' && !corruptDismissed && (
        <div className={[styles.banner, styles.error].join(' ')} role="alert">
          <CircleAlert size={18} aria-hidden="true" />
          <p className={styles.text}>
            <strong>無法讀取先前儲存的資料</strong>（{boot.error}）。原始資料已另外保留，未被刪除；目前顯示的是空白資料。
          </p>
          <div className={styles.actions}>
            {boot.preservedKey && (
              <Button
                size="sm"
                onClick={() => {
                  const item = listPreservedCorruptData().find((x) => x.key === boot.preservedKey);
                  if (item) downloadText(item.raw, `margin-unreadable-data-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
                }}
              >
                下載原始資料
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                if (boot.preservedKey) removeKey(boot.preservedKey);
                setCorruptDismissed(true);
              }}
            >
              我知道了
            </Button>
          </div>
        </div>
      )}
      {demo && (
        <div className={[styles.banner, styles.demo].join(' ')} data-testid="demo-banner">
          <FlaskConical size={18} aria-hidden="true" />
          <p className={styles.text}>
            <strong>目前顯示 Demo Data（虛構的範例資料）</strong>，不是你的真實財務紀錄。你可以直接操作，或清除後開始記錄自己的資料。
          </p>
          <div className={styles.actions}>
            <Button size="sm" variant="secondary" onClick={() => setConfirmClear(true)}>
              清除範例資料
            </Button>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={confirmClear}
        title="清除所有範例資料？"
        message={
          <>
            <p>將刪除所有標示為範例的交易、預算、儲蓄目標與範例帳戶。你自己新增的資料會保留。</p>
            <p style={{ marginTop: 8 }}>清除前會自動保留一份快照，可在「設定 › 資料管理」復原。</p>
          </>
        }
        confirmLabel="清除範例資料"
        onClose={() => setConfirmClear(false)}
        onConfirm={() => {
          const r = clearDemoData();
          if (r.ok) toast.success(`已清除範例資料${store.getData().transactions.length ? '，保留了你自己的紀錄' : ''}。`);
          else toast.error(r.error);
        }}
      />
    </div>
  );
}
