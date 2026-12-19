# MARGIN · 改版起點與工作記錄

2026-12-18，從 [main 的 c12aa2c](https://github.com/namemena111027-ops/MARGIN/tree/c12aa2c5ad40ec8a21c87e23ddef6233a2145017) 盤點。舊文件的「尚未部署」已過期。原站提供的 index-CVR10V3r.js 與基線建置相符。先以 12 月 18 日固定時鐘，在隔離環境開啟引導並走查六頁。原版本 npm run check 通過，146 項測試。正式版驗收另記。

## 架構與保留範圍

HTML 入口載入 React 19，TypeScript 與 Vite、CSS Modules、Lucide、Recharts，依 hash 延遲載入頁面。AppShell 持有標題、快捷鍵與共用交易對話框。store 的 useSyncExternalStore 訂閱與本機寫入共用，ui 保存月份等短期狀態。services 提供 schema、CSV、備份與儲存。既有 Vitest、Playwright、axe、效能腳本與 Pages Actions 沿用。保留 margin.data、既有資料 ID 與離線資料格式。無後端或銀行連線。

| 位置 | 實際問題與影響 | 成因與處理 | 優先 |
|---|---|---|---|
| 首次使用 | 中央條列卡四周空白多，難以預期體驗 | 跨螢幕重排歡迎區，保留自行設定及範例兩條路 | P1 |
| 總覽 | 四張數字卡同權，六個月有三個空格，找不到月底淨額 | 重排收支、結餘與估計，圖表根據資料密度選初始期間 | P0 |
| 交易紀錄 | 彩色標記與多列重複範例標籤分散注意力，編輯原消費可能破壞退款上限 | 統整動作與列表、預先檢查關聯，不移除每筆範例識別 | P0 |
| 預算管理 | 大面積狀態說明跟總預算競爭，餘額與使用率離得遠 | 明確剩餘與進度，分類用量連續過渡 | P1 |
| 支出分析 | 排行與比較都像文字表，來源入口不突出 | 強化數字欄、分類關聯、可點選狀態與說明 | P1 |
| 儲蓄目標 | 同等字級使尚缺與已存不易分辨 | 已存與目標分層，保留獨立加減與達標 | P1 |
| 設定 | 管理清單與說明段落層級接近 | 共用標題、間距、輸入元件、清楚的危險操作 | P1 |
| 全站 | 多處重複中英文，藍底長說明擠壓首屏，按鍵和彈窗運動缺乏關聯 | 收斂為標題、精簡標記、選取滑塊與來源導向的轉場 | P1 |

## 資料與實作依賴

```mermaid
flowchart TD
  edit[表單或匯入] --> check[輸入與關聯驗證]
  check --> store[統一交易與本機保存]
  store --> stats[月份與分類統計]
  store --> list[篩選交易與匯出]
  stats --> summary[總覽和支出分析]
  stats --> budget[預算與餘額]
  stats --> forecast[月底趨勢]
  store --> goals[獨立儲蓄目標]
```

修改 src/styles、app、components/ui、features、pages、domain/validation、services、測試與文件。新增參考研究、視覺識別資產、回歸案例與驗收記錄。主要風險見 [風險表](RISK_REGISTER.md)。分期、拆帳、完整信用卡帳單、背景排程及跨裝置服務不在這一版。

## 12 月 19 日發布候選

完成原架構上的六頁重整、引導、財務與儲存修補。原始碼、測試與產品文件共同版控。原版本 146 個單元／元件案例及 22 個端對端案例保留，擴充至 151 和 28。固定測試資料下的 42 組頁面結果見 [responsive-results.json](responsive-results.json)，本版截圖另附在驗收包，舊 screenshots 目錄屬歷史基準。正式版必須以發布後的入口及操作另驗。

## 2026-12-19 延續
以已部署 cae9a2a 為基準。移除 Onboarding 與 actions 中重複的帳戶、預算、首筆交易設定路徑，調整 OverviewPage 空狀態及 TransactionFormModal 欄位層級。新增一行支出解析、預覽、送出與回歸測試。沿用既有錄影量測，資料版本不變。

已實作並完成本機驗收，詳見 TEST_PLAN 的快速記帳增量。既有帳本不需重設，可直接在總覽開啟快速記帳。沒有新增外部 API 或貨幣轉換。

## 2026-12-19 · 接續 f1dde85
完成 [介面決策](HIG.md) 的六頁導覽、首次體驗、總覽、交易篩選連動。保留直接記帳與範例資料入口，無須先建立帳戶。維持 v1 結構、原儲存鍵與來源。依賴路徑為 store → 月統計與比較 → 總覽和核對面板 → hash 交易篩選。新增 LedgerSearch、MonthPicker、MetricSheet 和 e2e/hig.spec.ts。沒有新增服務、銀行連線或追蹤。原生 Apple 材質、真機驗證與全套讀屏測試不在已驗證範圍。
