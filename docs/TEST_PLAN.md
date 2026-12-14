# MARGIN 測試計畫與驗收矩陣

最後一次完整執行：2026-12-14，本機（雲端開發容器，Linux，Node v22.23.5，headless Chromium／Playwright 1.63.0）。

## 測試層級

| 層級 | 工具 | 位置 | 內容 |
| --- | --- | --- | --- |
| 型別 | TypeScript 5.9（strict） | `npm run typecheck` | 全部原始碼與測試 |
| Lint | ESLint 9 + typescript-eslint + react-hooks 7 | `npm run lint` | 全部原始碼 |
| 單元 | Vitest 5 | `src/domain/*.test.ts`、`src/services/services.test.ts` | 金額、日期、統計、預算、月底估算、洞察、查詢、驗證、儲存、遷移、備份、CSV、範例資料 |
| 元件 | Vitest + Testing Library（jsdom） | `src/components/ui/Modal.test.tsx`、`src/features/transactions/TransactionFormModal.test.tsx` | 對話框焦點／Escape／堆疊／inert、確認對話框、交易表單驗證與儲存 |
| E2E | Playwright（desktop 1440×900、mobile Pixel 7 390×844） | `e2e/*.spec.ts` | 流程 A–E、預算、目標、鍵盤、減少動態、手機 |
| 無障礙 | @axe-core/playwright（WCAG 2.0/2.1 A、AA 標籤） | `e2e/a11y.spec.ts` | 六頁 × 淺色／深色、新手引導、新增交易對話框；只允許 0 個 serious／critical |
| 響應式 | Playwright 腳本 | `scripts/capture-screenshots.mjs` | 7 種尺寸 × 6 頁：水平溢出、Console 錯誤、截圖 |
| 效能 | Playwright 腳本 | `scripts/perf.mjs` | 100／500／1,000／5,000 筆交易 |

E2E 使用固定日期 2026-12-14 10:00（Asia/Taipei，`page.clock.setFixedTime`），範例資料以固定種子產生，因此數字可重現。沒有任何測試被 `skip`／`fixme`。

## 最近一次結果

| 項目 | 指令 | 結果 |
| --- | --- | --- |
| TypeScript | `npx tsc -b` | 通過，0 錯誤 |
| Lint | `npx eslint .` | 通過，0 錯誤、0 警告 |
| 單元＋元件 | `npx vitest run` | 11 個檔案、146 個測試全部通過 |
| Production build | `npm run build` | 成功；主程式 332.60 kB（gzip 107.93 kB），圖表共用 chunk 469.64 kB（gzip 133.88 kB，延遲載入） |
| E2E＋axe | `npx playwright test` | 22 個測試全部通過（desktop 21、mobile 1）；加入「隱私」測試前的 21 個另以 `--repeat-each 3` 連續執行 63 次全部通過 |
| 響應式 | `node scripts/capture-screenshots.mjs` | 42 個「頁面 × 尺寸」組合：水平溢出 0、Console 錯誤 0（`docs/screenshots/results.json`） |
| 效能 | `node scripts/perf.mjs` | 見下表（`docs/perf-results.json`） |
| GitHub Actions CI | `.github/workflows/ci.yml` | commit `7281189`：npm ci、型別檢查、lint、單元測試、build、E2E＋axe 全部 success（GitHub ubuntu runner，與本機不同的環境） |
| 部署後驗證 | — | **NOT TESTED**：尚未部署（見 PROJECT_STATE「部署狀態」） |

### E2E 清單

| 測試 | 驗證內容 |
| --- | --- |
| A | 新手引導：空帳戶名稱被拒、設定帳戶與預算、新增第一筆交易；無收入時儲蓄率不是 NaN；重新整理後資料仍在 |
| A2 | 略過所有選填步驟 → 空狀態；分析頁顯示「目前資料不足…」 |
| B | 範例資料下交易頁合計＝總覽；新增 $500 餐飲支出後總覽、甜甜圈分類、預算、分析同步更新；重新整理後仍在；清除範例資料後自己的紀錄保留 |
| B2 | 轉帳不改變收入／支出；退款沖減分類支出、不增加收入 |
| B3 | 切到上個月：數字與交易頁一致、月份標籤正確 |
| C | 表單驗證、即時搜尋（名稱與分類）、類型＋分類組合篩選、金額區間、排序、編輯、刪除確認、復原 |
| C2 | 點總覽分類 → 交易頁只剩該分類 |
| D | CSV 匯入：錯誤列、與現有資料重複、檔案內重複、新分類提示；未確認前不寫入；確認後 +3；公式文字原樣顯示；復原 |
| D2 | CSV 匯出：UTF-8 BOM、表頭、檔名 `margin-transactions-YYYYMMDD.csv` |
| D3 | 匯入 `<img onerror>`：只顯示為文字、沒有 `<img>` 元素、沒有執行、沒有 alert |
| E | 下載備份 → 兩步確認＋勾選後重設 → 還原，交易數相同 |
| E2 | 損壞或格式錯誤的備份被拒絕，資料不變 |
| 預算 | 分類預算驗證、94% →「接近上限」、超過 →「超出」、刪除確認 |
| 複製預算 | 空月份複製上月 6 筆預算 |
| 目標 | 建立、存入、提領超額被拒（「最多可提領 $10,000」）、完成；收入／支出不變 |
| axe ×3 | 六頁淺色、六頁深色、新手引導與新增交易對話框：0 個 serious／critical |
| 鍵盤 | `N` 開啟表單並聚焦名稱、Tab 25 次焦點仍在對話框內、Esc 關閉、從按鈕開啟時 Esc 後焦點回到按鈕、`/` 聚焦搜尋 |
| 減少動態 | 模擬 `prefers-reduced-motion: reduce` 時 `--dur-medium` = 0ms |
| @mobile | 底部導覽、新增交易、「更多」選單、無水平捲動 |
| 隱私 | 六頁瀏覽＋新增交易＋匯出期間：0 個跨來源請求、0 則 Console 訊息；設定頁顯示隱私說明 |

### 效能（單次執行、headless Chromium、此容器的 CPU；只用於比較不同筆數，不代表使用者裝置）

| 交易數 | localStorage（千字元） | 開啟總覽 | 交易頁（全部期間） | 搜尋 | 支出分析 | 新增一筆（含對話框動畫） | 最長單一任務 | Console 錯誤 |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 35 | 454 ms | 108 ms | 69 ms | 811 ms | 737 ms | 98 ms | 0 |
| 500 | 149 | 454 ms | 108 ms | 71 ms | 374 ms | 794 ms | 107 ms | 0 |
| 1,000 | 293 | 495 ms | 126 ms | 101 ms | 431 ms | 798 ms | 120 ms | 0 |
| 5,000 | 1,449 | 493 ms | 113 ms | 117 ms | 407 ms | 1,000 ms | 135 ms | 0 |

解讀（推論，單次量測）：在此環境中時間主要是固定成本（頁面載入、延遲載入圖表程式、對話框動畫）。100 筆那一列的「支出分析」較慢，推測是第一次載入圖表程式（快取尚未建立）。5,000 筆時「新增一筆」約 1,000 ms，比其他列多約 200 ms、搜尋與最長任務也略高，可能與每次寫入都要序列化約 1.45M 字元有關，但沒有單獨量測，不能確定原因；單次結果也可能有雜訊。5,000 筆約占 1.45M 字元，瀏覽器 localStorage 上限通常約 5M 字元（依瀏覽器而定），見 RISK_REGISTER R-06。

## 最終驗收矩陣

狀態只使用 PASS／FAIL／NOT TESTED／BLOCKED。PASS 代表「在上述本機環境以列出的方法驗證通過」，**不代表**在正式網站或所有裝置上驗證過。

| 類別 | 驗收項目 | 驗證方式 | 狀態 | 證據／範圍 |
| --- | --- | --- | --- | --- |
| UI | 色彩與字體一致 | 視覺檢查 | PASS | 全部使用 tokens；人工檢視 1440 總覽（淺／深）、1024 與 768 交易、390 總覽、375 交易截圖 |
| UI | 元件狀態完整 | 元件檢查 | NOT TESTED | 沒有逐一檢查每個元件的 hover／focus／disabled／loading／error；只有部分狀態被測試間接涵蓋（表單錯誤、停用的重設按鈕） |
| UX | 核心流程合理 | 端對端操作 | PASS | E2E A–E、預算、目標 |
| Motion | 動畫正常 | 實際操作 | NOT TESTED | 沒有以人眼即時觀察動畫；截圖都在動畫結束後拍攝 |
| Motion | Reduced Motion | 系統設定測試 | PASS | Playwright 模擬 `reducedMotion: 'reduce'`（非實體作業系統設定） |
| Data | 收入統計 | 單元測試 | PASS | stats.test、E2E B |
| Data | 支出統計 | 單元測試 | PASS | stats.test、E2E B |
| Data | 退款處理 | 邊界測試 | PASS | stats.test、validation.test（超額退款、分類不符）、E2E B2 |
| Data | 轉帳處理 | 邊界測試 | PASS | stats.test、validation.test（相同帳戶）、E2E B2 |
| Data | 月份切換 | 端對端測試 | PASS | E2E B3；dates.test（月底、閏年） |
| Storage | 重新載入恢復 | 瀏覽器測試 | PASS | E2E A、B；services.test（容量錯誤、損壞資料保留） |
| Import | CSV 匯入 | 整合測試 | PASS | E2E D、D3；services.test |
| Export | CSV 匯出 | 檔案檢查 | PASS | E2E D2 讀取下載檔（只測「篩選結果」範圍；其他範圍由 query／csv 單元測試涵蓋邏輯） |
| Responsive | 手機版 | 視窗測試 | PASS | 390×844、375×667 無溢出；@mobile E2E（模擬器，非實機） |
| Responsive | 桌面版 | 視窗測試 | PASS | 1440／1366／1280／1024 無溢出（另含 768×1024 平板） |
| A11y | 鍵盤操作（自動） | 自動檢查 | PASS | E2E 鍵盤、Modal.test |
| A11y | 鍵盤操作（人工） | 人工檢查 | NOT TESTED | 未以實際鍵盤逐頁操作，也未使用螢幕閱讀器 |
| A11y | 對比與語意（自動） | axe | PASS | 六頁 × 淺／深色 0 個 serious／critical |
| A11y | 對比與語意（人工） | 人工檢查 | NOT TESTED | axe 無法涵蓋所有 WCAG 條款 |
| Performance | 大量交易 | 效能測試 | PASS | 5,000 筆無 Console 錯誤、各操作約 1 秒內；「新增一筆」約 1.0 秒，比 100–1,000 筆（0.74–0.80 秒）慢約 0.2 秒（單次、headless） |
| Security | 不可信匯入資料 | 安全測試 | PASS | E2E D3、E2；services.test（公式注入、腳本文字、結構驗證） |
| CI | GitHub Actions CI | 實際執行 | PASS | commit `7281189` 的 CI（run 49291397602）所有步驟 success，含 E2E＋axe |
| Deploy | GitHub Pages | 正式網址測試 | BLOCKED | 尚未部署：repo 為私人且未啟用 Pages，需 repo 擁有者在 GitHub 設定（見 PROJECT_STATE） |

## 未涵蓋（已知的測試缺口）

- 分類管理、帳戶管理、幣別與日期格式切換、操作紀錄顯示、目標編輯／刪除：沒有自動化測試。
- 跨分頁同步、localStorage 不可用時的「僅記憶體」模式：沒有 E2E。
- CSV 匯出的「本月／全部／區間／分類」範圍：沒有 E2E 下載檢查。
- Firefox、Safari（WebKit）、實體手機：未測試，只在 Chromium 執行。
- 螢幕閱讀器（VoiceOver、NVDA）：未測試。

## 如何重現

```bash
npm ci
npx tsc -b && npx eslint . && npx vitest run
npx playwright test --trace off          # 會自動 build 並啟動預覽伺服器
npm run build && npx vite preview --port 4173 &
node scripts/capture-screenshots.mjs     # → docs/screenshots/
node scripts/perf.mjs                    # → docs/perf-results.json
```
