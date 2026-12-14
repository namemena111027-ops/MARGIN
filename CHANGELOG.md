# Changelog

格式參考 [Keep a Changelog](https://keepachangelog.com/zh-TW/1.1.0/)。日期為本地日期。

## [Unreleased]

尚未部署。

## [0.1.0] - 2026-12-14

### 新增
- 總覽、交易紀錄、預算管理、支出分析、儲蓄目標、設定六個頁面與新手引導。
- 財務模型：收入、支出、退款（沖減分類支出，可連結原始支出、不得超額）、轉帳（不計收支）；整數金額。
- CSV 匯入（預覽、錯誤列、重複偵測、確認後寫入、可復原）與 CSV 匯出（多種範圍、BOM、公式防護）。
- 版本化 JSON 備份與還原、破壞性操作前快照、兩步確認重設。
- 可解釋洞察（每則附期間、數值、公式與相關交易）、可能重複與異常金額提示。
- 月底支出估算（每月一次的支出不按天數放大）與「如何計算？」說明。
- 淺色／深色／跟隨系統主題；動效 tokens 與減少動態效果。
- 單元／元件測試（146 個）、Playwright E2E 與 axe（22 個，含隱私／無外部請求檢查）、響應式與效能腳本。
- GitHub Actions：CI 與 GitHub Pages 部署 workflow（尚未實際執行）。
- 文件：README、PROJECT_STATE、REQUIREMENTS、DECISIONS、DESIGN_SYSTEM、MOTION_SPEC、DATA_MODEL、TEST_PLAN、BUG_TRACKER、RISK_REGISTER。

### 修正
- 共 22 項，見 [docs/BUG_TRACKER.md](docs/BUG_TRACKER.md)（BUG-001 至 BUG-022）。
