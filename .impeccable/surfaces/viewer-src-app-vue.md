---
version: 1
slug: "viewer-src-app-vue"
primary_target: "viewer/src/App.vue"
related_targets: ["viewer/index.html"]
---

## Surface

`report.html`（viewer/），Operate 模式。讀者是從 MR comment 點進來、兩分鐘內要知道影響範圍的 reviewer，和往下追呼叫鏈的 MR 作者。

## Direction contract

THESIS: 以頁面或 API 為單位，把一條影響畫成跨系統分區的路徑；不做「一張自由排版的大呼叫圖」，也不做只有改動清單的報表。

OWN-WORLD: GitHub dimmed 的深灰（#1c2128、#22272e），分區帶淡色調：前端紫、後端青、資料庫金、外部服務綠。卡片是圓角矩形，左上角是種類標籤，下面兩行字（名稱用等寬字），改動用橘框（#f69d50），改動種類只分新增、修改、刪除，寫入用珊瑚紅線（#f47067），目前看的路徑用亮藍（#6cb6ff）。

STORY: reviewer 先在左邊看到「哪些頁面受影響、各走到幾個改動」，點一頁就看到它從前端一路到資料表的路徑，改動最亮，再決定要測哪幾頁。

FIRST VIEWPORT: 上方是模式切換（架構／MR 審核）和單位切換（頁面／API／改動），左側是受影響頁面清單，右側是一句結論加路徑勾選，下面是分區畫布，右下角是縮放按鈕。

FORM: 業界標準的分區框（standing exit / canon），使用者依手繪草圖選定。seed:e5ca1cc56d161452

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Open decisions

- 外部服務區的位置：目前是第四欄，但它跟資料庫是平行關係（都是後端呼叫出去的），要重新考慮。
- 前端路徑很長時的折行方式。
