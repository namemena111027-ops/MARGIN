# MARGIN 設計系統

所有顏色、字級、間距、圓角、陰影與動效時間都定義在 [`src/styles/tokens.css`](../src/styles/tokens.css)，元件只使用變數。深色模式由 `<html data-theme="dark">` 切換同一組變數，圖表也讀取相同變數。

## 品牌

- Logo：石墨色「M」＋低彩度綠色上升梯形（`components/ui/Logo.tsx`，SVG，`favicon.svg` 同款）。
- 品牌色：石墨 `#1d2124`（側邊欄）＋低彩度綠 `#5f8b70`／操作綠 `#3d7155`。
- 語氣：冷靜、事實陳述；不使用「太棒了」「危險！」之類情緒化文字。洞察只陳述可驗證的數字，不做因果推論。

## 顏色

### 介面（淺色 / 深色）

| Token | 淺色 | 深色 | 用途 |
| --- | --- | --- | --- |
| `--bg` | `#f3f4f3` | `#111315` | 頁面背景 |
| `--surface` | `#ffffff` | `#1a1d20` | 卡片、表格、對話框 |
| `--surface-2` | `#f7f8f7` | `#1f2326` | 表頭、hover |
| `--text-primary` | `#1b1e21` | `#eceff1` | 主要文字 |
| `--text-secondary` | `#545c63` | `#a8b0b7` | 次要文字 |
| `--border` | `#e2e5e3` | `#2b3034` | 分隔線 |
| `--accent` | `#3d7155` | `#86c29d` | 主要按鈕、連結、選取狀態 |
| `--focus` | `#2563eb` | `#7aa7ff` | 焦點外框（2px） |

### 語意色（永遠搭配文字或圖示，不單獨用顏色表達）

| Token | 淺色 | 深色 | 用途 |
| --- | --- | --- | --- |
| `--income` | `#23784a` | `#6cc790` | 收入金額、「持平／減少支出」 |
| `--expense` | `#b93a33` | `#f08a80` | 支出金額、超出預算 |
| `--transfer` | `#4b5563` | `#aab3bb` | 轉帳 |
| `--warning` | `#9a5b00` | `#f0b24a` | 注意、接近上限（文字） |
| `--info` | `#2f5fa8` | `#8ab4f0` | 範例資料提示 |

金額除了顏色，也一定帶正負號（`+$52,000`、`−$160`）與類型標籤（支出／收入／退款／轉帳）。

### 圖表

| Token | 淺色 | 深色 | 用途 |
| --- | --- | --- | --- |
| `--chart-income` | `#2f8a57` | `#23774b` | 收入長條 |
| `--chart-expense` | `#ec8a7c` | `#e27d72` | 支出長條 |
| `--chart-net` | `#30363d` | `#d5dade` | 淨現金流線 |
| `--cat-0` … `--cat-8` | 見下 | 見下 | 分類（固定色槽） |
| `--cat-other` | `#a3aaaf` | `#6c757c` | 「其他」 |

分類色槽（淺色）：`#257de0` `#f47230` `#00b894` `#f2a600` `#ee7fac` `#008a17` `#6a4ce2` `#ec4647` `#8a5a9e`
分類色槽（深色）：`#338ced` `#e76624` `#00a888` `#d28e05` `#e24d8b` `#0aac23` `#9887ef` `#eb6263` `#a978bd`

規則：
- 顏色跟著分類（`Category.colorSlot`），不跟排名；篩選後剩下的分類不會換色。
- 超過 9 種分類時不產生新顏色；甜甜圈只顯示前 5 個具名分類，其餘併入「其他」。
- 只使用單一數值軸，不使用雙 Y 軸。

### 調色盤驗證（2026-12-14 執行）

使用 dataviz 調色盤驗證腳本（`validate_palette.js`，檢查明度帶、彩度下限、相鄰色在色覺辨識障礙模擬下的 ΔE、一般視覺 ΔE 下限、對背景對比）：

| 調色盤 | 模式 | 結果 |
| --- | --- | --- |
| 分類 9 色 | 淺色（背景 `#ffffff`） | 全部 PASS；對比 WARN：`#f47230` 2.88、`#00b894` 2.54、`#f2a600` 2.05、`#ee7fac` 2.54 低於 3:1 |
| 分類 9 色 | 深色 | 全部 PASS（含對比 ≥ 3:1）；最差相鄰 CVD ΔE 10.1（deutan） |
| 收入／支出 | 淺色 | PASS；CVD ΔE 8.7（protan）；支出 `#ec8a7c` 對比 2.47 WARN |
| 收入／支出 | 深色（背景 `#1a1d20`） | 全部 PASS |

對比 WARN 的處理（腳本要求的「補償」）：每張圖都有 HTML 圖例（含文字）、甜甜圈旁的文字排行（名稱＋金額＋百分比）、可切換的「以表格檢視」，因此辨識不依賴色塊本身的對比。

## 文字

- 字體：系統字體堆疊（`system-ui, -apple-system, 'Segoe UI', 'PingFang TC', 'Noto Sans TC', 'Microsoft JhengHei', …`），不下載網路字型。
- 數字一律 `font-variant-numeric: tabular-nums`。

| Token | 大小 / 行高 | 用途 |
| --- | --- | --- |
| display | 30 / 38 | KPI 數字 |
| h1 | 22 / 30 | 頁面標題 |
| h2 | 17 / 24 | 卡片標題 |
| h3 | 15 / 22 | 小節標題 |
| body | 14 / 22 | 內文、表格 |
| small | 13 / 20 | 輔助說明 |
| caption | 12 / 16 | 表頭、標籤 |

字重：400／500／600。

## 間距、圓角、陰影

- 間距：4、8、12、16、20、24、32、40、48、64（`--space-1` … `--space-10`）。
- 圓角：4（標籤）、6（輸入框、按鈕）、10（卡片）、14（對話框）、999（膠囊）。
- 陰影：`--shadow-1`（卡片）、`--shadow-2`（浮層、提示訊息）、`--shadow-3`（對話框）。
- 控制項高度：38px（一般）、32px（小）。

## 版面

- 桌面：側邊欄 236px（可收合為 68px）＋內容最大寬度 1480px、12 欄格線。
- 1024–1279px：表格隱藏「帳戶」欄，帳戶顯示在名稱下方。
- 768–1023px：側邊欄固定收合為圖示列。
- < 768px：無側邊欄，底部導覽（總覽、交易、新增、預算、更多），交易改為依日期分組的列表，對話框改為底部抽屜。

## 元件

`src/components/ui/`：Button（primary／secondary／ghost／danger／dangerGhost，sm／md，loading）、IconButton（必有 `label`）、Field／TextInput／MoneyInput／SelectInput／TextArea（標籤、提示、錯誤訊息以 `aria-describedby` 連結、`aria-invalid`）、Modal、ConfirmDialog（焦點預設在「取消」）、Toaster（含「復原」動作）、Segmented（radiogroup）、Card、Badge／TypeBadge／BudgetLevelBadge、ProgressBar、ColorDot、CategoryIcon、Amount、EmptyState、Skeleton、AnimatedNumber、Logo。

元件狀態：default、hover、active（按下縮放 `--press-scale` 0.97）、focus-visible（2px 外框）、disabled、loading、error。

## 圖示

lucide-react，逐一具名匯入；裝飾性圖示 `aria-hidden="true"`，只有圖示的按鈕一定有文字標籤。
