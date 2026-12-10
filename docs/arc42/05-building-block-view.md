# 5. 建構區塊視圖

## 第一層

| 區塊 | 放什麼 | 不放什麼 |
|---|---|---|
| `crates/core`（`digua-core`） | 快照與報告的型別、比對、合併快照與前後端接線、往上追入口、往下收集表、SQL 解析、Markdown 摘要、給 agent 的查詢（找 symbol、影響範圍、誰讀寫一張表、路線、筆記掛點）；全部是純函式 | 任何 IO：檔案、子 process、網路、環境變數（clippy 擋） |
| `crates/cli`（`digua-cli`，執行檔 `digua`） | 指令解析、git、啟動 extractor、讀寫報告資料夾（筆記、畫面選取）、本機 HTTP 伺服器（`digua serve`） | 比對與追蹤的規則 |
| `xtask` | `cargo xtask lint`：clippy 管不到的寫法規則 | 會發布的東西 |
| `extractors/csharp` | C# extractor 和它的測試 | 比對、追蹤 |
| `viewer` | HTML 報告的前端程式（Vue 3、Vue Flow），打包成 `crates/cli/assets/report-template.html`；`demo/report.json` 是本機看畫面用的示範資料 | 分析邏輯；報告的資料全部來自 `impact.json` |
| `extractors/typescript` | TypeScript／React extractor 和它的測試（`node --test`） | 比對、追蹤、前後端接線 |
| `fixtures/csharp`、`fixtures/typescript` | extractor 測試用的小型專案 | 任何公司的程式碼 |
| `fixtures/monorepo` | 前後端放在同一個 repo 的端對端測試，`crates/cli/tests/monorepo.rs` 用 | 任何公司的程式碼 |
| `fixtures/demo` | 產生 viewer 示範資料的虛構商店：`base/` 是改動前，`head/` 只放改過的檔案 | 任何公司的程式碼 |
| `schemas/` | 快照與 extractor request 的 JSON Schema | — |

crate 之間的相依方向由 Cargo 擋：`cli` 依賴 `core`，`core` 不依賴本專案任何 crate。

## 模組分層

同一個 crate 裡，模組只能 import 比自己低層的模組，由 `cargo xtask lint` 的 `import_direction` 擋。分層登記在 `xtask/src/module_layers.rs`，由低到高：

| crate | 分層 |
|---|---|
| `core` | `schema`、`ui_language` → `merge`、`compare`、`link` → `graph` → `trace` → `view` → `summary`、`query` → `lib` |
| `cli` | `git`、`runner`、`schema_files`、`plain_text`、`report_folder`、`clock`、`http_request`、`http_response` → `report`、`query_command`、`note_command`、`context_command` → `http_exchange` → `serve_command` → `main` |
| `xtask` | `violation`、`source_kind`、`line_index`、`verbs`、`crate_layers` → `parsed_source`、`module_layers` → `rules` → `lib`、`main` |

新增模組時，先決定它放哪一層、登記在表上。
