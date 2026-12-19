# 0.2 · 發布前驗收矩陣

2026-12-18 至 19，既有網站基準 c12aa2c。Node 24、Vite 正式建置、本機 /MARGIN/ 子目錄、獨立瀏覽器環境。範例資料固定台北時間。基線單元／元件 146，端對端 22。本次 11 個檔案共 151 項 Vitest 測試通過，Playwright 28 項通過。跨引擎另執行六組，不重複計入。以下狀態只涵蓋列出的斷言。

| 類別 | 驗收項目 | 方法與結果範圍 | 狀態 |
|---|---|---|---|
| Build | 型別、ESLint、正式建置 | npm run check，入口 index-hjGi1uWV.js | PASS |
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
| Deploy | 正式 Pages | 發布前不列為通過。以發布後取得的 verify.json 及本次交付報告為準 | NOT TESTED |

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
