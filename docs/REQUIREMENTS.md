# MARGIN 需求追蹤表

最後更新：2026-12-14

## 狀態定義

| 狀態 | 意義 |
| --- | --- |
| Not Started | 尚未開始 |
| In Progress | 進行中 |
| Implemented | 程式已完成，**沒有**自動化測試涵蓋（僅開發時人工操作或截圖檢查） |
| Tested | 程式已完成，且有自動化測試（單元／元件／E2E）在本機的 production build 上通過 |
| Verified | 已在**正式部署的網站**上實際操作確認 |
| Blocked | 受外部條件阻擋，無法在此環境完成 |

> 目前沒有任何項目是 Verified：網站尚未部署到 GitHub Pages（見 [PROJECT_STATE.md](PROJECT_STATE.md)）。Tested 不等於 Verified。

測試代號：`U:` 單元測試檔、`C:` 元件測試檔、`E:` Playwright 測試（`e2e/` 中的測試名稱開頭）、`S:` 腳本（`scripts/`）。

## 版本範圍

| 階段 | 內容 | 本次處理 |
| --- | --- | --- |
| V1 | 交易、分類、帳戶、統計、預算、圖表、搜尋、備份 | 必做，已實作 |
| V1.1 | 新手引導、空狀態、資料異常提醒、完整錯誤處理 | 必做，已實作 |
| V1.2 | 退款、轉帳、資料遷移、進階篩選 | 核心模型需要，已實作 |
| V2 | 信用卡帳單、定期交易、分期、拆分交易 | **未實作** |
| V3 | 跨裝置同步、進階預測、外部整合 | **未實作**（暫緩） |

## 功能依賴

```
交易資料 ─┬─ 統計引擎（stats.ts）──┬─ 總覽 KPI／現金流／甜甜圈
          │                        ├─ 支出分析（月份比較、排行、趨勢）
          │                        └─ 洞察引擎（insights.ts）── 洞察清單／依據
          ├─ 預算引擎（budget.ts）── 預算管理、總覽「本月餘裕」、預算洞察
          ├─ 月底估算（projection.ts）── 總覽「本月餘裕」
          ├─ 查詢（query.ts）── 交易紀錄的搜尋／篩選／排序、CSV 匯出
          └─ 帳戶餘額（accountBalances）── 設定 → 帳戶
```

所有數字都由交易資料即時重新計算，不另存統計結果；任一交易變更會經由 store 通知所有頁面重新計算。

## 需求

| ID | 名稱 | 優先級 | 描述 | 頁面 | 資料 | 驗收條件 | 測試方式 | 狀態 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| DATA-01 | 整數金額 | P0 | 金額以最小貨幣單位整數儲存與計算 | 全部 | Transaction.amount | 任何加總不出現浮點誤差；輸入 `1,250` 存為 1250 | U: money.test、validation.test；C: TransactionFormModal.test | Tested |
| DATA-02 | 收入／支出統計 | P0 | 本月收入、支出、淨額、儲蓄率由交易計算 | 總覽、交易 | Transaction | 交易頁合計＝總覽 KPI；無收入時儲蓄率不顯示 NaN | U: stats.test；E: B、A | Tested |
| DATA-03 | 轉帳不計收支 | P0 | 轉帳（含繳卡費、轉存儲蓄）不影響收入／支出 | 全部 | type=transfer | 新增轉帳後收入、支出不變 | U: stats.test；E: B2 | Tested |
| DATA-04 | 退款沖減支出 | P0 | 退款沖減該分類支出，不算收入；部分退款只沖減實際金額；可連結原始支出，退款總額不得超過原始金額 | 全部 | type=refund、refundOf | 新增退款後該分類支出減少、收入不變；超額退款被拒 | U: stats.test、validation.test；E: B2 | Tested |
| DATA-05 | 信用卡規則 | P0 | 刷卡＝支出；繳卡費＝轉帳，不重複計算 | 交易 | Account.type=credit | 表單說明文字；統計規則同 DATA-03 | U: stats.test（轉帳規則） | Tested |
| DATA-06 | 日期邊界 | P0 | 交易日期為本地日曆日，月份切換不因時區錯置 | 全部 | Transaction.date | 月底／月初交易歸在正確月份；與上月同期比較使用相同天數 | U: dates.test、stats.test；E: B3 | Tested |
| DATA-07 | 資料持久化 | P0 | 寫入 localStorage 成功才顯示成功；重新整理後資料仍在 | 全部 | margin.data | 新增後重新整理仍存在；寫入失敗顯示錯誤 | U: services.test（storage）；E: A、B | Tested |
| DATA-08 | 結構版本與遷移 | P1 | schemaVersion、遷移流程、遷移前快照、損壞資料保留 | 全部 | schemaVersion | 舊版本可升級；未知新版本拒絕；損壞資料另存不覆蓋 | U: services.test | Tested |
| DATA-09 | 範例資料標記 | P0 | 範例資料皆 isDemo、顯示「範例」、可一鍵清除且保留使用者資料 | 全部 | isDemo | 清除範例後使用者新增的交易仍在 | E: B | Tested |
| DATA-10 | 跨分頁同步 | P2 | 其他分頁變更資料時重新載入並提示 | 全部 | storage 事件 | 另一分頁新增交易後此分頁更新 | 無自動化測試 | Implemented |
| TX-01 | 新增／編輯交易 | P0 | 表單含類型、名稱、金額、日期、分類、帳戶、備註、標籤；驗證錯誤逐欄顯示 | 交易、全域 | Transaction | 空名稱、0 金額、相同轉出轉入帳戶被拒且不寫入 | C: TransactionFormModal.test；E: C | Tested |
| TX-02 | 刪除與復原 | P0 | 刪除需確認，提供「復原」 | 交易 | Transaction | 刪除後筆數 −1，復原後恢復 | E: C | Tested |
| TX-03 | 即時搜尋 | P0 | 搜尋名稱、分類、備註、標籤 | 交易、Header | — | 輸入後列表即時篩選 | U: query.test；E: C | Tested |
| TX-04 | 組合篩選 | P1 | 類型、分類、帳戶、金額區間、標籤、期間可同時套用並顯示為可移除的條件 | 交易 | — | 多條件 AND；「清除全部」還原 | U: query.test；E: C | Tested |
| TX-05 | 排序與分頁 | P1 | 日期、金額、名稱排序；每頁 50 筆 | 交易 | — | 金額由高到低正確 | U: query.test；E: C | Tested |
| TX-06 | CSV 匯入 | P0 | 預覽、欄位對應、錯誤列、與現有資料重複（預設不勾選）、檔案內重複（只提示，預設仍匯入）、新分類／帳戶提示，確認後才寫入，可復原 | 交易 | CSV | 未確認前不寫入；錯誤列不匯入；復原後筆數恢復 | U: services.test（csv）；E: D | Tested |
| TX-07 | CSV 匯出 | P1 | 匯出篩選結果／本月／全部／區間／分類；UTF-8 BOM；防公式注入 | 交易 | CSV | 檔案含 BOM、表頭、`.csv` 副檔名；`=` 開頭文字加前導 `'` | U: services.test；E: D2（僅「篩選結果」範圍） | Tested |
| TX-08 | 總覽分類連結 | P1 | 點擊甜甜圈或排行前往該分類交易 | 總覽 → 交易 | — | URL 含 category，列表只剩該分類 | E: C2 | Tested |
| TX-09 | 可能重複提示 | P1 | 同日同帳戶同類型同金額同名稱 → 提示，不自動刪除 | 分析 | — | 只顯示提示文字與相關交易 | U: insights.test | Tested |
| TX-10 | 定期交易 | P2（V2） | 每月房租、訂閱等自動或預覽產生 | — | — | — | — | Not Started |
| TX-11 | 拆分交易／分期 | P3（V2） | 一筆交易拆多分類；分期現金流 | — | — | — | — | Not Started |
| BUD-01 | 總預算與分類預算 | P0 | 每月總預算與分類預算 CRUD；未設總預算時以分類加總 | 預算、總覽 | Budget | 新增、修改、刪除後頁面與總覽同步 | U: budget.test；E: 預算測試、B | Tested |
| BUD-02 | 門檻狀態 | P0 | < 70% 正常、70–89% 注意、90–99% 接近上限、= 100% 已達上限、> 100% 超出；文字＋圖示，不只靠顏色 | 預算、總覽 | — | 94% 顯示「接近上限」，超過顯示「超出」 | U: budget.test；E: 預算測試 | Tested |
| BUD-03 | 複製上月預算 | P1 | 一鍵複製上月所有預算 | 預算 | Budget | 空月份複製後出現上月的 6 筆 | E: 複製上月預算 | Tested |
| BUD-04 | 每日可用與月底估算 | P1 | 預算剩餘、每日可用、月底支出估算＋公式說明；每月一次的支出（如房租）不按天數放大 | 總覽 | — | 公式與代入數值可展開查看；月初 < 5 天不估算 | U: projection.test | Tested |
| BUD-05 | 自訂預算週期 | P3 | 非日曆月週期 | — | — | — | — | Not Started |
| INS-01 | 可解釋洞察 | P0 | 每則洞察附依據：期間、數值、差異、公式、相關交易；比較期為 0 不計百分比 | 總覽、分析 | — | 點「依據」可看到本期與比較期交易 | U: insights.test | Tested |
| INS-02 | 異常金額提示 | P1 | 單筆超過該分類近 90 天中位數 3 倍（至少 5 筆樣本）時提示 | 分析 | — | 僅提示，不判定錯誤 | U: insights.test | Tested |
| INS-03 | 月份比較 | P1 | 本月與上月逐分類比較，不出現無限大百分比 | 分析 | — | 比較期為 0 時不計算百分比 | U: stats.test（compareValues） | Tested |
| INS-04 | 趨勢與排行 | P1 | 6／12 個月現金流、分類分析、單一分類趨勢、商家排行 | 分析 | — | 空月份顯示為缺口而非 0 | 截圖檢查（S: capture-screenshots） | Implemented |
| INS-05 | 資料不足提示 | P1 | 資料不足時顯示「目前資料不足，累積更多交易後即可查看消費趨勢。」 | 總覽、分析 | — | 無交易時出現該文字 | E: A2（空狀態） | Tested |
| GOAL-01 | 儲蓄目標 | P1 | 建立、存入、提領（不可超過餘額）、完成、移回進行中、刪除；不影響收支統計 | 目標 | Goal | 提領超額被拒；完成後總覽收支不變 | E: 儲蓄目標測試 | Tested |
| GOAL-02 | 目標編輯／刪除 | P2 | 編輯欄位、刪除確認 | 目標 | Goal | — | 無自動化測試 | Implemented |
| SET-01 | 備份與還原 | P0 | 下載版本化 JSON 備份；還原前驗證結構並顯示摘要；保留快照可復原 | 設定 | 全部 | 備份 → 重設 → 還原後交易數相同；損壞檔被拒且不改動資料 | U: services.test（backup）；E: E、E2 | Tested |
| SET-02 | 重設資料 | P0 | 兩步確認＋勾選才可重設 | 設定 | 全部 | 未勾選時按鈕停用 | E: E | Tested |
| SET-03 | 分類管理 | P1 | 新增、編輯（顏色、圖示）、刪除時把交易移到指定分類；系統分類不可刪 | 設定 | Category | — | 無自動化測試（開發時人工操作） | Implemented |
| SET-04 | 帳戶管理 | P1 | 新增、編輯、封存、只能刪除未使用的帳戶、顯示餘額 | 設定 | Account | — | 無自動化測試（開發時人工操作） | Implemented |
| SET-05 | 幣別與日期格式 | P2 | 切換顯示幣別（不換算匯率，切換前提示）與日期格式 | 設定 | Settings | — | 無自動化測試 | Implemented |
| SET-06 | 主題 | P1 | 淺色預設、深色、跟隨系統 | 全部 | Settings.theme | 深色模式通過 axe | E: axe（dark） | Tested |
| SET-07 | 操作紀錄 | P2 | 本機保留最近 200 筆重要操作（新增、編輯、刪除、匯入、還原…） | 設定 | activity | — | 無自動化測試 | Implemented |
| SET-08 | 隱私說明 | P0 | 顯示「此版本使用本機儲存，資料不會自動同步至其他裝置。」 | 設定、側邊欄 | — | 文字存在 | E2E 隱私（設定頁文字可見） | Tested |
| ONB-01 | 新手引導 | P0 | 歡迎 → 幣別 → 帳戶 → 預算（選填）→ 第一筆交易（選填）或載入範例 | 引導 | 全部 | 完成後資料寫入並重新整理後仍在；空帳戶名稱被拒 | E: A、A2；axe | Tested |
| UI-01 | 響應式 | P0 | 1440／1366／1280／1024／768／390／375 寬度無水平溢出 | 全部 | — | 6 頁 × 7 尺寸 overflow = 0 | S: capture-screenshots；E: @mobile | Tested |
| UI-02 | 圖表可及性 | P1 | 圖表有文字摘要、表格檢視、HTML 圖例、tooltip 數值優先 | 總覽、分析 | — | 每張圖可切換表格 | axe（間接）；截圖檢查 | Implemented |
| A11Y-01 | 自動無障礙檢查 | P0 | 六頁淺色與深色無 serious／critical axe 問題 | 全部 | — | axe 結果為空 | E: axe light／dark、對話框 | Tested |
| A11Y-02 | 鍵盤操作 | P0 | `N` 新增、`/` 搜尋、Esc 關閉、焦點陷阱、焦點歸還 | 全部 | — | 對話框內 Tab 不外流；Esc 後焦點回到觸發按鈕 | C: Modal.test；E: 鍵盤 | Tested |
| MOT-01 | 動效與減少動態 | P1 | 0／120／180／240／320ms tokens；系統或 App 設定減少動態時移除位移與縮放 | 全部 | — | reduce 時 `--dur-medium` 為 0 | E: 減少動態效果 | Tested |
| PERF-01 | 大量交易 | P1 | 100／500／1,000／5,000 筆可正常操作 | 全部 | — | 無 Console 錯誤；操作時間無明顯隨筆數上升 | S: perf | Tested |
| SEC-01 | 不可信匯入 | P0 | 匯入內容不執行 HTML／Script；檔案大小與副檔名檢查；備份結構驗證 | 交易、設定 | — | `<img onerror>` 只顯示為文字 | E: D3、E2；U: services.test | Tested |
| SEC-02 | 無外部傳輸 | P0 | 無任何網路請求；CSP `connect-src 'none'`；不在 Console 輸出資料 | 全部 | — | 原始碼無 fetch／XHR／console | 程式碼搜尋；E2E 隱私（六頁＋新增＋匯出期間 0 個跨來源請求、0 則 Console 訊息；已用注入的外部 fetch／圖片確認此測試會失敗） | Tested |
| DEP-01 | GitHub Pages 部署 | P0 | 透過 Actions 建置與部署 | — | — | 正式網址可開啟並完成核心流程 | 需正式網址 | Blocked |
| EXT-01 | 銀行串接／雲端同步／加密 | — | 不在本版範圍 | — | — | — | — | Not Started（刻意不做） |
