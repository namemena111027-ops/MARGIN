# MARGIN · 2026-12-19 介面決策

既有 React、CSS Modules、自有 store、hash 路由、圖表與 v1 帳本沿用。六個頁面都依賴同一套導覽、對話框和表單。這輪的驗收起點是 f1dde85，避免改寫金額及資料結構。

## 研究與決策

- [HIG 入門](https://developer.apple.com/design/human-interface-guidelines/getting-started)、[版面](https://developer.apple.com/design/human-interface-guidelines/layout)、[字體](https://developer.apple.com/design/human-interface-guidelines/typography) 及 [設計入口](https://developer.apple.com/design/)。總覽的四個數字原先權重接近，行動版把比較、按鈕、圖樣擠在同一區。以結餘為閱讀起點，將收、支、儲蓄率分組，保留比較基準。數字使用等寬數字，長值允許換行。
- [材質](https://developer.apple.com/design/human-interface-guidelines/materials)、[色彩](https://developer.apple.com/design/human-interface-guidelines/color)、[深色](https://developer.apple.com/design/human-interface-guidelines/dark-mode)。模糊會干擾密集圖文。借用 Liquid Glass 的分層方式，僅將浮動導覽與工具列做成半透明，內容採實底。使用 CSS 漸進增強，支援減少透明度和高對比。保留使用者既有主題選項。
- [搜尋](https://developer.apple.com/design/human-interface-guidelines/search-fields)、[選單](https://developer.apple.com/design/human-interface-guidelines/menus)、[按鈕](https://developer.apple.com/design/human-interface-guidelines/buttons)、[面板](https://developer.apple.com/design/human-interface-guidelines/sheets)。全域搜尋原先只能按 Enter，交易清單才知道結果。先顯示當月命中與跨月入口，沿用現有交易篩選。原月份沒有直接選取，跨年要連按，加入可查看交易分布的選月面板，保留前後月操作。
- [動效](https://developer.apple.com/design/human-interface-guidelines/motion)、[回饋](https://developer.apple.com/design/human-interface-guidelines/feedback)、[無障礙](https://developer.apple.com/design/human-interface-guidelines/accessibility)。手機原先以背景與邊距切換選項，改用同一指示底板移動，按鍵不變位。保留降低動態偏好、鍵盤焦點及明確狀態。
- [Apple](https://www.apple.com/)、[TV](https://tv.apple.com/)、[Music](https://music.apple.com/) 僅檢視公開網頁的內容、導覽與操作組織。以一個主題和一個主要操作呈現首次使用，保留 MARGIN 原有山谷圖。依[播放影片](https://developer.apple.com/design/human-interface-guidelines/playing-video)的情境，將降低干擾的原則用在閱讀資料，不加入播放器或外部媒體。沒有測量 Apple 網站本身的動畫，也沒有使用 Apple 素材。
- 新錄影重複核對。30 fps 以五倍時間軸、6 fps 依序解碼 1,561 幀，每四像素取樣灰階與上輪同幀相比，各幀平均絕對差的中位數 0.168，最高 0.817 以下（0–255）。檔案不同，時間與畫面足以沿用 REFERENCE_STUDY.md。這是全段數值比對，未逐幀人工重看。
