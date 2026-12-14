# MARGIN 專案狀態

最後更新：2026-12-14 · 分支 `claude/gracious-ramanujan-igsm4e` · 版本 0.1.0

## 一句話

V1、V1.1 與 V1.2 的功能已實作並在本機以自動化測試驗證；**網站尚未部署**，因此沒有正式網址，也沒有任何「在正式網站上驗證」的項目。

## 頁面

| 頁面 | 路由 | 狀態 |
| --- | --- | --- |
| 新手引導 | （首次開啟） | 完成，E2E 測試 |
| 總覽 | `#/overview` | 完成，E2E 測試 |
| 交易紀錄 | `#/transactions` | 完成，E2E 測試 |
| 預算管理 | `#/budgets` | 完成，E2E 測試 |
| 支出分析 | `#/insights` | 完成，部分 E2E（數字一致、空狀態）；圖表只做截圖檢查 |
| 儲蓄目標 | `#/goals` | 完成，E2E 測試（建立、存入、提領、完成） |
| 設定 | `#/settings` | 完成；備份／還原／重設／範例資料／主題有 E2E；分類與帳戶管理、幣別、日期格式、操作紀錄**沒有**自動化測試 |

## 完成度

| 類別 | 項目 | 狀態 |
| --- | --- | --- |
| P0 | 交易 CRUD、整數金額、收入／支出／退款／轉帳規則、月份統計、預算、持久化、備份還原、CSV 匯入、範例資料標記、無障礙基本要求、響應式 | 已實作並測試 |
| P1 | 組合篩選、排序、CSV 匯出、複製上月預算、可解釋洞察、異常提示、儲蓄目標、深色模式、動效與減少動態、新手引導、月底估算 | 已實作並測試 |
| P2 | 分類／帳戶管理、幣別與日期格式、操作紀錄、跨分頁同步、目標編輯 | 已實作，**未**自動化測試 |
| V2 | 定期交易、信用卡帳單週期、分期、拆分交易 | **未實作** |
| V3 | 跨裝置同步、進階預測、外部整合（銀行 API） | **未實作**（暫緩） |
| 其他 | 自訂預算週期、多幣別與匯率、加密、雲端備份、PWA／離線安裝、收據附件、其他語言 | **未實作** |

詳細逐項狀態見 [REQUIREMENTS.md](REQUIREMENTS.md)，驗收矩陣見 [TEST_PLAN.md](TEST_PLAN.md)。

## 部署狀態：BLOCKED

- 已加入 `.github/workflows/deploy-pages.yml`（推送到 `main` 或手動觸發 → 型別檢查、lint、單元測試 → 建置 → 部署到 Pages）與 `.github/workflows/ci.yml`。
- 透過 GitHub API 查到：repo `namemena111027-ops/MARGIN` 為**私人**、擁有者為個人帳號、`has_pages = false`、預設分支 `main`。
- **CI 已實際執行並通過**：推送 commit `7281189` 後，GitHub Actions 的 CI（run 49291397602）在 GitHub 的 ubuntu runner 上完成 npm ci、型別檢查、lint、單元測試、build、安裝 Playwright 與 E2E＋axe，全部 success（以 Actions API 讀取各步驟結果）。
- **部署 workflow 沒有執行過**：它只在推送到 `main` 時觸發，而此環境只允許推送到工作分支，也無法啟用 Pages（`has_pages = false`）。因此**沒有正式網址**。
- 讓網站上線需要 repo 擁有者：
  1. 合併工作分支到 `main`。
  2. Settings → Pages → Source 選 **GitHub Actions**。
  3. 私人 repo 需要付費方案才能使用 Pages（GitHub Pro／Team／Enterprise）；否則需改為公開 repo。
  4. 在 Actions 分頁確認「Deploy to GitHub Pages」成功，再用實際網址跑一次核心流程（或設定 `E2E_BASE_URL=<網址> npx playwright test`）。

## 技術架構

```
src/
  domain/      純函式：型別、金額、日期、統計、預算、月底估算、洞察、查詢、驗證（無 React）
  services/    storage（localStorage）、schema 驗證、migrations、backup、csv
  data/        預設分類／帳戶、範例資料產生器
  store/       useSyncExternalStore 資料 store（commit = 先寫入再通知）、actions、UI 狀態
  components/  UI 元件（Button、Field、Modal、Toaster…）
  features/    圖表、交易、預算、洞察、目標、設定、新手引導
  pages/       六個頁面（延遲載入）
  app/         AppShell、Sidebar、Header、MobileNav、hash router
  styles/      tokens.css、base.css
e2e/           Playwright 測試
scripts/       截圖／響應式、效能
```

技術：React 19、TypeScript 5.9、Vite 8、Recharts 3、lucide-react、Vitest 5、Testing Library、Playwright 1.63、axe-core。

## 已知限制

- 資料只存在單一瀏覽器的 localStorage；沒有雲端備份、沒有加密。
- 月底估算是啟發式（DECISIONS D-10、BUG_TRACKER K-01）。
- 只在 Chromium 測試；沒有實機與螢幕閱讀器測試。
- 匯入只支援 UTF-8 CSV。

## 下一步建議（依優先順序）

1. 部署並在正式網址執行 E2E（`E2E_BASE_URL`）。
2. 為分類管理、帳戶管理、幣別切換補 E2E。
3. 在 Firefox／WebKit 執行 Playwright。
4. V2：定期交易（先做設定與預覽，產生時防重複、可暫停）。
