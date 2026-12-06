# 12. 詞彙表

| 名詞 | 意思 | 容易混淆的地方 |
|---|---|---|
| 快照（snapshot） | extractor 對某一個版本的完整輸出：專案、symbol、邊、斷點 | 不是 diff；改動是兩份快照比出來的 |
| symbol | 一個 method、建構子、property accessor 或 GraphQL resolver，有跨版本不變的 `id` | C# 的 `id` 格式是 `cs:<組件名>:<DocId>`；resolver 的 `id` 後面再接欄位名 |
| 邊（edge） | 兩個 symbol 的關係：`calls`、`implements`、`overrides` | `implements` 從介面方法指向實作，`overrides` 從基底方法指向覆寫 |
| resolution | 一條 `calls` 邊怎麼來的：`exact` 是直接呼叫，`delegate` 是把方法當參數傳 | `delegate` 不保證那個方法一定會被呼叫 |
| 入口（entrypoint） | 外部會觸發的 symbol：HTTP action、GraphQL resolver、`Main`、背景工作 | 往上追到入口就停 |
| 斷點（`unresolved`） | 追不下去的呼叫，或還原不出來的 SQL（`dynamic-sql`），附原因 | 有斷點不代表沒有影響 |
| DB 存取（`db_access`） | 一個 symbol 送給資料庫的一段 SQL，附連線的線索（例如變數名 `adExchange`） | SQL 裡算不出來的部分是佔位符，表名是佔位符時顯示成 `*` |
| 會寫入的表 | 改動往下走得到、而且有 `INSERT`／`UPDATE`／`DELETE` 的表 | 只有 `SELECT` 的歸在「只讀取的表」，總覽表只寫數量 |
| 追不到入口（`unreached`） | 往上追不到任何入口的改動 | 可能是沒在用的程式、只有測試會呼叫，也可能中間有斷點 |
| fixture | 測試用的小型專案，一個專案涵蓋幾種要驗證的寫法 | 全部自己寫，不放任何公司的程式碼 |
| 模組分層 | 同一個 crate 裡模組由低到高的層級，登記在 `xtask/src/module_layers.rs` | 只能往下 import，同層也不行 |
