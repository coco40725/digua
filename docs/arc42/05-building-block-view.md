# 5. 建構區塊視圖

照第 4 章的三層排：每一層先講裡面有哪些模組、靠哪些介面接起來，再講相依方向由什麼擋。擋得住的規則都交給機器，不靠 review。

## 第一層

```mermaid
flowchart LR
    subgraph schemas["schemas/：層與層之間的格式"]
        req[extractor-request]
        snap[snapshot]
        vd[view-data]
        nc[notes、context、focus]
    end
    cli[crates/cli：串接的外殼]
    ext["① extractors/csharp、extractors/typescript"]
    core["② crates/core"]
    viewer["③ viewer"]
    cli -->|req| ext
    ext -->|snap| cli
    cli -->|snap| core
    core -->|vd| cli
    cli -->|vd、nc| viewer
```

| 區塊 | 層 | 放什麼 | 不放什麼 |
|---|---|---|---|
| `extractors/csharp` | ① | C# extractor（Roslyn）和它的測試 | 比對、追蹤 |
| `extractors/typescript` | ① | TypeScript／React extractor（TypeScript Compiler API）和它的測試（`node --test`） | 比對、追蹤、前後端接線 |
| `crates/core`（`digua-core`） | ② 加上 ③ 的文字輸出和 AI 查詢 | 快照與 `ViewData` 的型別、合併、接線、比對、追蹤、組 `ViewData`、`summary.md`、給 agent 的查詢；全部是純函式 | 任何 IO：檔案、子 process、網路、環境變數 |
| `viewer` | ③ | HTML 報告的前端程式（Vue 3、Vue Flow），打包成 `crates/cli/assets/report-template.html`；`demo/report.json` 是本機看畫面用的示範 ViewData | 任何語意：節點、線、路徑、上下層都從 ViewData 來 |
| `crates/cli`（`digua-cli`，執行檔 `digua`） | 外殼 | 指令解析、git、啟動 extractor、讀寫報告資料夾（ViewData、筆記、畫面選取）、本機 HTTP 伺服器（`digua serve`）和起始頁 | 比對與追蹤的規則 |
| `schemas/` | 層之間 | `extractor-request`、`snapshot`、`view-data`、`notes`、`context`、`focus` 六份 JSON Schema | — |
| `xtask` | — | `cargo xtask lint`：clippy 管不到的寫法規則，含模組 import 方向、測試的寫法；`cargo xtask specs`：列出 Rust 測試的功能、規則和例子 | 會發布的東西 |
| `fixtures/csharp`、`fixtures/typescript` | — | extractor 測試用的小型專案 | 任何公司的程式碼 |
| `fixtures/monorepo` | — | 前後端放在同一個 repo 的端對端測試，`crates/cli/tests/specs/fixtures/monorepo.rs` 用 | 任何公司的程式碼 |
| `fixtures/demo` | — | 產生 viewer 示範資料的虛構商店：`base/` 是改動前，`head/` 只放改過的檔案 | 任何公司的程式碼 |

crate 之間的相依由 Cargo 擋：`cli` 依賴 `core`，`core` 不依賴本專案任何 crate（`crates/core/Cargo.toml` 只有 `serde`、`sqlparser`、`petgraph`）。extractor 是另外的程式，跟 Rust 之間只有 stdin、stdout 上的 JSON（9.3）。

## ① extractor

C# 和 TypeScript 切法一樣，三塊加一個串接檔：

| 模組 | C#（`extractors/csharp/src/Digua.Extractor.CSharp/`） | TypeScript（`extractors/typescript/src/`） | 做什麼 |
|---|---|---|---|
| reader | `Reader/`：介面 `IProjectReader`，實作 `BuildReplayReader` | `reader/`：介面 `ProjectReader`，實作 `CompilerProjectReader` | 找出專案，建出能分析的程式：C# 重播 build、建 Roslyn Compilation（9.7、9.14），TypeScript 建 Program（9.22） |
| collectors | `Collectors/`：介面 `ICollector`，全部列在 `CollectorSet.Create`；入口判斷是一組 `IEntrypointRule`，列在 `EntrypointRules` | `collectors/`：介面 `Collector<Target>`，列在 `source-walker.ts` 的 `SYMBOL_COLLECTORS`、`FILE_COLLECTORS`；路由入口是一組 `EntrypointRule`（`jsx-route-rule.ts`、`route-object-rule.ts`） | 從 Compilation 或 Program 收集 symbol、邊、入口、SQL、外部呼叫、資料表結構，寫進 builder |
| snapshot | `Snapshot/`：快照型別、`SnapshotBuilder` | `snapshot/`：`snapshot-model.ts`、`SnapshotBuilder` | 組出快照 |
| 串接 | `ExtractionRun.cs` | `extraction-run.ts` | reader 讀、collector 收、builder 組 |

相依方向：collectors 可以用 reader 和 snapshot；reader 和 snapshot 互不使用，也不用 collectors；三塊都不能用串接檔。這樣加一種入口寫法只要多一個 rule，換讀專案的方式只要換一個 reader，快照的型別不會知道資料是怎麼收來的。

**怎麼擋**

- C#：`extractors/csharp/tests/Digua.Extractor.CSharp.Tests/ArchitectureTests.cs`。逐檔比對有沒有引用不該用的那層的 namespace；每個檔的 namespace 要跟所在資料夾一致；不准用 `global using` 一次匯入整層。
- TypeScript：`extractors/typescript/test/architecture.test.ts`。掃每個檔的相對 import；`src/` 底下的檔一定要在三個資料夾之一，不然就是 `extraction-run.ts`、`main.ts`。

兩邊都是文字比對，不是編譯器層級的檢查（11.44）。

## ② analyzer：`crates/core`

模組由低到高，只能 import 比自己低層的：

| 層 | 模組 | 做什麼 | 主要的型別和函式 |
|---|---|---|---|
| 1 | `schema`、`ui_language` | 快照的型別（照 `schemas/snapshot.schema.json`）；畫面和文字輸出用的語言 | `Snapshot`、`UiLanguage` |
| 2 | `merge` | 同一個版本的多種語言快照合成一份 | `merge_snapshots` |
| 2 | `compare` | 比對 base 和 head；把整個 repo 的 diff 切到每個 symbol；改到的行碰到哪些下游 | `compare_snapshots`、`slice_symbol_diffs`、`compute_change_reach` |
| 2 | `link` | 前端請求接到後端入口 | `link_requests` |
| 3 | `graph` | 一個版本可以拿來追蹤的圖：symbol、邊（含接上的請求）、入口、SQL、呼叫索引（介面呼叫有 `dispatches` 的改走實際的實作，9.133）、表名該用的寫法 | `CodeGraph`、`CallerIndex`、`CalleeIndex`、`DispatchedCalls`、`TableAliases` |
| 4 | `trace` | 往上追入口、往下收表；整個 codebase 的頁面路線和後端呼叫樹；SQL 解析 | `trace_impact`（產出 `ImpactReport`）、`trace/route_trace.rs`、`trace/sql.rs` |
| 5 | `view` | `ViewData` 的型別和產生器：`review` 是 MR 審核，`architecture` 是整個 codebase（含分層的相依地圖）；`feature` 從起點沿著 ViewData 的邊往上往下走，交出走到的節點 | `ViewData`、`build_view_data`、`build_view_graph`、`build_review_units`、`build_architecture_view`、`build_dependency_map`、`walk_feature_subgraph` |
| 6 | `summary` | render 的文字版：ViewData 寫成 `summary.md` | `render_summary` |
| 6 | `query` | AI 那一側：從 ViewData 重建一張 `CodeGraph` 再回答查詢、找筆記掛點；用關鍵字列出起點候選，把筆記或焦點的目標換成 ViewData 的節點，組出焦點（`Focus`，寫成 `focus.json`）；交出相依地圖的一層；從起點長出前端機制（9.136） | `build_view_graph_index`、`find_symbols`、`resolve_note_target`、`list_seed_candidates`、`list_target_nodes`、`resolve_focus_target`、`build_focus`、`find_dependency_level`、`build_mechanism` |

`summary` 和 `query` 放在 `view` 上面，參數只收 `ViewData`，不收快照或 `ImpactReport`。`ImpactReport` 是 `trace` 交給 `view` 的中間結果，不寫進報告。

`view/feature` 的輸入不是快照，是 `analyze` 寫好的那份 `ViewData`：`walk_feature_subgraph` 收整份 `ViewData` 和起點的節點 id，交出走到的節點、走到的入口、往上走不到入口的起點、收滿上限時停在哪裡（`FeatureSubgraph`），不另外組一份 `ViewData`。目標字串怎麼對到節點、焦點裡要顯示哪些卡、展開哪些成員、選取什麼，都在 `query` 的 `build_focus`：它把 `--seed` 對到的節點交給 `walk_feature_subgraph`，再把結果換成 `Focus` 裡的卡片 key 和節點 id。這樣 `view` 不用往上 import `query`，焦點的格式也不會混進 `ViewData`。`Focus` 只放 id 不放邊，跟 `context.json` 的 `ViewContext` 一樣算 agent 和畫面之間的狀態（9.79）。怎麼走、走到哪停見第 6 章。

`view/architecture` 的相依地圖（`build_dependency_map`）不另外走圖：`ClassReference` 把 `ViewData.edges` 裡 head 的每條邊放到兩端的卡片上，`UnitTree` 把卡片排成專案或第一層資料夾，再照真的資料夾一路往下到類別（9.105），`ScopedEdges` 把每筆引用加到它兩端各自所在的每一層，`LevelRanks` 用 `petgraph` 找出每一層的循環、排出前後端各自由上往下的列；`CycleBreak` 用 `FeedbackArcSet` 替每個循環找出引用數最少要拿掉的線，再從 `ScopedEdges` 記的引用查回快照裡的位置（9.97）。邊界規則跟著快照的 `boundary_configs` 進來，`BoundaryIndex` 把每一對檔案的判斷彙整到線上（9.127），core 不讀檔。單元、引用數和外部群組怎麼定，見 9.81；哪些東西不算單元，見 9.87。

尚未實作：`view/novelty`（第一次出現的東西，第 1 章目標二，一條規則一個 `NoveltyRule`），會是 `view` 底下的產生器，結果放進 ViewData。

**怎麼擋**

- 不碰 IO：根目錄 `clippy.toml` 的 `disallowed-types`、`disallowed-methods` 禁掉檔案、子 process、網路、環境變數、標準輸入輸出；`crates/cli/src/main.rs` 和 `xtask` 在檔頭關掉這兩條，所以只有 core 受限。
- 模組方向：`cargo xtask lint` 的 `import_direction`，分層表在 `xtask/src/module_layers.rs` 的 `MODULE_LAYERS`（9.11），同層之間也不能互相 import。
- ViewData 跟 schema 對得上：`crates/core/tests/view_schema.rs`（第 8 章）。
- 規則 3 在 core 這邊的測試：`crates/core/tests/view_review.rs` 的 `every_id_a_review_path_draws_exists_in_the_view_data`（審查路徑畫的每個 id 都在 ViewData 裡）；`crates/core/tests/specs/agent_focus/known_cards.rs` 的 `every_id_a_focus_references_exists_in_the_view_data`，`crates/core/tests/focus.rs` 的 `every_id_the_demo_focus_references_exists_in_the_demo_view_data`（焦點提到的每張卡、每個節點都在 ViewData 裡，每個成員的卡也在焦點的卡裡）；`crates/core/tests/specs/queries/consistent_answers.rs` 的 `every_symbol_a_query_answers_with_is_a_view_data_node`、`queries_on_view_data_answer_like_queries_on_the_head_snapshot`（查詢回答的都是 ViewData 的節點，答案跟直接查 head 快照一樣）；`crates/core/tests/specs/dependency_map/head_version_edges.rs` 的 `map_uses_are_exactly_the_head_edges_projected_onto_class_members`（系統地圖的 `uses` 只是 ViewData 邊的投影，9.44）；`crates/core/tests/specs/dependency_map/`（相依地圖的每個數字都是 ViewData 邊的條數，用手算的期待值對）。

## ③ render

### viewer

`viewer/src/` 的資料夾，由低到高：

| 資料夾 | 做什麼 |
|---|---|
| `i18n` | 翻譯，最下層（9.77） |
| `view-data` | 讀 ViewData：解碼（`parse-view-data.ts` 的 `decodeReportText`）、查表、轉成畫面用的型別。完整的 ViewData 型別放在 `view-data/raw/`。`focus.json` 的型別和解碼在 `agent-focus.ts`（`parseAgentFocus`，`null` 當成沒有焦點） |
| `filter` | 照 ViewData 現成的欄位挑要顯示的：深度、收合、只看改動、搜尋、筆記對到哪張卡；`agent-focus-plan.ts` 的 `buildAgentFocusPlan` 把焦點的卡片 key 和節點 id 換成局部圖的起點、要整張展開的卡、要放的卡和列（`AgentFocusPlan`），只查表；`dependency-level.ts` 的 `selectDependencyLevel` 挑出相依地圖的一層：這層的卡片與建議的列、線另一端在外面的單元、用到的外部群組、線、循環；`dependency-spot.ts` 的 `findDependencySpot` 查一張卡在相依地圖的哪一層（類別看單元的 `parent`，外部服務看 `service_groups`，資料表打開結構圖），只查表（9.94） |
| `layout` | 卡片大小、ELK 排版、繞線、線的樣式；`focus-canvas.ts` 的 `buildFocusStructure` 組系統架構的局部圖，有給 `shown` 時只放那些卡和列，線是它們之間的 `uses` |
| `place` | 畫面停在哪裡（`Place`：模式、MR 審核的單元、相依地圖的層和標出的卡、局部圖的起點與路線、agent 聚焦、資料表結構圖）和網址之間的互換、比對、對不上報告時的修正（`encodePlace`、`decodePlace`、`isSamePlace`、`normalizePlace`）；網址裡的值都是 `numbered-ids.ts` 從 ViewData 排出來的號碼，最後帶一個這份報告的記號 `report`（`computeReportMark`），對不上就不照號碼走。只用 `filter`、`view-data` 的型別（9.92、9.94） |
| `start` | 起始頁的資料，只用 `i18n` |
| `terminal` | 終端機面板跟 `digua serve` 之間的連線：訊息格式（`terminal-protocol.ts`）、連線狀態機（`terminal-state.ts`：`unavailable`、`idle`、`connecting`、`connected`、`reconnecting`、`exited`，斷線照 0.5、1、2、4、8 秒退避，最多 10 秒）、包住 WebSocket 的 `TerminalConnection`、標題列的狀態文字（`terminal-status.ts`）、從 CSS 變數組出 xterm 的配色（`terminal-theme.ts`）；不 import 我們自己的其他資料夾 |
| `composables`、`components` | Vue 的狀態和元件。`useAgentFocus` 每 2 秒向 `digua serve` 要一次 `/api/focus`，內容變了才重新解碼，交出焦點和 `buildAgentFocusPlan` 換好的局部圖輸入；`useServeBridge` 把它交給 `useAgentRestriction`，切到局部圖、套上 `shown` 和聚焦自己的展開（9.82）。`usePlace` 把 `Place` 包成一個 `shallowRef`，模式、層、標出的卡、起點這些狀態都是讀寫它的 computed；`useCardLocator` 的 `locateCanvasCard` 是「在畫布上找一張卡」的唯一入口，MR 審核捲到那張卡，系統架構跳到相依地圖上列著它的那一層（9.94）；`usePlaceHistory` 用 vue-router 的 hash 模式把它接上瀏覽器的上一頁、下一頁和網址（9.92） |

`i18n`、`view-data`、`filter`、`layout`、`place`、`start`、`terminal` 是純邏輯，不碰 Vue。`composables/useTerminalSession.ts` 把 `TerminalConnection` 包成 Vue 的狀態，`useTerminalDock` 管面板顯示、停靠和快捷鍵，`useTerminalScreen` 把 xterm 接上連線，畫面是 `TerminalDock.vue` 和 `TerminalPanel.vue`（9.83）。

**怎麼擋**

- `viewer/.dependency-cruiser.cjs`：七個純邏輯資料夾直接或間接都不碰 `vue` 開頭和 `@vue` 開頭的套件（Vue、Vue Flow、vue-i18n、vue-router），也不 import `composables`、`components`；只能往下 import（`i18n` → `view-data` → `filter` → `layout`，`place` 只用 `filter`、`view-data`，`start` 只用 `i18n`，`terminal` 不用其他資料夾）；`view-data/raw/` 只有 `view-data` 自己能 import；`composables` 不 import `components`，`components` 不 import `App.vue`；不准循環 import。
- 型別切開：`view-data/raw/` 的型別有 `edges`、`uses`、`hops`、卡片的上下層這些關係欄位；`filter`、`layout` 拿到的是 `view-data` 轉過的型別，沒有這些欄位，想自己走圖也拿不到邊。
- `viewer/src/test/graphRules.test.ts`：掃 `view-data`、`filter`、`layout`、`place`、`i18n`、`start` 和測試資料。讀 `.uses`、ViewData 的 `.edges`、`.hops`，或呼叫 `readRaw*` 解開完整型別，只有名單上的檔案可以，每個例外都寫了原因；用佇列或堆疊一層一層往外找、`walk` 開頭的函式一律不准；`while` 迴圈只有名單上的兩個檔可以。名單上的檔案不再用到時，測試也會紅，名單不會越積越多。這也是文字比對（11.44）。

### `summary.md`

core 的 `summary` 從 ViewData 組出文字，cli 的 `report.rs` 寫檔。語言照終端機的 locale（9.78）。

### AI 的入口

core 的 `query` 加上 cli 的 `query_command`、`note_command`、`context_command`、`focus_command`。查詢每次都重讀 `view-data.json`；筆記、畫面選取、焦點存在報告資料夾的 `notes.json`、`context.json`（9.56）、`focus.json`，讀寫都由 cli 的 `report_folder` 負責。沒給 `--report` 時讀哪份報告由 `report_locator` 決定：它讀 `serve_registration` 寫在使用者快取裡的 `digua serve` 登記（9.86）。`digua guide` 和 `digua skill` 的文字由 `agent_docs` 在編譯時從 `docs/agent-guide.md`、`skills/digua/SKILL.md` 嵌進執行檔。

## cli：串接的外殼

cli 依序做：`git` 抽版本、`runner` 啟動 extractor、交給 core、`report` 寫報告資料夾；`serve_command` 加上起始頁的那些模組（`start_session`、`analysis_job` 等）把 ViewData 和筆記交給 viewer。終端機面板也全部在 cli：它開 PTY、跑子 process、管 socket，跟比對和追蹤的規則無關，core 不需要知道它（9.80）。模組由低到高（`xtask/src/module_layers.rs`）：

1. `test_paths`、`lint_config_text`、`lint_config_file`、`editorconfig_text`、`process_tree`
2. `lint_script_scope`
3. `analysis_stage`、`extract_step`、`cancel_signal`、`repo_file`、`lint_complexity`、`dotnet_complexity`、`lint_unused_imports`、`dotnet_unused_imports`、`report_summary`、`web_socket_headers`、`terminal_exit`、`user_dirs`、`serve_record`、`agent_docs`、`change_request`、`branch_lag`
4. `git`、`architecture_config`、`guard_sources`、`complexity_scan`、`unused_import_scan`、`runner`、`schema_files`、`plain_text`、`report_folder`、`clock`、`http_request`、`http_response`、`analysis_progress`、`forge_remote`、`merge_request`、`report_cache`、`report_source`、`recent_projects`、`report_locator`、`serve_registration`、`skill_command`、`extractor_paths`、`folder_listing`、`opened_report`
5. `terminal_attachment`、`report`、`query_command`、`note_command`、`context_command`、`focus_command`、`change_listing`、`repository_failure`、`saved_report`、`saved_snapshots`、`merge_request_link`、`analysis_status`、`freshness_status`、`analyzer_fingerprint`、`received_request`
6. `http_exchange`、`analyze_arguments`、`start_state`、`merge_request_lookup`、`terminal_session`
7. `analysis_job`、`terminal_upgrade`、`terminal_connection`
8. `freshness_check`
9. `freshness_watch`
10. `start_session`、`report_session`、`terminal_endpoint`
11. `serve_command`
12. `main`

終端機的模組各管一段：`terminal_upgrade` 只檢查升級請求，`terminal_session` 只管 PTY 和重播，`terminal_connection` 只在 WebSocket 和工作階段之間搬訊息，`terminal_endpoint` 把三者接起來、開連線執行緒。

`xtask` 自己也照同一套規則分層：`violation`、`source_kind`、`line_index`、`verbs`、`crate_layers`、`spec_catalog`、`spec_example`、`spec_label` → `parsed_source`、`module_layers` → `spec_group` → `rules`、`spec_outline` → `lib`、`main`。

新增模組時，先決定它放哪一層、登記在 `MODULE_LAYERS`。
