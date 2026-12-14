# MARGIN 動效規格

原則：動效只用來說明「發生了什麼」（出現、離開、數值改變、狀態切換），不做裝飾；資料永遠先更新，動畫不阻擋操作，也不會讓畫面顯示與實際資料不同步的數字。

## Tokens（`src/styles/tokens.css`）

| Token | 時間 | 用途 |
| --- | --- | --- |
| `--dur-instant` | 0ms | 立即變化 |
| `--dur-fast` | 120ms | hover、按下、顏色變化 |
| `--dur-normal` | 180ms | 對話框離開、側邊欄文字淡出 |
| `--dur-medium` | 240ms | 對話框進入、頁面進入、提示訊息進入、側邊欄寬度 |
| `--dur-slow` | 320ms | 手機底部抽屜、數字滾動 |

| Easing | 值 | 用途 |
| --- | --- | --- |
| `--ease-out` | `cubic-bezier(0.2, 0.8, 0.2, 1)` | 進入 |
| `--ease-in` | `cubic-bezier(0.4, 0, 1, 1)` | 離開 |
| `--ease-in-out` | `cubic-bezier(0.4, 0, 0.2, 1)` | 尺寸變化 |

按下縮放：`--press-scale: 0.97`。

## 使用位置

| 元素 | 動效 |
| --- | --- |
| 頁面切換 | 透明度 0 → 1、上移 6px（`margin-rise-in`，240ms） |
| 對話框 | 背景淡入；對話框淡入＋上移 8px＋由 0.97 放大（240ms）；離開 180ms。元件在離開動畫期間保持掛載，但**一關閉就解除 `inert` 與焦點陷阱**，頁面立刻可操作 |
| 手機對話框 | 由下往上的抽屜（320ms） |
| KPI 數字 | `AnimatedNumber`：舊值 → 新值 320ms（ease-out cubic）。螢幕閱讀器與測試讀取的 `data-value`／文字一律是最終值，動畫中的數字 `aria-hidden` |
| 圖表 | Recharts 進場動畫；減少動態時 `isAnimationActive = false` |
| 按鈕 | hover 背景 120ms；按下縮放 0.97 |
| 側邊欄收合 | 寬度 240ms，文字淡出 180ms |
| 提示訊息（Toast） | 淡入＋上移 8px（240ms）；可手動關閉 |

## 減少動態效果

觸發條件（任一成立）：
1. 作業系統設定 `prefers-reduced-motion: reduce`（App 設定為「跟隨系統」時）。
2. App 設定 → 動態效果 → 減少（`<html data-motion="reduce">`）。

效果：所有 `--dur-*` 變為 0ms、`--press-scale` 變為 1（無縮放、無位移）；`AnimatedNumber` 直接顯示新值；圖表關閉進場動畫；`usePresence` 的離開等待時間變為 0。顏色與透明度的狀態回饋仍然存在（瞬間切換）。

驗證：`e2e/a11y.spec.ts`「減少動態效果：系統偏好 reduce 時動畫時間為 0」以 `reducedMotion: 'reduce'` 模擬並檢查 `--dur-medium` 為 `0ms`。

## 非 token 的時間（例外，已知）

| 位置 | 時間 | 原因 |
| --- | --- | --- |
| `Modal` 的 `usePresence(open, 260)` | 260ms | 最長離開動畫 240ms＋20ms 緩衝，確保動畫結束後才卸載 |
| `ImportDialog` 關閉後重設內容 | 300ms | 等對話框完全離開後才清空預覽，避免離開時內容閃爍 |
| 下載後釋放 Blob URL | 1000ms | 非視覺用途 |

## 狀態同步

- 所有寫入先存進 localStorage，成功後才通知畫面更新；動畫只是把「已經是最新」的值呈現出來。
- 刪除與匯入的「復原」在提示訊息中提供，不以動畫延遲實際刪除。
