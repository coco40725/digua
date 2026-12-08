# 12. 詞彙表

| 名詞 | 意思 | 容易混淆的地方 |
|---|---|---|
| 快照（snapshot） | extractor 對某一個版本的完整輸出：專案、symbol、邊、斷點 | 不是 diff；改動是兩份快照比出來的 |
| symbol | 一個 method、建構子、property accessor、GraphQL resolver；前端還有函式（`function`）、元件（`component`）和 GraphQL 文件（`operation`）。每個都有跨版本不變的 `id` | C# 的 `id` 格式是 `cs:<組件名>:<DocId>`；resolver 的 `id` 後面再接欄位名。TypeScript 的是 `ts:<相對路徑>:<名稱>`，名稱像 `useOrders`、`orderApi.update`、`OrderService.save`，頁面是 `route:<路徑>` |
| 邊（edge） | 兩個 symbol 的關係：`calls`、`references`（引用一個值，例如 GraphQL 文件常數）、`implements`、`overrides`、`renders`、`requests`；影響圖另外有對資料表或 `DbSet` 的 `reads`、`writes`，以及 `DbSet` 對應到資料表的 `maps` | `implements` 從介面方法指向實作，`overrides` 從基底方法指向覆寫；`renders` 從父元件指向它畫出來的子元件，`requests` 從送出請求的前端 symbol 指向後端入口 |
| resolution | 一條 `calls` 邊怎麼來的：`exact` 是直接呼叫，`delegate` 是把方法當參數傳 | `delegate` 不保證那個方法一定會被呼叫 |
| 入口（entrypoint） | 外部會觸發的 symbol：HTTP action、GraphQL resolver（GraphQL.NET 的 lambda、HotChocolate 的方法）、`Main`（含 top-level statements）、背景工作、前端頁面（`page`） | 往上追到入口就停；只有 `requests` 邊會從後端入口繼續往前端走 |
| 斷點（`unresolved`） | 追不下去的呼叫，或還原不出來的 SQL（`dynamic-sql`），附原因 | 有斷點不代表沒有影響 |
| DB 存取（`db_access`） | 一個 symbol 送給資料庫的一段 SQL，附連線的線索（例如變數名 `adExchange`） | SQL 裡算不出來的部分是佔位符，表名是佔位符時顯示成 `*` |
| 對外請求（`outbound_requests`） | 前端 symbol 送給後端的請求：GraphQL 寫操作種類和根欄位，HTTP 寫 method 和 path | path 裡算不出來的段寫成 `*`；這是請求本身，接到後端入口之後才變成 `requests` 邊 |
| 頁面（`page`） | 前端 react-router 宣告的一條 route，巢狀 route 的路徑接起來，例如 `/orders/:id/edit` | 頁面是另外產生的 symbol，用 `renders` 邊連到它畫出的元件和外層 layout |
| 會寫入的表 | 改動往下走得到、而且有 `INSERT`／`UPDATE`／`DELETE` 的表 | 只有 `SELECT` 的歸在「只讀取的表」，總覽表只寫數量 |
| 追不到入口（`unreached`） | 往上追不到任何入口的改動 | 可能是沒在用的程式、只有測試會呼叫，也可能中間有斷點 |
| fixture | 測試用的小型專案，一個專案涵蓋幾種要驗證的寫法 | 全部自己寫，不放任何公司的程式碼 |
| 模組分層 | 同一個 crate 裡模組由低到高的層級，登記在 `xtask/src/module_layers.rs` | 只能往下 import，同層也不行 |
