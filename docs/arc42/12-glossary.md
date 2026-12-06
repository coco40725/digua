# 12. 詞彙表

| 名詞 | 意思 | 容易混淆的地方 |
|---|---|---|
| 快照（snapshot） | extractor 對某一個 commit 的完整輸出：symbol、邊、DB 存取、斷點 | 不是 diff；改動是兩份快照比出來的 |
| symbol | 一個 method、建構子、型別等程式元素，有跨 commit 穩定的 `id` | C# 的 `id` 來自 Roslyn 的 DocId |
| 邊（edge） | 兩個 symbol 之間的關係：`calls`、`implements`、`overrides`、`di-binds` | 呼叫邊不含「單純提到名字」的引用 |
| resolution | 一條邊有多確定：`exact`、`via-interface`、`via-di`、`ambiguous` | `ambiguous` 的邊會全部連上，但標成不確定 |
| 入口（entrypoint） | 外部會觸發的 method：HTTP action、gRPC、背景工作、`Main` | 往上追到入口就停 |
| 斷點（breakpoint／`unresolved`） | 追不到下去的地方，附原因 | 斷點不是「沒有影響」 |
| `unreached` | 往上追不到任何入口的改動 | 可能是沒在用的程式，也可能中間有斷點 |
| coverage | 這次分析涵蓋了多少：分析、略過的專案數，是否截斷 | `partial` 代表有東西沒分析到 |
| fixture | 測試用的小型專案，專門測一種情況 | 預期結果是快照檔，不是手寫斷言 |
| 模組分層 | 同一個 crate 裡模組由低到高的層級，登記在 `xtask/src/module_layers.rs` | 只准往下 import |
