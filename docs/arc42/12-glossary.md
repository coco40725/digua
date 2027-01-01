# 12. 詞彙表

| 名詞 | 意思 | 容易混淆的地方 |
|---|---|---|
| extractor | 三層的第一層：讀被分析的 repo，輸出快照。每種語言一支獨立的程式（C# 用 Roslyn，TypeScript 用 Compiler API），跟 `digua` 用 stdin、stdout 交換 JSON | 不做比對和追蹤；它不知道快照之後怎麼被用 |
| reader | extractor 裡讀專案的那一塊：找專案、建出 Compilation 或 Program。C# 是 `IProjectReader`，TypeScript 是 `ProjectReader` | 只讀不收：不知道快照長什麼樣子 |
| collector | extractor 裡從 Compilation 或 Program 收集快照內容的那一塊，一種資料一個（C# 的 `ICollector`、TypeScript 的 `Collector`）。判斷入口的是另一組規則：C# 的 `IEntrypointRule`、TypeScript 的 `EntrypointRule` | 收到的東西交給 `SnapshotBuilder`，自己不組快照 |
| 快照（Snapshot、snapshot） | extractor 對某一個版本的完整輸出：專案、symbol、邊、斷點，由 `SnapshotBuilder` 組出，格式是 `schemas/snapshot.schema.json`。三層之間的共用格式 1 | 不是 diff；改動是兩份快照比出來的 |
| analyzer | 三層的第二層：`crates/core`。不分語言、不碰 IO，把快照合併、接線、比對、追蹤，組成 ViewData | `cli` 不算 analyzer，它只負責串接 |
| CodeGraph | analyzer 裡一個版本可以拿來追蹤的圖：symbol、邊（含接上的前端請求）、入口、SQL、往上往下的呼叫索引、表名該用的寫法（`crates/core/src/graph/code_graph.rs`） | 不寫進報告。`digua query` 會從 ViewData 重建一張，跟分析時用的是同一種 |
| ViewData | analyzer 交給 render 和 agent 的唯一一份資料：節點、邊、卡片、改動、審查單元、系統架構與補充資料，格式是 `schemas/view-data.schema.json`，寫成 `view-data.json`。三層之間的共用格式 2 | 取代了原本的 `impact.json`。畫面上的每個節點和線都在這裡，viewer 不自己生 |
| render | 三層的第三層：把 ViewData 變成人看的東西。viewer 畫圖，core 的 `summary` 寫 `summary.md` | AI 的查詢（core 的 `query`）跟 render 讀同一份 ViewData，但不算 render |
| symbol | 一個 method、建構子、property accessor、GraphQL resolver；前端還有函式（`function`）、元件（`component`）和 GraphQL 文件（`operation`）。每個都有跨版本不變的 `id` | C# 的 `id` 格式是 `cs:<組件名>:<DocId>`；resolver 的 `id` 後面再接欄位名。TypeScript 的是 `ts:<相對路徑>:<名稱>`，名稱像 `useOrders`、`orderApi.update`、`OrderService.save`，頁面是 `route:<路徑>` |
| 邊（edge） | 兩個 symbol 的關係：`calls`、`references`（引用一個值，例如 GraphQL 文件常數）、`implements`、`overrides`、`renders`、`requests`；影響圖另外有對資料表或 `DbSet` 的 `reads`、`writes`，以及 `DbSet` 對應到資料表的 `maps` | `implements` 從介面方法指向實作，`overrides` 從基底方法指向覆寫；`renders` 從父元件指向它畫出來的子元件，`requests` 從送出請求的前端 symbol 指向後端入口 |
| resolution | 一條邊怎麼來的：`exact` 是直接呼叫或 class 宣告的實作，`delegate` 是把方法當參數傳，`structural` 是物件字面值照介面型別填進去的 `implements`（9.145） | `delegate` 不保證那個方法一定會被呼叫；`structural` 照樣往下追，畫面不寫「實作」 |
| 入口（entrypoint） | 外部會觸發的 symbol：HTTP action、GraphQL resolver（GraphQL.NET 的 lambda、HotChocolate 的方法）、`Main`（含 top-level statements）、背景工作、前端頁面（`page`） | 往上追到入口就停；只有 `requests` 邊會從後端入口繼續往前端走 |
| 斷點（`unresolved`） | 追不下去的呼叫，或還原不出來的 SQL（`dynamic-sql`），附原因 | 有斷點不代表沒有影響 |
| DB 存取（`db_access`） | 一個 symbol 送給資料庫的一段 SQL，附連線的線索（例如變數名 `adExchange`） | SQL 裡算不出來的部分是佔位符；表名整段是佔位符時不算表，只有一部分是時那部分顯示成 `*` |
| 對外請求（`outbound_requests`） | 前端 symbol 或 C# 測試（9.125）送給後端的請求：GraphQL 寫操作種類和根欄位，HTTP 寫 method 和 path；經過包裝函式送出的另外寫 `via`（9.109） | path 裡算不出來的段寫成 `*`；這是請求本身，接到後端入口之後才變成 `requests` 邊 |
| 頁面（`page`） | 前端 react-router 宣告的一條 route，巢狀 route 的路徑接起來，例如 `/orders/:id/edit` | 頁面是另外產生的 symbol，用 `renders` 邊連到它畫出的元件和外層 layout |
| 會寫入的表 | 改動往下走得到、而且有 `INSERT`／`UPDATE`／`DELETE` 的表 | 只有 `SELECT` 的歸在「只讀取的表」，總覽表只寫數量 |
| 焦點（focus） | agent 要畫面把架構圖聚焦到哪裡：顯示哪些卡、展開哪些成員、選取什麼，存在報告資料夾的 `focus.json`，只放 ViewData 的卡片 key 和節點 id | 不放邊，線照 ViewData 畫；只有一份，重新分析時照原本的目標字串重算；跟 MR 無關，最適合用只看架構的報告（base 和 head 同一個） |
| 起點（seed） | 焦點從哪裡開始往上往下走：symbol、`table:<表名>`、`card:<卡片 key>`、頁面或 API 的 route，照 `table:`、`card:`、route、symbol 名稱的順序認（9.56）。一張卡片會對到卡上每個成員 | 往下走到資料表和外部服務，往上走到入口；沒給 `--select` 時選起點 |
| 追不到入口（`unreached`） | 往上追不到任何入口的改動；焦點裡是往上走不到入口的起點 | 可能是沒在用的程式、只有測試會呼叫，也可能中間有斷點 |
| 相依地圖（dependency map） | 系統架構的第一層：前端、後端各一區，單元由上往下排，底部是外部群組。存在 `architecture.dependencies`，`digua query deps` 讀的也是它 | `architecture.map` 是類別和成員的清單，畫面不直接畫它；相依地圖是把它們加總到專案、資料夾。以前的「系統地圖」已拿掉（9.94） |
| 單元（unit） | 相依地圖上的一張卡：C# 專案、前端套件或 `src` 底下第一層的資料夾，往下照真的資料夾一層層分（找不到檔案位置的 C# 型別才照 namespace），最底是類別（前端是檔案） | 跟 MR 審核的「審查單元」無關 |
| 定位（locate） | 把畫面帶到一張卡：MR 審核捲到那張卡；系統架構換到相依地圖上列著它的那一層，把卡框起來，網址加 `card` | 不會打開局部圖；要看鄰居再點那張卡 |
| 引用數 | 相依地圖上一條線的 `count`：兩端之間有幾條 head 的邊（方法到方法、方法到表或外部服務）。畫面不寫在線上，停在線上才看得到 | 不是呼叫次數，同一對方法之間同一種關係只算一次 |
| fixture | 測試用的小型專案，一個專案涵蓋幾種要驗證的寫法 | 全部自己寫，不放任何公司的程式碼 |
| 模組分層 | 同一個 crate 裡模組由低到高的層級，登記在 `xtask/src/module_layers.rs` | 只能往下 import，同層也不行 |
