# 0.2 · 發布前驗收矩陣

2026-12-18 至 19，既有網站基準 c12aa2c。Node 24、Vite 正式建置、本機 /MARGIN/ 子目錄、獨立瀏覽器環境。範例資料固定台北時間。基線單元／元件 146，端對端 22。本次 11 個檔案共 151 項 Vitest 測試通過，Playwright 28 項通過。跨引擎另執行六組，不重複計入。以下狀態只涵蓋列出的斷言。

| 類別 | 驗收項目 | 方法與結果範圍 | 狀態 |
|---|---|---|---|
| Build | 型別、ESLint、正式建置 | npm run check，合併樣式後入口 index-CcbiYJKZ.js | PASS |
| UI | 色彩、層級、主題 | 截圖抽查、深淺色 axe | PASS |
| UI | 表單、彈窗、鍵盤、失敗狀態 | 元件測試、C、J、K | PASS |
| UI | 所有控制的每種排列與平台原生選單 | 未完整枚舉 | NOT TESTED |
| UX | 首次使用、略過、範例清除重載、增刪改、復原 | A、A2、C、F、G | PASS |
| Motion | 快速重開及月份切換不殘留遮罩 | J、Modal | PASS |
| Motion | reduced motion | 系統偏好與實際記帳 | PASS |
| Data | 收入、支出、零收入、分類、轉帳及卡費 | stats，B、B2、B3 | PASS |
| Data | 部分退款、原單異動、負分類 | validation、services、I | PASS |
| Data | 預算及目標 | budget、複製上月、超額、提領、完成 | PASS |
| Data | 月界、跨年、閏日 | dates 和 stats 在 America/Los_Angeles 與 Pacific/Kiritimati 各 39 項，瀏覽器 Asia/Taipei | PASS |
| Storage | 重新載入、拒寫、備份還原、壞檔 | B、E、E2、G、H、K | PASS |
| Storage | 早於 schema 1 的真實歷史帳本 | 沒有可驗證的舊版樣本 | NOT TESTED |
| Import | CSV 預覽、壞列、疑似重複、復原 | D、services | PASS |
| Export | CSV 實際下載與內容 | D2 | PASS |
| Responsive | 桌面、平板、手機 | 七尺寸 × 六頁，水平溢出與 Console 錯誤均為零，另查對話框 | PASS |
| A11y | 鍵盤與焦點 | N、Esc、搜尋、焦點返回、Modal 測試 | PASS |
| A11y | 對比與語意 | axe 六頁兩主題及引導、彈窗，嚴重及重大違規檢查 | PASS |
| A11y | 真實讀屏器與完整 WCAG 合規 | 未做人工認證 | NOT TESTED |
| Performance | 100、500、1000、5000 筆 | 單輪搜尋、篩選排序、分析、新增及記憶體取樣，無 Console 錯誤 | PASS |
| Performance | 長時漏損、低階手機幀率 | 單次堆記憶體取樣不足以證明 | NOT TESTED |
| Privacy | 同源請求、日誌及不信任的檔案 | privacy、D2、D3、E2 | PASS |
| Browser | Chromium 153、Firefox 155、WebKit 26.6 | verify-pages，1440 × 900 及 390 × 844 | PASS |
| Browser | 實體 iOS Safari、Android 裝置 | 未使用實機 | NOT TESTED |
| Deploy | 正式 Pages | 新版發布後獨立檢查，最終驗收包的 verify.json 和交付報告取代本列 | NOT TESTED |

## 可核對數據

- 淨結餘 30,000 − 12,000 = 18,000，另轉帳 5,000 不影響。餐飲 1,000 − 200 退款 = 800。零收入支出 500 時淨額 −500，儲蓄率留空。預算 5,000、支出 0 時剩 5,000，支出 6,000 時使用率 120%、超出 1,000。參見 src/domain 的 stats.test.ts、budget.test.ts。
- [版面結果](responsive-results.json)含 1440×900、1366×768、1280×800、1024×768、768×1024、390×844、375×667。截圖包另含引導、彈窗與深色。採視覺抽查與 DOM 幾何檢查，沒有逐像素自動基準比較或使用者訪談。
- [效能結果](perf-results.json)為容器中單輪，計時含瀏覽器操作等待。5000 筆搜尋 119 ms、篩選排序 327 ms、新增 906 ms、JS 堆約 26 MiB。圖表共用區塊約 485 kB，gzip 約 137 kB。建置提示 theme-init.js 為非 module，保留同步讀取主題以避免閃白。

## 重現

```sh
npm ci
npx playwright install chromium firefox webkit
npm run check
npm run e2e
# 另開一個終端執行 npm run preview -- --port 4173
node scripts/capture-screenshots.mjs http://localhost:4173/ test-results/shots
node scripts/perf.mjs http://localhost:4173/ test-results/perf.json
node scripts/verify-pages.mjs https://namemena111027-ops.github.io/MARGIN/ test-results/pages
```

正式站驗收須用同一提交建置。測試透過隔離的瀏覽器儲存區建立範例，驗入口、圖表與月份，加 500 元、查預算、檢查重載，改為 730 元並更換分類，刪除後核對統計，走訪六頁與深色主題。失敗時保留失敗紀錄並核對 Actions 與主程式檔名。

## 上線後第一次檢查與改進

- [3b7f082](https://github.com/namemena111027-ops/MARGIN/commit/3b7f082dbc9bad5c2acfa8e54452ced1a4b554c8) 的 [CI](https://github.com/namemena111027-ops/MARGIN/actions/runs/50429995234) 與 [部署](https://github.com/namemena111027-ops/MARGIN/actions/runs/50429995305) 成功。32 個 dist 檔案與正式站逐一比對相同。正式站 28 個 Playwright 案例通過。獨立跨引擎檢查中 Chromium 和 Firefox 通過。WebKit 兩個尺寸的操作都完成，但因為預載警告，嚴格檢查為 FAIL。
- 原版入口 index-CVR10V3r.js 建立 278 筆含自建交易的測試帳本。同來源載入 0.2 後完整 AppData 與統計相符。再新增 12 筆、切換主題 8 次及重載，筆數與金額吻合。回收後 4 個 JS heap 取樣約 9.14、9.87、10.25、10.49 MiB，事件監聽數相同。短測不足以證明長期穩定。
- 重現方法為等待引導完成後，將動態樣式請求延後 5.2 秒，在 WebKit 點載入範例，量到淨結餘首次可讀約 6.30 秒且有警告。合併樣式後相同步驟約 0.97 秒且沒有警告。此為控制變因測試，未計入初始 HTML 及共用 CSS，不能當作一般網路加速倍數。

## 2026-12-19 快速記帳增量 · 本機正式建置 index-qGtREjU1.js

| 範圍 | 測試與觀察 | 狀態 |
|---|---|---|
| 型別、Lint、單元與元件、打包 | typecheck、lint、vitest、vite build，12 檔 160 項 | PASS |
| 全流程 | Playwright 共 34 項。A / A2 從啟用到記帳，後設帳戶及預算，重載保留。A3 手機改分類及草稿轉入完整表單。A4 無效輸入與容量已滿。A5 連按及降低動態。A6 確認動畫實際為 320ms。A7 連續記帳命中按鈕 | PASS |
| 無障礙 | 快速記帳與詳細表單兩主題 axe 重大和嚴重項，鍵盤焦點與取消 | PASS |
| 視窗 | node scripts/verify-entry.mjs，自訂 E2E_BASE_URL。Chromium 七尺寸，WebKit 與 Firefox 各 1440 和 390，合計 11 組，含空白、預覽、寫入、重載、收合、展開及關閉，檢查溢位及錯誤 | PASS |
| 實體手機、Safari、輸入法候選字操作、長時間低階裝置幀率 | 本輪使用自動化瀏覽器及觸控模擬 | NOT TESTED |
| GitHub Pages 增量 | 部署完成後另核對入口及真實操作 | NOT TESTED |
| 升級 | 從 cae9a2a 產生含 278 筆交易的本機測試帳本，切換到新版後逐欄比對 AppData 及總額 | PASS |

## 2026-12-19 · HIG 本機發布候選
入口 index-Cd_F-npm.js。範例、合成資料與獨立環境。正式網址另驗。

| 類別 | 驗收方法 | 結果 |
|---|---|---|
| Build / Data | npm run check，TypeScript、ESLint、Vitest 160/160、Vite build | PASS |
| 操作與動效 | npm run e2e，38/38，含新選月、搜尋、收支來源、手機與減少動態 | PASS |
| A11y | 包含鍵盤、焦點、axe 自動斷言，手機選月僅檢查 serious/critical | PASS |
| UI | capture-screenshots，六頁七尺寸 42 組，無整頁水平溢出、Console 錯誤與 HTTP 錯誤 | PASS |
| 首次體驗 | verify-entry，Chromium 七種尺寸、WebKit 及 Firefox 各兩種 | PASS |
| 升級 | f1dde85 建立 278 筆範例，新版開啟整份資料與總數相同，再新增 12 筆與切換 8 次主題 | PASS |
| 真機 | iPhone、iPad、Safari、VoiceOver 及持續幀率 | NOT TESTED |

## 2026-12-19 · 首筆記帳修正版
入口 index-Bvxve7Bq.js。先建置 7e0e5dd，用 readiness.spec.ts 在歡迎頁後阻擋額外腳本。舊版 Firefox 的輸入欄位逾時。修正版在同一測試等待期間必須已能儲存，釋放後比對圖表和重新載入的數值。

| 驗收對象 | 檢查 | 狀態 |
|---|---|---|
| 工程 | npm run check，型別、ESLint、160 個測試、正式建置 | PASS |
| 瀏覽器 | Chromium 39/39，含新增阻擋下載案例，Firefox 和 WebKit 另驗此案例 | PASS |
| 容錯 | Chromium 模擬 OverviewCharts 請求失敗，結餘仍正確，重載可取回交易 | PASS |
| 版面 | 六頁七尺寸 42 組，未偵測水平溢出及瀏覽器錯誤 | PASS |
| 升級 | 台北 12/19 合成帳本，277 筆含所有欄位與淨額對照 | PASS |
| 偏好 | Chromium 模擬提高對比、減少透明度、強制色彩，導航模糊關閉且選取語意存在 | PASS |

## 2026-12-21 · 點選記帳

執行 `npm run check`，建置後以 `npx playwright test tap-entry` 重跑下列情境。固定測試日為 2026-12-14，使用獨立的瀏覽器空間。

| 情境 | 驗收條件 | 本機 Chromium |
|---|---|---|
| 一筆與再記 | 觸控選取咖啡與面額，未確認時零筆。連記兩筆後重新載入，合計 130，按鈕不被前筆通知擋住 | PASS |
| 375 × 667 自訂 | 取消保留 120，改成捷運不沿用午餐的金額，獎金 1500 存為收入 | PASS |
| 範例與鍵盤 | 範例帳本不顯示最近記過，Esc 返回，數字盤 axe WCAG 2 A/AA 無 serious 或 critical | PASS |
| 美元 | 無新台幣面額按鍵。2.501 阻擋套用，修正為 2.50 後存成 250 個最小單位 | PASS |
| 實機 | iOS 原生鍵盤、VoiceOver 及實機觸感 | NOT TESTED |
