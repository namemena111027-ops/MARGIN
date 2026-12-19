import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { SelectInput } from '../components/ui/Field';
import { Card, Segmented } from '../components/ui/misc';
import { CURRENCIES, CURRENCY_CODES, currencyInfo, formatMoney } from '../domain/money';
import type { CurrencyCode, DateFormat, MotionPreference, ThemePreference } from '../domain/types';
import { AccountManager } from '../features/settings/AccountManager';
import { CategoryManager } from '../features/settings/CategoryManager';
import { DataManager } from '../features/settings/DataManager';
import { updateSettings } from '../store/actions';
import { useAppData } from '../store/store';
import { toast } from '../store/ui';
import styles from './pages.module.css';
import st from '../features/settings/settings.module.css';

const CURRENCY_NAME: Record<CurrencyCode, string> = {
  TWD: '新台幣 TWD',
  USD: '美元 USD',
  JPY: '日圓 JPY',
  EUR: '歐元 EUR',
  HKD: '港幣 HKD',
};

const DATE_FORMATS: { value: DateFormat; label: string }[] = [
  { value: 'YYYY/MM/DD', label: '2026/12/14' },
  { value: 'YYYY-MM-DD', label: '2026-12-14' },
  { value: 'MM/DD/YYYY', label: '12/14/2026' },
];

function save(patch: Parameters<typeof updateSettings>[0], message: string) {
  const r = updateSettings(patch);
  if (r.ok) toast.success(message);
  else toast.error(r.error);
}

export default function SettingsPage() {
  const settings = useAppData((d) => d.settings);
  const activity = useAppData((d) => d.activity);
  const schemaVersion = useAppData((d) => d.schemaVersion);
  const [pendingCurrency, setPendingCurrency] = useState<CurrencyCode | null>(null);
  const precisionChanges = pendingCurrency !== null && currencyInfo(pendingCurrency).precision !== currencyInfo(settings.currency).precision;

  return (
    <div className={styles.stack}>
      <nav className={st.jump} aria-label="前往設定區段">
        {([['general', '一般'], ['privacy', '隱私'], ['categories', '分類'], ['accounts', '帳戶'],
          ['data', '資料與備份'], ['activity', '操作紀錄']] as const).map(([id, label]) => (
          <button key={id} type="button" onClick={() => {
            const section = document.getElementById(id);
            if (!section) return;
            section.tabIndex = -1;
            section.focus({ preventScroll: true });
            section.scrollIntoView({ block: 'start' });
          }}>{label}</button>
        ))}
      </nav>
      <div className={styles.grid}>
        <Card className={styles.span6} title="一般" id="general">
          <div>
            <div className={st.settingRow}>
              <div>
                <label className={st.settingLabel} htmlFor="setting-currency">
                  貨幣
                </label>
                <div className={st.settingHint}>僅改變顯示的幣別，不會換算匯率。</div>
              </div>
              <SelectInput id="setting-currency" value={settings.currency} onChange={(e) => setPendingCurrency(e.target.value as CurrencyCode)} style={{ width: 'auto' }}>
                {CURRENCY_CODES.map((c) => (
                  <option key={c} value={c}>
                    {CURRENCY_NAME[c]}（{CURRENCIES[c].symbol}）
                  </option>
                ))}
              </SelectInput>
            </div>
            <div className={st.settingRow}>
              <div>
                <label className={st.settingLabel} htmlFor="setting-date">
                  日期格式
                </label>
              </div>
              <SelectInput
                id="setting-date"
                value={settings.dateFormat}
                onChange={(e) => save({ dateFormat: e.target.value as DateFormat }, '已更新日期格式')}
                style={{ width: 'auto' }}
              >
                {DATE_FORMATS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </SelectInput>
            </div>
            <div className={st.settingRow}>
              <div>
                <div className={st.settingLabel} id="theme-label">
                  外觀
                </div>
                <div className={st.settingHint}>「跟隨系統」會依作業系統的深色模式切換。</div>
              </div>
              <Segmented<ThemePreference>
                label="外觀"
                value={settings.theme}
                onChange={(v) => save({ theme: v }, v === 'dark' ? '已切換為深色模式' : v === 'light' ? '已切換為淺色模式' : '外觀將跟隨系統設定')}
                options={[
                  { value: 'light', label: '淺色' },
                  { value: 'dark', label: '深色' },
                  { value: 'system', label: '跟隨系統' },
                ]}
              />
            </div>
            <div className={st.settingRow}>
              <div>
                <div className={st.settingLabel}>動態效果</div>
                <div className={st.settingHint}>「減少」會關閉大部分動畫；系統開啟「減少動態效果」時也會自動套用。</div>
              </div>
              <Segmented<MotionPreference>
                label="動態效果"
                value={settings.motion}
                onChange={(v) => save({ motion: v }, v === 'reduce' ? '已減少動態效果' : '動態效果將跟隨系統設定')}
                options={[
                  { value: 'system', label: '跟隨系統' },
                  { value: 'reduce', label: '減少' },
                ]}
              />
            </div>
          </div>
        </Card>

        <Card className={styles.span6} title="隱私與安全" id="privacy">
          <div className={st.privacy}>
            <p style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <ShieldCheck size={18} aria-hidden="true" style={{ flex: 'none', color: 'var(--accent)' }} />
              <strong>此版本使用本機儲存，資料不會自動同步至其他裝置。</strong>
            </p>
            <ul>
              <li>所有資料只存在這個瀏覽器的 localStorage，MARGIN 沒有伺服器，也不會上傳或分享你的交易。</li>
              <li>不連接銀行、不需要帳號密碼，也不使用第三方分析或追蹤工具。</li>
              <li>資料未加密：能使用這台裝置與瀏覽器設定檔的人都可能讀取。請勿在公用電腦使用。</li>
              <li>清除瀏覽器資料、使用無痕模式或更換裝置會讓資料消失，請定期下載備份。</li>
              <li>匯出的 CSV 與備份檔是一般文字檔，分享前請確認內容。</li>
            </ul>
          </div>
        </Card>
      </div>

      <div className={styles.grid}>
        <div className={`${styles.span6} ${styles.column}`}>
          <CategoryManager />
        </div>
        <div className={`${styles.span6} ${styles.column}`}>
          <AccountManager />
          <DataManager />
        </div>
      </div>

      <div className={styles.grid}>
        <Card className={styles.span7} title="操作紀錄" subtitle="最近 50 筆資料異動（只存在本機）" id="activity" flush>
          {activity.length === 0 ? (
            <p className={styles.muted} style={{ padding: '0 20px 20px' }}>
              尚無操作紀錄。
            </p>
          ) : (
            <ul className={st.activity} data-testid="activity-log">
              {[...activity]
                .reverse()
                .slice(0, 50)
                .map((a) => (
                  <li key={a.id}>
                    <time className={st.activityTime} dateTime={a.at}>
                      {new Date(a.at).toLocaleString('zh-TW', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })}
                    </time>
                    <span>{a.summary}</span>
                  </li>
                ))}
            </ul>
          )}
        </Card>
        <Card className={styles.span5} title="鍵盤快捷鍵與版本" id="about">
          <div className={st.privacy}>
            <ul style={{ listStyle: 'none', padding: 0 }}>
              <li>
                <span className={st.kbd}>N</span> 新增交易
              </li>
              <li>
                <span className={st.kbd}>/</span> 搜尋交易
              </li>
              <li>
                <span className={st.kbd}>Esc</span> 關閉對話框
              </li>
            </ul>
            <p>
              MARGIN v{__APP_VERSION__}・資料格式 v{schemaVersion}
            </p>
          </div>
        </Card>
      </div>

      <ConfirmDialog
        open={pendingCurrency !== null}
        title={`將貨幣改為 ${pendingCurrency ? CURRENCY_NAME[pendingCurrency] : ''}？`}
        message={
          <>
            只會改變顯示的幣別，<strong>不會依匯率換算</strong>：例如 {formatMoney(125000, settings.currency)} 會顯示為{' '}
            {pendingCurrency
              ? formatMoney(
                  Math.round(125000 * 10 ** (currencyInfo(pendingCurrency).precision - currencyInfo(settings.currency).precision)),
                  pendingCurrency,
                )
              : ''}
            。
            {precisionChanges && ' 兩種貨幣的小數位數不同，金額會依新的小數位數調整（多出的小數會四捨五入）。'}
          </>
        }
        confirmLabel="變更貨幣"
        tone="primary"
        onConfirm={() => {
          if (!pendingCurrency) return false;
          save({ currency: pendingCurrency }, `貨幣已改為 ${CURRENCY_NAME[pendingCurrency]}`);
          return true;
        }}
        onClose={() => setPendingCurrency(null)}
      />
    </div>
  );
}
