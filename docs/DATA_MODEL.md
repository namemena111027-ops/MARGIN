# MARGIN 資料模型

型別定義：[`src/domain/types.ts`](../src/domain/types.ts)。結構驗證：[`src/services/schema.ts`](../src/services/schema.ts)。財務規則的取捨見 [DECISIONS.md](DECISIONS.md)。

## 儲存

| localStorage key | 內容 |
| --- | --- |
| `margin.data` | 整份 `AppData`（JSON） |
| `margin.snapshot` | 最近一次破壞性操作（還原備份、清除範例、重設、遷移）前的資料快照，可在設定頁復原一次 |
| `margin.corrupt.<時間戳>` | 讀取失敗（JSON 損壞或結構錯誤）時保留的原始內容，不會被覆蓋 |
| `margin.ui` | 介面偏好（側邊欄是否收合） |

- 寫入是同步的：`commit()` 先寫入成功，才更新記憶體中的狀態並通知畫面；寫入失敗回傳錯誤，畫面不變。
- 其他分頁修改 `margin.data` 時，透過 `storage` 事件重新載入並提示。
- 統計結果不儲存，全部由交易即時計算。

## AppData（`schemaVersion = 1`）

```ts
interface AppData {
  schemaVersion: number;
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  budgets: Budget[];
  goals: Goal[];
  settings: Settings;
  activity: ActivityEntry[]; // 最近 200 筆操作紀錄
}
```

### Transaction

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `id` | string | 唯一 ID |
| `type` | `'income' \| 'expense' \| 'refund' \| 'transfer'` | 交易類型 |
| `title` | string | 名稱，1–80 字 |
| `amount` | number | **正整數**，最小貨幣單位；方向由 `type` 決定 |
| `categoryId` | string \| null | 收入用收入分類；支出與退款用支出分類；轉帳為 `null` |
| `accountId` | string | 支出、轉帳：錢離開的帳戶；收入、退款：錢進入的帳戶 |
| `toAccountId` | string \| null | 只有轉帳有，且不可與 `accountId` 相同 |
| `refundOf` | string \| null | 退款可連結原始支出 |
| `date` | `YYYY-MM-DD` | 本地日曆日 |
| `note` | string | 最多 500 字 |
| `tags` | string[] | 最多 10 個 |
| `isDemo` | boolean | 範例資料標記 |
| `createdAt` / `updatedAt` | ISO 8601 | 時間戳 |

### Category

`id`、`name`、`kind`（`expense` / `income`）、`colorSlot`（0–8，或 −1 = 中性灰）、`icon`（lucide 圖示名稱）、`isSystem`（「其他」不可刪除）、`isDemo`。

### Account

`id`、`name`、`type`（`cash` / `bank` / `credit` / `savings` / `ewallet`）、`openingBalance`（可為負）、`archived`、`isDemo`。

目前餘額不儲存，計算方式：

```
餘額 = 期初餘額 + 收入 + 退款 − 支出 − 轉出 + 轉入
```

### Budget

`id`、`month`（`YYYY-MM`）、`categoryId`（`null` = 當月總預算）、`amount`、`isDemo`。同一月份同一分類只有一筆。

### Goal

`id`、`title`、`targetAmount`、`currentAmount`（永遠等於 `entries` 加總）、`targetDate`、`note`、`completedAt`、`entries[]`（`date`、`amount`：正數存入／負數提領、`note`）、`isDemo`、`createdAt`。

### Settings

`currency`（`TWD` / `USD` / `JPY` / `EUR` / `HKD`）、`locale`（`zh-TW`）、`theme`（`light` / `dark` / `system`）、`motion`（`system` / `reduce`）、`dateFormat`（`YYYY/MM/DD` / `YYYY-MM-DD` / `MM/DD/YYYY`）、`onboarded`。

## 統計規則

| 指標 | 計算 |
| --- | --- |
| 收入 | Σ income |
| 支出 | Σ expense − Σ refund（淨額） |
| 淨現金流 | 收入 − 支出 |
| 儲蓄率 | 淨現金流 ÷ 收入；收入為 0 時不顯示 |
| 分類支出 | 該分類 Σ expense − Σ refund |
| 轉帳 | 只影響帳戶餘額，另外顯示，不進入任何收支數字 |
| 與上月比較 | 進行中的月份：本月 1–N 日 vs 上月 1–N 日；比較期為 0 時不計算百分比 |
| 預算使用率 | 該月（分類）支出 ÷ 預算 |
| 每日可用 | (預算 − 已支出) ÷ 本月剩餘天數（含今天） |
| 月底支出估算 | 每月一次的支出 + 其他支出 ÷ 已過天數 × 本月天數（第 5 天起才估算；見 D-10） |

## 版本與遷移

- `SCHEMA_VERSION = 1`，遷移表 `MIGRATIONS` 目前為空（第一版）。新增遷移時：提升版本號、加入純函式 `MIGRATIONS[舊版] = (doc) => 新 doc`、遷移前保存快照。
- 載入時：沒有版本 → 拒絕；版本比 App 新 → 拒絕（避免舊版覆蓋新資料）；舊版本 → 依序遷移。
- 驗證不通過的資料（金額非正整數、日期不合法、類型未知…）不會載入；指向不存在分類的交易會改到「其他」並顯示警告。

## 備份檔（JSON）

```json
{
  "format": "margin-backup",
  "schemaVersion": 1,
  "exportedAt": "2026-12-14T02:00:00.000Z",
  "app": { "name": "MARGIN", "version": "0.1.0" },
  "data": { "...": "AppData" }
}
```

- 檔名：`margin-backup-YYYYMMDD.json`；上限 20 MB。
- 還原流程：讀檔 → 檢查 `format` → 遷移 → 完整結構驗證 → 顯示摘要（匯出時間、各類資料筆數）→ 使用者確認 → 保存目前資料快照 → 取代。任何一步失敗都不改動現有資料。

## CSV

### 匯出

欄位：`日期,類型,名稱,金額,分類,帳戶,轉入帳戶,備註,標籤`；UTF-8 含 BOM（Excel 可直接開啟中文）；以 `=`、`+`、`-`、`@`、Tab、CR 開頭的文字欄位前加 `'` 防止公式執行。檔名 `margin-transactions-YYYYMMDD.csv`。

### 匯入

- 上限：5 MB、10,000 列；只接受 `.csv`。分隔符自動判斷（逗號／分號／Tab）。
- 必要欄位：日期、名稱、金額。可辨識的表頭（不分大小寫）：

| 欄位 | 可用表頭 |
| --- | --- |
| 日期 | date、日期、交易日期、消費日期 |
| 名稱 | title、name、description、payee、merchant、名稱、交易名稱、說明、商家、摘要、項目 |
| 金額 | amount、金額、交易金額 |
| 類型 | type、類型、收支、交易類型（收入／支出／消費／退款／轉帳） |
| 分類 | category、分類、類別 |
| 帳戶 | account、from account、帳戶、付款帳戶、轉出帳戶 |
| 轉入帳戶 | to account、toaccount、轉入帳戶、目標帳戶 |
| 備註 | note、notes、memo、備註 |
| 標籤 | tags、tag、標籤 |

- 沒有類型欄時，依金額正負判斷收入／支出；支援民國年日期。
- 找不到的分類與帳戶會在預覽中列出，確認後才建立。
- 重複判斷與預設勾選規則見 DECISIONS D-17。
- 所有文字只會以純文字顯示，不會被當成 HTML 或程式執行。

## 0.2 資料相容與驗算

- schema 1 不變。新手預覽不寫入帳本，載入範例與結束引導合併提交。一般交易與範例同時存在時一起計算，清除範例保留使用者交易仍使用的帳戶，移除已失效的退款連結。
- 編輯原始支出與匯入 JSON 都需檢查已連結退款的分類、日期及合計上限。舊版無連結退款仍能使用，無法由原單檢查上限。CSV 供扁平明細交換，跨裝置請用 JSON。若舊帳本有矛盾連結，先在原帳本訂正，再匯出。
- 退款當月扣減。負分類不畫成負扇面，圓環用正淨額分類總和作分母，另列抵減供核對。預算進度下限為零，剩餘仍是預算減淨支出。剛好 100% 顯示已達，超過才顯示超支。儲蓄尚缺按每一項不足額加總。
- 估計僅於當月資料足夠且至少第 5 天開放。以入帳日至今天的淨支出最低取零，固定部分上限為該值。同名同分類、兩月各一次且日期差在 3 天內視為固定。固定額加上變動額除以已過天數再乘月天數，四捨五入後由已入帳收入扣除。未登記的未來帳單或收入不在估計內。
- 本機模式寫入失敗會回傳錯誤，原帳保留。容量不足仍嘗試讀取，不用試寫決定能否讀取。快照失敗會中止本機重設、清除範例或還原。儲存被封鎖或無法另存損壞原檔時，暫時模式只保留記憶體變更，關頁前須下載備份。

### 快速記帳
第一次開始只更新 onboarded 與操作紀錄。記帳前的字串、分類建議、手動覆寫和位置都屬暫態。快速輸入依最後一段空格拆出金額，先正規化全形字，交給 validateTransactionDraft 驗證整數最小單位、日期、帳戶和分類。確認才會呼叫 addTransaction。支出日為本機今天，成功會回到該月。可先透過更多選項改日期和交易類型。未改動 schema 1。
