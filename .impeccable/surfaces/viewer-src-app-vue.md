---
version: 1
slug: "viewer-src-app-vue"
primary_target: "viewer/src/App.vue"
related_targets: ["viewer/index.html"]
---

## Surface

`digua serve` 打開的 viewer（也是 `report.html`），Operate 模式。使用者在同一個螢幕上，在終端機（問 agent）和瀏覽器（看影響圖）之間來回切換；agent 用 `digua query` 查、用 `digua note add` 把結論釘到畫面上，畫面把目前的模式、頁面或 API、選取寫回 `context.json`。

## Direction contract

THESIS: 畫布永遠最大，其餘都收在邊上：左邊一排圖示切換側欄，最底下一條狀態列講清楚「agent 看得到什麼」。不做左右兩大欄夾著畫布的報表殼，也不做在畫面裡聊天的面板。

OWN-WORLD: 沿用現有深色：底 #1c2128、面 #22272e、卡片 #2a3039；分區帶淡色調：前端紫、後端青、資料庫金、外部服務綠；改動橘框、寫入珊瑚紅、選取亮藍 #6cb6ff。選中狀態用淡藍底加完整外框，不用側邊色條。圖示是 16px 單線條 SVG。

STORY: 使用者切回瀏覽器，先看最底下一行就知道剛剛停在哪、agent 有沒有新筆記；點那一行跳回剛才的頁面和卡片；需要時從左邊圖示打開路徑、檔案或筆記，看完收起來，畫布又是全幅。

FIRST VIEWPORT: 頂列 44px：品牌、版本、模式切換（MR 審核／系統架構）、搜尋。左邊 48px 圖示列（路徑、檔案、筆記、畫布，筆記上有未讀數），旁邊 280px 側欄可收起。中間畫布佔滿其餘。底部 28px 狀態列：左邊「agent 看得到：頁面 · 選了哪個方法」，中間連線狀態，右邊最新一則筆記的摘要。簽名互動：點狀態列的「agent 看得到」跳回那個頁面並把畫布移到選取的卡片；點最新筆記打開筆記側欄並移到那張卡。

FORM: 左側圖示列＋底部狀態列，dealt list position 7（THE ROLL 的領頭方向）。seed:e0fce73211e7d560

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Open decisions

- agent 筆記的份量還沒定：先放筆記側欄＋卡片上的筆記數＋狀態列摘要，用過再調。
- 兩個模式仍共用同一個殼；之後若要各自一個殼再議。
