# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **MR reviewer**：收到 MR 後在本機請 AI agent 用 digua 分析，一邊看影響圖一邊問 agent（「這裡為什麼這樣設計」「這支 API 會寫到哪張表」），想很快知道會影響哪些頁面和 API、要測哪幾頁、會不會寫到哪張表。
- **幫忙的 AI agent**：在終端機用 digua 的指令查資料回答使用者，必要時把結論寫成筆記釘在畫面上。
- **MR 作者**：送出 MR 前自己檢查改動影響多大，願意花時間往下追呼叫鏈，看清楚中間經過哪些方法。

人用畫面看、用終端機問；agent 用指令查、用筆記把結論放回畫面。

## Product Purpose

digua 讀一個 MR 的改動，往上追到會呼叫它的 API、排程入口和前端頁面，往下找出它會碰到的資料庫表，在本機畫成互動的影響圖，並提供給 agent 查詢的指令。看 diff 只看得到改了哪幾行；digua 把「這一行改了之後，誰會走到它、最後寫了哪張表」這段 grep 交給編譯器做。

成功的樣子：reviewer 不用自己 grep，就知道要測哪幾頁、該擔心哪幾張表。

## Positioning

影響範圍是靜態分析算出來的（Roslyn、TypeScript Compiler API），不是 AI 猜的：同一個版本每次畫出來都一樣。前後端在同一個 repo 時，會把前端的請求接到後端入口，所以改了後端的 service，報告能一路追到用到它的前端頁面。

報告只列事實，不下「安全」「低風險」這種結論，判斷留給 reviewer。

## Operating Context

- `digua analyze` 在本機跑，通常由 agent 代跑，產出 `summary.md`、`report.html`、`view-data.json` 和兩份快照。不接 CI。
- `digua serve` 在本機開 viewer：畫面顯示 agent 寫的筆記，並把使用者目前的選取交給 agent（使用方式見 `docs/agent-guide.md`）。
- `report.html` 仍可單獨用瀏覽器打開，不用連網、不用安裝，但看不到筆記。
- 一個 MR 從幾個到幾十個改動都有；一個改動可能影響 0 到幾十個入口、寫入 0 到十幾張表；呼叫鏈從 1 層到 15 層以上。

## Capabilities and Constraints

- 報告有兩種模式，在同一份 `report.html` 裡切換，每份 MR 報告都帶：
  - **架構模式**：整個系統的地圖，跟 MR 無關也能看。預設只畫頁面、API、資料表三層和它們之間的連線（頁面打哪些 API、API 碰哪些表），點一個 API 才展開它經過的 service 和方法。可以疊上這次 MR：被 MR 影響到的頁面、API、表亮起來，其他淡掉。
  - **MR 審核模式**：只看這次 MR 的影響範圍，細節見下面幾條。
- 全系統的資料來自 extractor 對 head 版本的完整快照（所有頁面、入口、呼叫邊、SQL），不只是 MR 影響到的子圖；`view-data.json` 和 `report.html` 要另外帶一份彙整到「頁面、API、資料表」的系統地圖，不能把上萬個方法整包塞進去。
- MR 審核模式可以切換三種單位：「頁面」「API」「改動」。前後端都有的 repo 預設用頁面；只有後端的 repo 沒有頁面，預設用 API。
- 選一個頁面（或 API）時，畫出它的整條影響：依系統分區（前端、後端、資料庫、外部服務），把跟它相關的節點都亮起來，有改動的節點標得更明顯。一個頁面常有好幾條路徑，使用者可以選要顯示哪幾條。
- 列表本身就是整個 MR 的總覽：每一列標出這個頁面或 API 會走到幾個改動、寫入幾張表。
- 外部服務只畫 extractor 認得的呼叫（寫死主機的 HTTP、gRPC client、表上列出的 SDK，見 arc42 9.36、9.37），認不得的畫面上不能假裝有。
- 入口種類：前端頁面（react-router 的 route）、GraphQL resolver、HTTP API、gRPC、背景工作、程式進入點。
- 資料表的操作分 SELECT、INSERT、UPDATE、DELETE；寫入比讀取重要。
- 測試檔裡宣告的路由要標成「測試」，不算進頁面數。
- 改動只分新增、修改、刪除三種。同一個檔案裡同名的方法被刪除又新增（參數改了）時，合併成一筆「修改」。
- 靜態分析有追不到的地方（reflection、event、跨服務呼叫、動態 DI 註冊）。「追不到入口」只代表 digua 沒找到，不代表沒有影響，畫面不能讓人誤會成「安全」。
- 技術限制：viewer 在 `viewer/`，用 Vue 3 和 TypeScript 寫、Vite 打包，跟資料一起內嵌成單一 HTML；不能從網路載入任何東西（字型、CDN 都不行）。
- 介面語言是繁體中文；程式碼名稱、路由、表名維持原文。

## Brand Commitments

- 名字是 digua（地瓜）：地瓜的藤在地面上，地瓜埋在土裡，抓住藤一拉，底下一串跟著出來。MR 的 diff 是看得到的藤，受影響的呼叫鏈、入口和資料表是埋在下面的地瓜。
- 語氣：只列事實，不下結論，不誇大。

## Evidence on Hand

- `fixtures/` 底下自己寫的小型專案，可以產生示範用的報告。
- 用真實 repo 跑出來的報告只能在本機看，不能放進 repo、文件或任何公開的地方。

## Product Principles

1. 第一眼就是答案：哪些頁面和 API 受影響、寫到哪些表，用一句白話先講完。
2. 預設只給摘要，細節要使用者自己點開；畫面上的東西不能多到讀不下去。
3. 同一個數字在每個地方都一樣；對不上的數字會讓 reviewer 連其他內容都不信。
4. 只列事實：追不到就說追不到，不用顏色或文字暗示「安全」。
