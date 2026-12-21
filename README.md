# MARGIN

**Understand where your money goes.**

MARGIN 是一個純前端的個人支出分析網頁應用程式：記錄收入、支出、退款與轉帳，查看錢花到哪裡、預算還剩多少、月底大概會花多少，並以可追溯的規則產生消費洞察。

- 介面語言：繁體中文（zh-TW）；預設幣別 TWD（顯示如 `$1,250`）
- 桌面優先，手機可用（底部導覽、分組列表）
- 資料只存在瀏覽器的 `localStorage`，**不會上傳、不會同步**到其他裝置，也沒有後端或銀行串接

> 此版本使用本機儲存，資料不會自動同步至其他裝置。清除瀏覽器資料會一併刪除 MARGIN 的資料，請定期從「設定 → 下載備份」匯出備份。

[開啟 MARGIN](https://namemena111027-ops.github.io/MARGIN/) · [錄影與幾何研究](docs/REFERENCE_STUDY.md) · [驗收方法](docs/TEST_PLAN.md)

## 功能

| 頁面 | 內容 |
| --- | --- |
| 總覽 | 本月收入／支出／淨現金流／儲蓄率（與上月同期比較）、現金流圖（本月／3／6／12 個月）、支出分類甜甜圈（點擊前往交易）、本月餘裕（預算剩餘、每日可用、月底支出預估與算法說明）、預算進度、最近交易、洞察、儲蓄目標 |
| 交易紀錄 | 即時搜尋、類型／分類／帳戶／金額／標籤組合篩選、排序、分頁、新增／編輯／刪除（含確認與復原）、CSV 匯入（預覽、錯誤列、重複偵測、確認後才寫入、可復原）、CSV 匯出（篩選結果／本月／全部／區間／分類） |
| 預算管理 | 總預算與分類預算、門檻（< 70% 正常、70–89% 注意、90–99% 接近上限、= 100% 已達上限、> 100% 超出）、複製上月預算 |
| 支出分析 | 可追溯的洞察（每則附「依據」：期間、數值、公式、相關交易）、月份比較、排行、6／12 個月趨勢、分類分析與單一分類趨勢 |
| 儲蓄目標 | 建立、存入、提領（不可超過餘額）、完成、紀錄；與收支統計獨立 |
| 設定 | 幣別、日期格式、主題（淺色預設／深色／跟隨系統）、動態效果、分類與帳戶管理、備份下載與還原、範例資料、重設（二次確認）、隱私說明、操作紀錄 |
| 新手引導 | 開始使用直接到總覽，或選擇範例帳本。可點「咖啡 → $65 → 記下支出」或直接輸入「咖啡 65」。更多選項可改日期和補備註 |

在「快速記帳」或「新增交易」選取常用項目。新台幣支出可點面額，也可選「自訂」用數字盤。收入和其他幣別可按「點選金額」。如需其他項目，在空白表單中改選分類，名稱會帶入該分類。確認前可調整付款帳戶與分類。

「最近記過」最多顯示三個本機項目，依交易日排序。同名、同分類且帳戶相同時保留最新一筆。點選後請核對這次金額再送出。範例、未來交易、轉帳、退款與封存帳戶均排除。

鍵盤：`N` 新增交易、`/` 聚焦搜尋、`Esc` 關閉對話框。

## 記帳規則（摘要）

- 金額一律以整數「最小貨幣單位」儲存，避免浮點誤差。
- **轉帳**（含繳信用卡費、轉存儲蓄）永遠不計入收入或支出。
- **信用卡消費**記為支出；**繳卡費**記為轉帳。
- **退款**沖減該分類的支出，不算收入。
- 範例資料皆標記為「範例」，可一鍵清除，不會與你的資料混在一起計算後無法分辨。

詳細規則見 [docs/DATA_MODEL.md](docs/DATA_MODEL.md)。

## 開發

需求：Node.js 22（Actions）或 24（本機驗收）。

```bash
npm ci
npm run dev          # 開發伺服器
npm run build        # 型別檢查 + 產出 dist/
npm run preview      # 預覽 dist/
```

## 測試

```bash
npm run typecheck    # TypeScript
npm run lint         # ESLint
npm test             # Vitest 單元與元件測試
npm run e2e          # Playwright E2E + axe 無障礙（會自動 build 並啟動預覽伺服器）

# 需先啟動預覽伺服器：npm run build && npx vite preview --port 4173
node scripts/capture-screenshots.mjs   # 7 種視窗尺寸截圖 + 水平溢出 + Console 錯誤檢查
node scripts/perf.mjs                  # 100 / 500 / 1,000 / 5,000 筆交易效能量測
```

測試範圍與最近一次結果見 [docs/TEST_PLAN.md](docs/TEST_PLAN.md)。

## 部署到 GitHub Pages

專案已附 `.github/workflows/deploy-pages.yml`（推送到 `main` 或手動執行時建置並部署 `dist/`）。建置使用相對路徑（`base: './'`）與 hash 路由，因此可放在 `https://<帳號>.github.io/<repo>/` 之類的子路徑下。

[正式網站](https://namemena111027-ops.github.io/MARGIN/) · [程式碼](https://github.com/namemena111027-ops/MARGIN) · [發布記錄](https://github.com/namemena111027-ops/MARGIN/actions)

本機執行 `npm run check` 後，可用 `npx playwright install chromium firefox webkit` 安裝三個引擎。Pages 發布完成後以同一版原始碼執行下列命令。測試只在獨立瀏覽器環境內寫入範例，檢查入口檔、交易連動、重新整理與主題，輸出畫面與 verify.json。

```bash
node scripts/verify-pages.mjs https://namemena111027-ops.github.io/MARGIN/ test-results/pages
```

## 備份與還原

- **備份**：設定 → 資料與備份 → 下載備份，得到 `margin-backup-YYYYMMDD.json`（含版本資訊的完整資料）。
- **還原**：設定 → 資料與備份 → 選擇備份檔 → 檢查摘要 → 確認還原。還原前會自動保留目前資料的快照，還原後可復原一次。
- 匯入的備份會驗證格式與結構，格式錯誤或損壞的檔案會被拒絕，不會改動現有資料。

重設會留下復原快照。更換裝置前請先匯出完整 JSON，在新裝置經設定頁還原。若要清掉所有本機副本，請先保管好備份，再清除瀏覽器中此來源的網站資料。此操作可能同時影響同網域的其他網站。

## 安全與隱私

- 載入同站靜態資源，沒有交易上傳或分析追蹤；正式建置加入 Content-Security-Policy（`connect-src 'none'`）。
- 不在 Console 輸出資料；匯入內容一律當純文字顯示，不執行其中的 HTML 或 Script。
- CSV 匯出會防止試算表公式注入（以 `=`、`+`、`-`、`@`、Tab、CR 開頭的文字前加上 `'`）。
- **本版本沒有加密、沒有雲端備份**。任何能使用這個瀏覽器設定檔的人都能看到資料。

## 文件

- [PROJECT_STATE](docs/PROJECT_STATE.md)：目前完成度、已知限制、下一步
- [REQUIREMENTS](docs/REQUIREMENTS.md)：需求與版本範圍
- [DECISIONS](docs/DECISIONS.md)：產品與技術決策紀錄
- [DESIGN_SYSTEM](docs/DESIGN_SYSTEM.md) · [MOTION_SPEC](docs/MOTION_SPEC.md)
- [DATA_MODEL](docs/DATA_MODEL.md)
- [TEST_PLAN](docs/TEST_PLAN.md)（含驗收矩陣）· [BUG_TRACKER](docs/BUG_TRACKER.md) · [RISK_REGISTER](docs/RISK_REGISTER.md)
- [CHANGELOG](CHANGELOG.md)
