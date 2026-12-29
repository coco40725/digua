---
name: digua viewer
description: 在本機看 MR 影響圖與系統架構的深色工作台：畫布最大，其餘收在邊上，終端機可停靠，agent 可以替你聚焦。
colors:
  bg: "#1c2128"
  surface: "#22272e"
  subtle: "#2d333b"
  card: "#2a3039"
  card-hover: "#323943"
  border: "#373e47"
  border-strong: "#444c56"
  card-edge: "#4b535e"
  card-divider: "#39404a"
  ink-strong: "#e6edf3"
  ink: "#c5d1de"
  text: "#adbac7"
  muted: "#98a4b1"
  faint: "#8592a0"
  disabled: "#6e7985"
  accent: "#6cb6ff"
  accent-soft: "#1f2d42"
  on-accent: "#1c2128"
  upstream: "#c297ff"
  change: "#e59c5c"
  added: "#74b878"
  removed: "#98a4b1"
  write: "#ef8077"
  problem: "#e275ad"
  line: "#768390"
  frontend-bg: "color-mix(in srgb, rgb(130 80 223) 4%, #1c2128)"
  frontend-line: "#5b4a8a"
  frontend-ink: "#c9b3ec"
  backend-bg: "color-mix(in srgb, rgb(57 197 207) 3%, #1c2128)"
  backend-line: "#2f6d73"
  backend-ink: "#8cc4c8"
  database-bg: "color-mix(in srgb, rgb(218 170 63) 4%, #1c2128)"
  database-line: "#7a6230"
  database-ink: "#d9b862"
  external-bg: "color-mix(in srgb, rgb(110 135 200) 4%, #1c2128)"
  external-line: "#4a5878"
  external-ink: "#a3b3d9"
typography:
  title:
    fontFamily: "Segoe UI, Noto Sans TC, PingFang TC, Microsoft JhengHei, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.5
  heading:
    fontFamily: "Segoe UI, Noto Sans TC, PingFang TC, Microsoft JhengHei, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.5
  body:
    fontFamily: "Segoe UI, Noto Sans TC, PingFang TC, Microsoft JhengHei, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: "Segoe UI, Noto Sans TC, PingFang TC, Microsoft JhengHei, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Segoe UI, Noto Sans TC, PingFang TC, Microsoft JhengHei, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.5
  code:
    fontFamily: "ui-monospace, Cascadia Mono, SFMono-Regular, Menlo, Consolas, Noto Sans TC, PingFang TC, Microsoft JhengHei, monospace"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  sm: "4px"
  md: "6px"
  card: "8px"
  lg: "10px"
  region: "12px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "24px"
components:
  top-bar:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    height: "52px"
    padding: "0 16px"
  activity-rail:
    backgroundColor: "{colors.surface}"
    width: "48px"
    padding: "8px 0"
  rail-button:
    backgroundColor: "transparent"
    textColor: "{colors.muted}"
    rounded: "{rounded.card}"
    size: "36px"
  rail-button-hover:
    backgroundColor: "{colors.subtle}"
    textColor: "{colors.ink}"
  rail-button-active:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.accent}"
  side-panel:
    backgroundColor: "{colors.surface}"
    width: "280px"
  status-bar:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.label}"
    height: "30px"
    padding: "0 8px"
  tool-button:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.md}"
    height: "32px"
    padding: "0 12px"
  segmented-active:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
  search-field:
    backgroundColor: "{colors.bg}"
    rounded: "{rounded.md}"
    height: "32px"
    padding: "0 10px"
  card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.text}"
    rounded: "{rounded.card}"
  card-dimmed:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.muted}"
  card-row-selected:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.ink-strong}"
    height: "32px"
  change-pill:
    backgroundColor: "{colors.change}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.sm}"
    padding: "0 6px"
  note-item:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "12px"
---

# Design System: digua viewer

## Overview

**Creative North Star: "拉藤的工作台"**

digua 的畫面是一張深色工作台，中間攤著整張影響圖，其餘東西都靠邊放。上面一條頂列放品牌、版本、模式切換和搜尋；左邊一排圖示切換側欄；最底下一條狀態列講「agent 現在看得到什麼」。側欄打開看完就收起來，畫布回到全幅。終端機是一塊可停靠的面板，裡面跑的是真的 `claude`，使用者自己決定靠右或靠下，收起來畫布就回到全幅。不做左右兩大欄夾住畫布的報表殼，也不自己刻聊天介面。

畫面很密，但層次靠明度一階一階往上疊：底比面暗，面比卡片暗，卡片 hover 再亮一階。顏色只用來講事實：分區用很淡的色調分開前端、後端、資料庫和外部服務；改動、新增、刪除、寫入、選取各有一個固定顏色，不拿來裝飾。整份 viewer 內嵌成單一 HTML，不能從網路載入字型或任何資源，所以字體一律用系統字。

**Key Characteristics:**
- 畫布佔滿頂列、圖示列、側欄、狀態列以外的所有空間。
- 深色明度階梯：`bg` → `surface` → `card` → `card-hover`。
- 分區色調只有 3–4% 的濃度，靠邊框線和標題色分辨區域。
- 選取一律是淡藍底加完整外框。
- 按鈕上的圖示是 16 單位 viewBox 的單線條 SVG；卡片和列的種類直接寫英文小寫字（`class`、`interface`、`namespace`、`method`、`function`、`field`），不用圖示。
- 動態只用在定位與狀態，系統要求減少動態時全部關掉。

## Colors

一組冷灰深色中性色，加上幾個意思固定、不能挪用的語意色。

### Primary
- **選取亮藍**（`accent`）：選取、焦點環、目前所在的圖示、往下追的呼叫邊、連結文字、未讀數徽章。整個畫面上「你在這裡」只用這個顏色。
- **選取淡藍底**（`accent-soft`）：選取狀態和啟用中的圖示按鈕的底色，永遠跟亮藍外框一起出現。
- **藍底上的字**（`on-accent`）：亮藍、橘、綠、灰實心小標籤上的深色字。

### Secondary
- **上游紫**（`upstream`）：往上追（誰呼叫它）的呼叫邊。下游用亮藍，上游用這個紫，兩個方向不混。

### Tertiary
- **改動橘**（`change`）：被 MR 改到的卡片外框（80% 濃度）、改動列的底色（10%）、「修改」實心標籤；離線狀態的文字和圓點也用這個橘。
- **新增綠**（`added`）：新增的卡片與列、「新增」標籤，以及狀態列上「已連線」的圓點。
- **刪除灰**（`removed`）：刪除的卡片與列、刪除線文字。刻意跟 `muted` 同值，刪除的東西就是退到背景。
- **寫入珊瑚紅**（`write`）：寫入資料表的列文字。PRODUCT.md 說寫入比讀取重要，這個顏色只給寫入。
- **問題粉**（`problem`）：相依地圖上方向出錯的地方：循環相依、違反專案自己的邊界規則（dependency-cruiser），以及規則設定檔讀不出來。只給「架構規則被打破」用，不拿來標改動或寫入。在 `card` 底上對比 4.67:1，當實心底時配 `on-accent` 深色字。

### Region tints
四個分區各有三個值：底色（品牌色以 3–4% 混進 `bg`）、邊框線、標題與種類文字色。
- **前端紫**（`frontend-bg` / `frontend-line` / `frontend-ink`）
- **後端青**（`backend-bg` / `backend-line` / `backend-ink`）
- **資料庫金**（`database-bg` / `database-line` / `database-ink`）：資料表之間的外鍵與結構連線也用 `database-line`。
- **外部服務藍灰**（`external-bg` / `external-line` / `external-ink`）：程式裡是偏藍的灰（rgb 110 135 200），不是綠色。

### Neutral
- **底**（`bg`）：畫布、程式碼區塊、搜尋框內部。
- **面**（`surface`）：頂列、圖示列、側欄、狀態列、淡化的卡片。
- **淺面**（`subtle`）：分段切換的軌道、圖示按鈕 hover。
- **卡片**（`card`）與 **卡片 hover**（`card-hover`）：畫布上的卡片、筆記，以及卡片內的列 hover。
- **邊框**（`border`、`border-strong`、`card-edge`、`card-divider`）：殼層分隔線、按鈕與輸入框框線、卡片外框、卡片內分隔線。
- **文字階梯**（`ink-strong` → `ink` → `text` → `muted` → `faint` → `disabled`）：選取中的標題、一般標題與內文、卡片內文、說明、次要資訊、行號。
- **連線灰**（`line`）：一般呼叫邊。

### Named Rules
**The Meaning-Only Color Rule.** 語意色只表示一件事：橘是改動、綠是新增、灰是刪除、珊瑚紅是寫入、粉是相依方向出錯、亮藍是選取與往下追、紫是往上追。不拿它們做裝飾或品牌色。

**The Whisper Tint Rule.** 分區底色只混 3–4% 的色相進 `bg`，區域靠邊框線和標題色分辨，不靠大面積色塊。

## Typography

**Body Font:** 系統 UI 無襯線字（Segoe UI，中文走 Noto Sans TC／PingFang TC／Microsoft JhengHei，最後 system-ui）
**Mono Font:** ui-monospace（Cascadia Mono、SFMono-Regular、Menlo、Consolas，中文同上）

**Character:** 只有一套系統無襯線字，層次靠字重 400／500／600 和 13–18px 之間的小級距。等寬字只給程式碼名稱、路由、表名和 commit id。

### Hierarchy
- **Title**（600，16px）：頂列的產品名、卡片標題、第一層分區標題。
- **Heading**（600，15px）：分區標題。側欄標題用 14px／600／`ink-strong`。
- **Body**（400，15px，行高 1.5）：全域預設字級。
- **Body small**（400，14px）：卡片內的列、筆記內文（行高 1.55）、側欄內容。
- **Label**（500，13px）：卡片種類標籤、說明文字、狀態列。最小只到 11–12px，限徽章、`indirect` 標籤和方法簽章。
- **Code**（400，13px，`.code`）：程式碼名稱以等寬字顯示時，字重固定 400，不加粗。

`--text-lg`（18px）有定義，但目前畫面沒有用到。檢核頁右邊的內容是用來讀的，字比其他畫面大一級（左邊的項目清單照側欄的字級，不放大）：標題 20px、內文 16px、說明 15px、程式碼和路徑 14px（`checks-pane.css` 在 `.check-detail` 改 `--text-xs`、`--text-sm`、`--code-size`）。

### Named Rules
**The Mono-Is-Data Rule.** 等寬字只用在程式碼、路由、表名和 id；介面文字、標題、按鈕一律用系統無襯線字。

**The No-Network Font Rule.** 不載入網路字型。單一 HTML 要能離線打開，字體只能用系統字。

## Layout

殼層是固定的四條邊加一塊畫布：

- **頂列**（52px，`--bar-height`）：品牌、版本（base → head）、模式切換（MR 審核／系統架構）、搜尋、工具按鈕。
- **圖示列**（68px 寬）：分兩組，中間 1px `border` 線。上面是地圖的側欄（系統架構照導覽、路徑、檔案，審 MR 照路徑、檔案、導覽），下面是另外的畫面（資料庫、檢核；審 MR 沒有檢核），最底下是終端機。點下面那組，側欄和主畫面一起換；點上面那組就回到地圖（arc42 9.149）。
- **側欄**（280px 寬，可收起）：40px 標題列加內容；收起後畫布直接補滿。
- **畫布**：佔滿其餘空間。系統架構只有一張相依地圖，一路點下去到局部圖；畫布標題列右邊是「找檔案、類別或成員」和局部圖的並排／分頁切換。
- **終端機面板**（可停靠、可收起）：裡面跑真的終端機（`claude` 或 shell），不是自己刻的聊天介面。使用者決定靠右或靠下，可以拖曳調整尺寸，位置和尺寸會記住。第一次打開預設展開、靠右。開關放在圖示列最下面，快捷鍵 `` Ctrl+` ``。40px 標題列（`surface` 底）：「終端機」、等寬字的指令、狀態（綠點執行中，橘字連線中或重連中，灰點已結束並寫出結束碼）、結束後的重新啟動、靠右／靠下的分段切換、收起；內容區用 `bg` 底，xterm 的配色從同一組 CSS 變數來。一直連不上時標題列下面多一行提示，請使用者重新載入頁面。重新整理頁面要接回原本的工作階段。直接打開的 `report.html` 沒有這塊面板。
- **狀態列**（30px 高）：左邊「agent 看得到：頁面 · 選了哪個方法」，中間連線狀態（綠點已連線、橘字離線），右邊最新一則筆記摘要，最寬 44%；有未讀時標籤轉成亮藍粗體。左右兩段都是按鈕，點了會跳回那個頁面或打開筆記並移到那張卡。

間距用 `--space-1` 到 `--space-5`（4／8／12／16／24px）。卡片標頭固定 76px，列高固定 32px，卡片左右內距 14px；這些固定高度是 ELK 排版算座標用的，改了就要一起改排版。

**The Wheel-Follows-Pointer Rule.** 滾輪做什麼看滑鼠指在哪：指在圖上是縮放，指在側欄、清單、詳情、圖例這些有自己捲軸的地方是捲動。報告畫面整頁固定一個視窗高，不能有整頁的捲軸；圖縮放到底、清單捲到底時，滾輪就停住，不會換成捲別的東西。會捲動的區塊裡放 `sr-only` 文字時，外層要有 `position: relative`，不然會把整頁撐高。

**The Canvas-Is-Largest Rule.** 新面板要收在圖示列後面，或做成可收起的側欄、可收起的停靠面板；收起時畫布一定回到全幅。唯一可以停靠在畫布旁的是終端機面板。

**Agent 聚焦。** agent 寫 `focus.json`，畫面直接打開既有的局部圖：起點就是局部圖的追蹤起點（Trace start 樣式），局部圖畫出 focus 列出的上下游類別、資料表和外部服務（可以超過一層），以及它們之間的線，無關的不畫；版面、卡片、線都跟使用者自己點出來的局部圖一樣。不另開模式、不另存圖，也不播放一步步點選的過程。局部圖標題列下面多一條聚焦列：左邊是聚焦標籤「agent 聚焦：名稱」，右邊是顯示全部。聚焦一到、按顯示全部、使用者自己改起點，都是瀏覽器歷史的一步，用瀏覽器的上一頁、下一頁來回，畫面上不另外放上一步、下一步。聚焦中有對不到的目標、走不到入口的起點或被截斷時，標籤旁邊用改動橘的小字寫出來。按了顯示全部之後，聚焦列的標籤換成淡色的「已離開 agent 聚焦」。狀態列寫目前的聚焦名稱；離開之後變成「回到 agent 聚焦」的按鈕；`focus.json` 讀不懂或一張卡都對不到時，狀態列用改動橘寫出來，畫面不動。

## Elevation & Depth

以明度階梯為主，陰影為輔。陰影全部是往下偏移、柔和、中性黑（`--shadow`，rgba(0, 0, 0, 0.28)），沒有彩色光暈。

### Shadow Vocabulary
- **Resting card**（`box-shadow: 0 1px 3px var(--shadow)`）：畫布上的卡片。淡化的卡片拿掉陰影。
- **Raised control**（`box-shadow: 0 1px 2px var(--shadow)`）：分段切換中被選的那一格。
- **Floating panel**（`box-shadow: 0 8px 24px var(--shadow)`）：浮在畫布上的面板卡、彈出層。
- **Trace start**（`box-shadow: 0 0 0 2px var(--accent), 0 6px 18px var(--shadow)`）：追蹤起點的卡片，2px 亮藍外環加一層浮起陰影。

### Named Rules
**The Neutral Shadow Rule.** 陰影只用中性黑。亮藍只能以實線外框或外環出現，不能做成模糊光暈。

## Shapes

小圓角、細框線。控制項 4–6px，卡片、筆記、圖示按鈕 8px，第二層分區 10px，最外層分區 12px。框線一律 1px；虛線框表示「介面」卡片或資料表的分組框。第一層分區只留左邊 1px 線、圓角歸零，表示巢狀；這是結構線，不是選取記號。

## Components

### Buttons
- **Tool button：** 32px 高、6px 圓角、`border-strong` 框、`surface` 底；hover 時框線轉亮藍、字轉 `ink`。只放圖示時是 32px 正方形。
- **Activity rail button：** 60×48px、8px 圓角，18px 圖示下面一行 12px 文字，間距 4px。平常透明底、`muted` 字；hover 換 `subtle` 底；現在的畫面用亮藍 45% 框、`accent-soft` 底、亮藍字，側欄收起來也一樣標。檢核右上角掛數字，寫有幾項要注意，用 `change`；沒有要注意的就不掛。
- **Status bar button：** 24px 高、透明，hover 才出現 `border-strong` 框和 `subtle` 底。
- **Focus：** 全域 `:focus-visible` 是 2px 亮藍外框，偏移 2px（殼層按鈕偏移 1px）。
- **Transition：** 按鈕的底色、框線、文字色以 0.15s ease 變化。

### Chips
- **Change pill：** 修改／新增／刪除的實心小標籤，4px 圓角、左右 6px、`on-accent` 深色字，底色分別是 `change`、`added`、`removed`。
- **Count badge：** 圖示列檢核的數字，底色是 `change` 22%、字是 `change`、11px／600、等寬數字。
- **Outline tag：** `indirect` 這類說明標籤，`border-strong` 框、`muted` 字、12px。
- **Agent focus chip：** 局部圖聚焦列上的「agent 聚焦：名稱」，4px 圓角、亮藍 45% 框、`accent-soft` 底、`ink-strong` 字、12px／600。旁邊的顯示全部是 28px 高的文字 tool button，靠右。

### Cards / Containers
- **Corner Style：** 8px。
- **Background：** `card`；淡化時退成 `surface` 並拿掉陰影。
- **Border：** 平常 `card-edge`；被改到時換成改動橘、新增綠或刪除灰（80% 濃度）；介面卡片用虛線。
- **Structure：** 76px 標頭（18px 種類列、24px 標題列、18px 說明列，上下各留 8px），下面是 32px 的成員列，`card-divider` 分隔。
- **Step toggle：** 路線卡收起中間步驟時，種類列左邊只放種類字，右邊放 12px 亮藍文字按鈕「展開 3 步」加向下箭頭，展開後換成「收合」加向上箭頭；整個標頭都能點，hover 時字轉 `ink-strong`。說明列只寫所屬類別，不混進步數或操作提示。
- **Row states：** hover 換 `card-hover`；改動列以語意色 10–11% 鋪底；選取是 `accent-soft` 底加 1px 亮藍外框（向內 1px）；追蹤起點是亮藍 22% 底加實心亮藍外框。

### Inputs / Fields
- **Search：** 32px 高、6px 圓角、`border-strong` 框、`bg` 底，裡面的輸入框無框。
- **Focus：** 用 `:focus-within` 把外框換成亮藍。

### Navigation
- **Mode switch：** `subtle` 軌道、3px 內距、8px 圓角；被選的那一格換 `surface` 底、`ink` 字、500 字重、Raised control 陰影，計數字轉亮藍。
- **Activity rail：** 見 Buttons。圖示列與側欄成對出現，同一個圖示再點一次收起側欄。換畫面只在圖示列；畫布上方的分頁只在局部圖選「分頁」時出現，只放相依地圖和局部圖。
- **只有一種麵包屑。** 「›」分隔、可以點回去的一排字，只用在相依地圖的路徑面板（見 Dependency map）。其他「看起來像路徑」的東西不能長得像它：詳情面板的檔案路徑用等寬字、`/` 分隔（`frontend/src/composables/useLogMarks.ts`），每段都不能點，旁邊只有複製鈕；局部圖的起點寫成「在哪一層」的一句話。返回上一個畫面交給瀏覽器的上一頁（9.94 每換一層推一筆歷史），畫面上不另做返回按鈕。

### Region frame
分區是畫布上的大框：12px 圓角、`*-line` 75% 濃度的 1px 框、`*-bg` 底，標題用 `*-ink` 15px／600。第二層分區以 `*-line` 9% 鋪底、10px 圓角；資料表分組框用虛線、7% 鋪底。

### Edges
連線視覺收斂成三種核心語意：呼叫／讀取（含方法呼叫、前端打 API、外部服務、讀取資料表、元件繪製）用 1.5px `line` 實線；實作／參考（含介面實作與覆寫、引用值、DbSet 對應）用 1.5px `line` `5 4` 虛線；寫入用 2.5px `write` 珊瑚紅實線（外鍵與結構維持 1.25px `3 4` `database-line` 虛線）。選中的連線加粗 1px 並加上流動動態，非寫入線依方向上色（往下追用亮藍、往上追用紫），寫入線維持珊瑚紅。

### Dependency map
系統架構的第一層。一個專案（前端是 `src` 底下第一層資料夾）一張卡，前端、後端各放一個分區框，左右並排（前端在左），框裡照 core 算好的 rank 由上往下排：上面的卡用到下面的卡，同一列超過六張就折行。測試和前端根目錄的檔案不畫成卡。外部群組（資料庫、外部 HTTP、各家服務）固定排在兩框下面。
- **分區框**：跟 Region frame 一樣：12px 圓角、`*-line` 75% 的 1px 框、`*-bg` 底，左上角 15px／600 `*-ink` 寫「前端」「後端」。框不能點。
- **單元卡**：232×84px、8px 圓角、`card` 底、`card-edge` 框。上排是 11px 等寬小寫種類字（`project`、`package`、`namespace`、`folder`、`class`、`file`），顏色用該分區的 `*-ink`；右邊可能有「第 N 層」outline tag。中間 16px／600 名稱，放不下時在駝峰、`.`、`/`、`_`、`-` 的地方折行，整層的卡一起加高（`unit-card-text.ts` 照估的行數算），不截斷；可以往下一層或開局部圖的卡片右側有一顆 26×26px 的方形按鈕（`surface` 底、`border-strong` 框，點了進入下一層或開局部圖；展開的單元是 chevron、類別是箭頭）。下排 13px `faint` 寫類別數或檔案數，放不下也折行。整張卡可點擊，hover 換 `card-hover` 並暫時亮起相關連線，點擊則固定亮起（`accent` 實線框加一圈 1px `accent`，`aria-pressed`），再點一次或點畫布空白處取消。展開的一層裡（最上層不變），資料夾卡的名稱後面加 `/`（`hooks/`），跟長條裡外面同名的單元分得開；檔案數下面多一行 11px 等寬 `muted` 字寫各種卡的張數（`10 component · 8 hook · 1 function`），多的在前面，放不下就在空白處折行、整層的卡跟著加高，一層裡只要有一張卡有這一行，整層的卡都多留 16px 高。底下藏著循環的卡（core 的 `nested_cycles`），上排種類字的右邊多一個問題粉虛線框的小標籤「內部有循環 N」，12px 字、4px 圓角、不鋪底；數字只照抄 core，畫面不自己數。
- **跟這一層其他單元沒有線的卡**：core 標成 `isolated` 的卡（只連到這一層外面，或完全沒有線）不排進上下層，收在分區框裡的一格：1px `card-edge` 虛線框、10px 圓角、不鋪底，左上角 12px／500 `muted` 字寫「跟這一層其他單元沒有直接相連」。後端放在排好的卡右邊、前端放左邊，隔 72px，跟第一列頂端對齊；框內距 14px、標題區 40px，卡片上下左右隔 16px，一欄最多 6 張。卡片跟一般的卡一樣（可以點、有外面標籤、會變亮）。一層全部都是這種卡時照一般的排法，不收成一格。
- **循環**：同一個循環的卡排在一起，外面一個 1px 問題粉虛線框、10px 圓角、不鋪底；框的左上角 13px／500 問題粉字寫「循環 N：幾個單元互相用到」，停在上面看成員名字，標題下面不再多寫解法，要拿掉哪幾格看矩陣。卡片離框頂 72px。循環裡的卡片下排先寫「被 N 個用到 · 用到 M 個」再寫檔案數，不會因為循環裡的線收進矩陣就看起來沒人用。卡片本身不再加問題粉外框或 tag。框裡的線不畫，改成卡片旁邊的相依矩陣（見下一條）。
- **循環的相依矩陣**：跟第一行卡片頂端對齊，前端放卡片左邊、後端放右邊（遠離另一區的那側），中間隔 32px。外框跟單元卡一樣（`card` 底、`card-edge` 框、8px 圓角、Resting card 陰影），內距 8px。最上面一塊至少兩行高的 12px／500 `muted` 說明列，固定寫「列用到欄」和「共同前綴：…」，字多就照行數加高，不截斷，不跟著滑鼠換字。列和欄照 core 的 `order` 排（卡片也照這個順序擺），解開循環的格子都落在對角線左下方。列頭寬度照最長的名字算（至少 120px；超過 220px 就折成兩行，兩行還放不下就再放寬到放得下）：`faint` 編號加 12px／500 `text` 名字；大部分名字共用的開頭（不分大小寫）拿掉、寫在說明列，副檔名用 `faint` 小一號字放在後面；名字在駝峰、`.`、`/`、`_`、`-` 的地方折行，最多兩行，不從字中間切開，也不截斷；欄頭只寫 `faint` 編號。格子 34px 正方，`card-divider` 1px 格線，數字 11px、系統字、等寬數字（`tabular-nums`），不用等寬字型。有線的格子：問題粉 22% 混進 `card`，`ink-strong` 數字；違反分層：問題粉實心底、`on-accent` 600 字；core 算出解開循環要拿掉的格子：往內縮 4px 的 2px 問題粉虛線框、600 字（違反分層的格子虛線改用 `on-accent`），tooltip 多列每一處引用的路徑、行號、關係和兩端，螢幕閱讀器多念「解開循環要拿掉這一格」；對角線：`surface` 底、空白；沒線：`card` 底。停在卡片上，它那一列和那一欄變亮（空格 `ink` 10%，有線的格子問題粉 42%），列頭和欄頭轉 `ink-strong`；停在格子上或用 Tab 移到有數字的格子，那一格加 2px `ink-strong` 內框，兩端的卡片變亮。點一下有數字的格子（或 Tab 過去按 Enter），右下角的引用細節寫兩端、引用數和各種引用；原生 tooltip 寫一樣的東西，只是附帶。是一張真的 `<table>`，有 `caption`、`scope` 的表頭。**已在局部圖打開的類別**：選取樣式（`accent-soft` 底加亮藍完整外框）。
- **定位到的卡**：從搜尋、選取清單、筆記、狀態列定位過來的那張卡（單元卡或外部群組），加一圈 3px 亮藍 `accent` 外框、離卡片 3px，畫面平移到它身上、縮放 100%。換到別一層就消失。
- **這一層外面**：最上層照舊畫成卡和線。展開某一層之後，外面的單元、資料庫和外部服務不畫成卡，也不畫到它們的線，收成兩條長條：上面一條「用到這一層的」，下面一條「這一層用到的」（資料庫、外部服務也在這條）。長條是 1px `card-edge` 虛線框、`surface` 底、10px 圓角，左上角 12px／500 `muted` 標題，後面接 `faint` 400 的說明，直接寫出數字的意思和怎麼點，大部分名字共用開頭時再寫「卡上的名字省略開頭的 Ims.」（只寫在第一條）。項目照連到幾張卡由多到少排，一樣多照名字。每一項是 30px 高的虛線框，`card` 底；左邊是名字按鈕（13px／500 `ink` 名字，後面 12px `faint` 數字，是它連到這一層的幾個單元），點一下標出它連到的卡和卡上的同名名字，再點一次取消，被標住的項目換 `accent` 實線框加一圈 1px `accent`（`aria-pressed`）；能打開的項目右邊隔一條 `card-edge` 細線多一顆 28px 的箭頭按鈕：單元進它那一層或開局部圖，資料庫打開資料表結構。資料庫、外部服務用 `database-*`、`external-*` 的底、框、字。停在項目上或用 Tab 移過去也會暫時標出，放開回到點住的那一項。
- **卡上的外面名字**：展開的一層裡，每張卡下排後面隔一條 1px `card-divider` 線，用純文字寫外面的名字：向上箭頭那行是外面用到它的單元，向下箭頭那行是它用到的外面單元。12px 介面字型、`text` 色、18px 行高、名字之間空 9px，不加框，順序跟長條一樣，所以同一組名字在不同卡上排成一樣的樣子；長條說省略的開頭在卡上拿掉（剩不到 3 個字的留全名）。一個方向最多兩行，放不下時後面接一顆按鈕「還有 3 個」（`border-strong` 框、`surface` 底、`accent` 字、500），點下去或按 Enter、空白鍵，這張卡往下長出全部名字，最後一行是「收起」；展開的卡疊在下面的東西上面、加大一點陰影，其他卡和線都不動。一層的卡高照收起來的樣子算（每個方向最多兩行），名字多的卡不會讓每張卡都變高。名字不截斷、不加刪節號，真的比一行還長就在字裡折行。違反分層的名字用問題粉。長條的項目被停住或點住時，卡上的同名名字鋪一層 `ink` 16%、字換 `ink-strong`（違反分層的鋪問題粉 22%）；停在卡上，長條裡跟它有關的項目變亮。螢幕閱讀器從卡片的 `aria-describedby` 念出全部名字和引用數。每個名字是一顆不加框的按鈕，點一下在右下角的引用細節寫出它的引用數，`title` 只是附帶。名字的寬度用瀏覽器實際量的（canvas `measureText`，字型照 `--font-ui`），不是估的。長條的名字被點住時，長條標題後面的說明換成這一項的引用數（「Ims.Service 用到這一層的 9 個單元，共 247 筆引用」）。
- **路徑面板（畫面上唯一的麵包屑）**：系統架構的畫布區最上面一條橫條，跨過相依地圖和局部圖整個寬度，並排、分頁或只有地圖時都在同一個位置，不浮在圖上，不會被分割擠窄，也不會蓋住長條的第一項。`surface` 底、下緣 1px `border`，不加圓角和陰影。第一行是「相依地圖 › 專案 › namespace」，前面幾段是亮藍文字按鈕，最後一段是 `ink-strong` 粗體；名字在駝峰、`.`、`/` 的地方折行，不截斷；右邊是「圖／矩陣」，放不下就換到下一行。第二行 13px `faint`：循環數、違反分層的線數（問題粉）、最上層沒畫的測試和根目錄檔案數，以及分層設定的狀態（沒有設定檔、照哪個檔檢查、哪幾層對不到；讀不懂時用問題粉）。
- **局部圖的起點在哪**：局部圖不是相依地圖的下一層，所以不接在麵包屑後面。局部圖標題列的說明下面，每個起點一行 12px `muted`：「useLogMarks.ts：在 composables」，名字 `text` 500，位置是亮藍文字按鈕，寫出從最上層到那一層的每一段（「components › editor」），列在最上層的寫「相依地圖」。點位置，左邊的相依地圖換到那一層、把卡標出來；分頁模式先切回地圖分頁。相依地圖上沒列的起點（例如測試）只寫「相依地圖上沒有列這張卡」。勾選路線和 agent 聚焦的局部圖不列。
- **圖／探索／矩陣切換**：路徑面板第一行的右邊，展開的一層才有，樣式同 Mode switch（`subtle` 軌道、被選的那格 `surface` 底）。一層有 25 個以上單元時預設是「探索」，探索畫面最上方用 `accent-soft` 底的說明列寫出單元數和門檻，旁邊一顆「改看整張圖」；自己切過去的不顯示（arc42 9.126）。「圖」和「矩陣」都可手動切換。
- **一層的相依探索（大層預設）**：大資料夾（如 37～221 個類別／檔案）不一次畫出整層所有連線，也不強迫對照編號查矩陣。最上方在有循環時固定顯示問題粉虛線「循環相依」區塊，直接列出各循環成員（點擊即聚焦）與 core 算好的建議切斷邊（點擊看引用細節與行號）。單元清單收進畫面最左側單一 `LeftPanel` 的「本層導覽」分頁（依 core 的 `rank` 分層列出所有單元、孤立單元收在最後，附搜尋框與快篩標籤，在圖／矩陣模式下點擊也能定位卡片），右側主畫布保留完整寬度畫三欄聚焦舞台（左欄「上游」紫線箭頭指進焦點、中欄焦點卡片與打開按鈕、右欄「下游」藍線箭頭從焦點指出，循環／違規／建議拿掉用問題粉，外部與資料庫用虛線），點右側或左側內部卡片直接把焦點切過去並更新網址 `card` 參數（可用瀏覽器上一頁／下一頁來回切換），點外部卡片按鈕打開對應層或資料表結構。
- **一層的相依矩陣**：畫成矩陣時，畫布換成可以捲動的表，路徑面板改成停在左上、不再浮著。表上面一行說明列：粗體「列用到欄」、`muted` 的「共同前綴：…」，不跟著滑鼠換字；完整名字和引用數在 `title`。外框跟單元卡一樣（`card` 底、`card-edge` 框、8px 圓角）。列和欄照 core 的 `order` 排，這一層外面用到它的接在列的最後、它用到的外面單元和資料庫接在欄的最後，用 `line` 色 1px 虛線隔開，外面的用字母編號。格子 24px 寬，列高 22px（有名字要折兩行時 34px），`card-divider` 格線；欄頭只寫 10px `faint` 編號，列頭跟循環矩陣一樣拿掉共同前綴、副檔名變淡、最多兩行，寬 140 到 300px。欄頭、列頭黏在上面和左邊。格子寫引用數（超過 99 寫 99+），10px 等寬數字：一般 `ink` 18% 混進 `card`；碰到外面的 `line` 22%；循環裡問題粉 22%；解開循環要拿掉的再加 2px 問題粉虛線框；違反分層問題粉實心、`on-accent` 字；對角線 `surface`。停在格子上，那一列、那一欄鋪一層 `ink` 9%，列頭、欄頭轉 `ink-strong`；定位到的卡那一列加 2px `accent` 框。格子可以用 Tab 進去、方向鍵在有線的格子之間移動，點下去或按 Enter 在右下角開引用細節（Floating panel：兩端、引用數、各種引用、循環和違反的說明，要拿掉的格子列出引用位置，下面兩顆按鈕打開兩端）。點列頭或欄號跟點卡片一樣。
- **外部群組卡**：虛線框，資料庫用 `database-*`、其他用 `external-*` 的底、框、種類字。點擊卡片同樣固定亮起相關連線。服務群組下排寫服務數和每一個服務的名字，放不下就折行、卡片加高；資料庫群組寫表數、前兩張表和「還有 N 張，點開看全部」，右側同樣有按鈕打開資料表結構。
- **線**：走卡片之間的空隙，畫成 12px 圓角的折線，不從任何一張卡底下穿過去，也不壓到分區框和循環框的標題。每條線都畫，跳層的線和循環裡的線也一樣，不收起來。區內的箭頭從終點卡的頂邊往下進去；跨區的線（前端打後端）從終點面向另一區的那一側水平進去，同一張卡的跨區線合成一條、只有一個箭頭。起點在卡片哪一邊照方向決定（往下從底邊出，往上從頂邊出，跨區而且旁邊沒有別張卡時從面向另一區的那一側出），出口沿邊自由挑，上下對齊的兩張卡之間就是一條直線。連到同一張卡同一邊的線合成一個入口，在空隙裡先併成一條再進去。從同一張卡同一邊出去、要轉彎的線也共用一個出口，到第一個轉彎前疊成一條再分開（直直往下連到正下方那張卡的線不算），疊在一起的段維持原本線寬、不另外蓋粗線。不同終點的線擠在同一條空隙時各自錯開 6px，進終點前至少留 10px 直線給箭頭。同一個循環裡的線不畫成線，放進循環的相依矩陣；進出循環的線照樣畫。外部群組排在用到它的那一區下面，數量是單數時整排往右挪半張卡，讓中間那一疊卡的兩側空隙正好落在外部群組卡上。分區框的標題列高 80px。一般 1.5px `line` 實線；連到外部群組 `5 4` 虛線；違反分層 2.5px 問題粉實線。線上不寫數字；點一下線（兩側各 7px 的透明區，或 Tab 過去按 Enter），右下角的引用細節寫引用數、關係種類和違反、循環的說明，滑鼠停在線上的原生 tooltip 只是附帶。hover、鍵盤停在或點住一張卡時，它的線加粗 1px、依方向上色（連進來用紫、連出去用亮藍，違反分層維持問題粉）並以共用流動動態往箭頭方向流動、蓋在其他線上面，其他線退到 4%，跟它有線的卡（包括循環裡的）變亮，無關的卡片退到 25%。

### Note item
agent 寫的筆記：`card` 底、`border` 框、8px 圓角、12px 內距。上面是亮藍的目標連結（等寬字、13px），中間是 14px 內文，最下面是 13px `faint` 的時間。

### Motion
- **Locate flash：** 跳到一張卡時，3px 亮藍外框從偏移 6px 收到 1px，1.6s ease-out 淡掉；外框是往卡片收攏，不是向外擴散。
- **Select pulse：** 剛選中的卡片外框從偏移 12px 收到 1px，1.2s 跑一次。
- **Focus pane：** 從右側滑入 40px，0.22s。
- **Animated edge：** 虛線以 32s 一圈緩慢流動。
- **Reduced motion：** `prefers-reduced-motion: reduce` 時，全域把 transition 和 animation 時間歸零，連線流動與滑入也各自關掉。

## Do's and Don'ts

顏色、字型、網路資源、拿文字當圖示、按鈕圖示的 viewBox、陰影、單邊色條、分區濃度、減少動態、文字截斷、只有滑鼠停才有的反應這幾條由 `viewer/src/test/designRules.test.ts` 擋（arc42 9.85、9.107），其他的靠 review。

### Do:
- **Do** 選取時用 `accent-soft` 底加完整一圈亮藍外框。
- **Do** 相依方向出錯（循環、違反分層）一律用問題粉，其他問題不要借用它。
- **Do** 把新的語意狀態對應到現有語意色之一；真的需要新顏色，先加進 `theme.css`，同時更新 `layout/theme-tokens.ts`。
- **Do** 卡片、方法列、群組框的種類寫成 11px 等寬小寫英文字（`class`、`interface`、`namespace`、`project`、`folder`、`file`、`page`、`table`、`column`、`external`、`method`、`function`、`component`、`hook`、`field`、`query`、`dbset`），方法列的種類字固定 60px 寬，名字才對得齊；旁邊不再重複寫「類別」「後端」這類中文。
- **Do** 按鈕上的圖示用 16 單位 viewBox 的單線條 SVG：`fill: none`、`stroke: currentColor`、線寬 1.3–1.5、圓頭圓角。
- **Do** 程式碼名稱、路由、表名、commit id 用 `--font-code`，字重 400。
- **Do** 每個新動態都要在 `prefers-reduced-motion: reduce` 下關掉。
- **Do** 狀態列講事實：agent 看得到的頁面與選取、連線狀態、最新筆記，不寫評語。
- **Do** 字放不下時先找原因：拿掉重複的部分（局部圖的框名寫「eform/productionRecord › pages/recordPage」，不再把專案路徑寫兩次）、共同開頭只寫一次、在駝峰和 `.`、`/`、`_`、`-` 的地方折行（`BreakableText.vue`）、給它需要的寬度或高度。清單真的太長，用寫明數量、點得開的按鈕「還有 3 個」。
- **Do** 滑鼠停上去才看得到的東西，點一下或用鍵盤移過去也要看得到：點一下標出同樣的東西，或打開引用細節、圖例、`DetailToggle.vue` 這種點了才展開的說明。hover 可以留著當加速，`title` 只能是附帶。

### Don't:
- **Don't** 用單邊色條表示選取或目前位置。
- **Don't** 用彩色光暈或模糊的亮藍陰影；陰影只用 `--shadow`。
- **Don't** 載入網路字型、CDN 或外部圖示套件。
- **Don't** 用文字符號或 emoji 當圖示。
- **Don't** 把分區底色調濃到 4% 以上，也不要拿語意色鋪大面積。
- **Don't** 在畫布兩側加常駐面板（可收起的終端機面板除外），或自己刻聊天介面。
- **Don't** 用刪節號把字切掉：不用 `text-overflow: ellipsis`、`line-clamp`，不在同一條規則裡用 `overflow: hidden` 加 `white-space: nowrap`，也不在程式裡切短字串補「…」。翻譯字串的「…」只表示「進行中」或輸入提示。
- **Don't** 把需要的資訊只放在 hover 或 `title`：平板沒有滑鼠可以停。有 `@mouseenter`、`@mouseover`、`@mousemove` 的元素，同一個元素也要有 `@click` 或 `@focus`／`@focusin`；`:hover` 才顯示的東西，同一條規則也要有選取或 focus 的選擇器。
