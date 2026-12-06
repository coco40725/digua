# 5. 建構區塊視圖

## Level 1

| 區塊 | 放什麼 | 不放什麼 |
|---|---|---|
| `crates/core`（`digua-core`） | 快照與影響結果的型別、比對、影響追蹤、SQL 解析；JSON 進、JSON 出 | 任何 IO：檔案、子 process、網路、環境變數（clippy 擋） |
| `crates/cli`（`digua-cli`，執行檔 `digua`） | git、啟動 extractor、報告輸出、GitLab／GitHub adapter | 比對與追蹤的規則 |
| `xtask` | `cargo xtask lint`：clippy 管不到的寫法規則 | 會發布的東西 |
| `extractors/csharp` | C# extractor（PoC 時建立） | 比對、追蹤 |
| `schemas/` | JSON Schema，Rust 和 C# 兩邊型別的唯一依據（PoC 時建立） | — |

crate 之間的相依方向由 Cargo 擋：`cli` → `core`，`core` 不依賴任何本專案的 crate。

## 模組分層

同一個 crate 裡，模組只准 import 比自己低層的模組（`xtask lint` 的 `import_direction` 擋）。分層登記在 `xtask/src/module_layers.rs`，由低到高：

| crate | 分層 |
|---|---|
| `core` | `schema` → `sql`、`compare` → `impact` → `summary` → `lib` |
| `cli` | `git`、`runner` → `report`、`forge` → `main` |
| `xtask` | `violation`、`source_kind`、`line_index`、`verbs`、`crate_layers` → `parsed_source`、`module_layers` → `rules` → `lib`、`main` |

新增模組時，先決定它放哪一層並登記在表上。
