# 5. 建構區塊視圖

## 第一層

| 區塊 | 放什麼 | 不放什麼 |
|---|---|---|
| `crates/core`（`digua-core`） | 快照與 `ViewData` 的型別、合併快照（`merge`）、前後端接線（`link`）、比對（`compare`）、呼叫索引（`graph`）、往上追入口與往下收集表和 SQL 解析（`trace`）、組出畫面要的資料（`view`：`review` 是 MR 審核、`architecture` 是系統架構）、Markdown 摘要（`summary`）、給 agent 的查詢（`query`，只讀 `ViewData`）；全部是純函式 | 任何 IO：檔案、子 process、網路、環境變數（clippy 擋） |
| `crates/cli`（`digua-cli`，執行檔 `digua`） | 指令解析、git、啟動 extractor、讀寫報告資料夾（筆記、畫面選取）、本機 HTTP 伺服器（`digua serve`） | 比對與追蹤的規則 |
| `xtask` | `cargo xtask lint`：clippy 管不到的寫法規則 | 會發布的東西 |
| `extractors/csharp` | C# extractor 和它的測試。分三塊：`Reader/` 重播 build、建出每個專案的 Roslyn Compilation（`IProjectReader`）；`Collectors/` 從 Compilation 收集快照內容（`ICollector`，入口判斷是一組 `IEntrypointRule`）；`Snapshot/` 放快照型別和 `SnapshotBuilder`。`ExtractionRun.cs` 把三塊串起來。`Collectors/` 可以用另外兩塊，`Reader/` 和 `Snapshot/` 不互相用、也不用 `Collectors/`，由 `ArchitectureTests.cs` 擋 | 比對、追蹤 |
| `viewer` | HTML 報告的前端程式（Vue 3、Vue Flow），打包成 `crates/cli/assets/report-template.html`；`demo/report.json` 是本機看畫面用的示範資料。`src/` 分成 `view-data`（讀 `ViewData`：型別、解碼、查表，轉成畫面用的型別）、`filter`（照現成欄位挑要顯示的：深度、收合、只看改動、搜尋）、`layout`（卡片、大小、ELK 排版、繞線）、`i18n`（翻譯）、`start`（起始頁的資料）、`composables`、`components` | 分析邏輯：審查單元、路徑、卡片深度、入口路線這些語意都由 core 算進 `ViewData`，viewer 只篩選、收合、排版和翻譯；報告的資料全部來自 `view-data.json` |
| `extractors/typescript` | TypeScript／React extractor 和它的測試（`node --test`）。分三塊：`src/reader/` 找專案、建出 TypeScript program（`ProjectReader`）；`src/collectors/` 從 program 收集快照內容（`Collector`，路由入口是一組 `EntrypointRule`）；`src/snapshot/` 放快照型別和 `SnapshotBuilder`。`extraction-run.ts` 把三塊串起來。相依方向跟 C# 那邊一樣，由 `test/architecture.test.ts` 擋 | 比對、追蹤、前後端接線 |
| `fixtures/csharp`、`fixtures/typescript` | extractor 測試用的小型專案 | 任何公司的程式碼 |
| `fixtures/monorepo` | 前後端放在同一個 repo 的端對端測試，`crates/cli/tests/monorepo.rs` 用 | 任何公司的程式碼 |
| `fixtures/demo` | 產生 viewer 示範資料的虛構商店：`base/` 是改動前，`head/` 只放改過的檔案 | 任何公司的程式碼 |
| `schemas/` | 快照、extractor request、`ViewData`、筆記與畫面選取的 JSON Schema | — |

crate 之間的相依方向由 Cargo 擋：`cli` 依賴 `core`，`core` 不依賴本專案任何 crate。

## 模組分層

同一個 crate 裡，模組只能 import 比自己低層的模組，由 `cargo xtask lint` 的 `import_direction` 擋。分層登記在 `xtask/src/module_layers.rs`，由低到高：

| crate | 分層 |
|---|---|
| `core` | `schema`、`ui_language` → `merge`、`compare`、`link` → `graph` → `trace` → `view` → `summary`、`query` → `lib` |
| `cli` | `git`、`runner`、`schema_files`、`plain_text`、`report_folder`、`clock`、`http_request`、`http_response` → `report`、`query_command`、`note_command`、`context_command` → `http_exchange` → `serve_command` → `main` |
| `xtask` | `violation`、`source_kind`、`line_index`、`verbs`、`crate_layers` → `parsed_source`、`module_layers` → `rules` → `lib`、`main` |

新增模組時，先決定它放哪一層、登記在表上。

viewer 的資料夾分層由 `viewer/.dependency-cruiser.cjs` 擋，由低到高：`i18n` → `view-data` → `filter` → `layout`；`start` 只用 `i18n`。這五個資料夾不碰 Vue；`view-data/raw/` 放 `ViewData` 完整的型別（含 `edges`、`uses`、`hops`、上下層），只有 `view-data` 自己能 import，`filter`、`layout` 拿到的型別沒有這些欄位。
