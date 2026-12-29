# 9. 架構決策

每一條四段：決定、為什麼、代價、落點。沒寫代價的決策不算寫完。還沒實作的決策，在決定那一段標「尚未實作」。

## 9.1 調度程式用 Rust

**決定**　`digua` 執行檔（調度、比對、影響追蹤、報告、發布）用 Rust 寫，編成 musl 靜態執行檔。

**為什麼**　digua 要在各種語言 repo 的 CI image 裡跑，那些 image 不一定有 JVM 或 .NET；靜態執行檔下載下來就能跑。程式主要由 AI 撰寫，Rust 編譯器嚴格，很多錯誤在編譯期就被擋下來。

**代價**　AI 卡在 borrow checker 時容易用 `.clone()`、`Rc<RefCell<>>` 硬繞，所以另外訂了不用 async、struct 不放引用、圖用 index 這幾條規則；編譯比 Go 慢；維護的人要讀得懂 Rust。

**落點**　`Cargo.toml`、`rust-toolchain.toml`、`.claude/skills/rust-coding/SKILL.md` 第 3 節

## 9.2 C# 用 Roslyn extractor，不用 SCIP

**決定**　C# 的呼叫圖、DI、入口點、DB 存取由同一個 Roslyn extractor 一次產出。SCIP 留給之後沒有補充 extractor 的語言。

**為什麼**　DI、入口點、DB 本來就要靠 Roslyn；Roslyn 已經拿到完整的 Compilation，再跑 scip-dotnet 等於編譯兩次，兩邊的 symbol 還要對齊。SCIP 只記錄「引用」，分不出是不是「呼叫」，完整呼叫樹需要精確的呼叫邊。

**代價**　第一版沒有實際走過「SCIP 轉成快照」這條路。快照 schema 設計時要把 SCIP 的資料模型（symbol、定義位置、引用位置、實作關係）納入，不然之後接 Python 時得改 schema。

**落點**　`schemas/snapshot.schema.json`、`extractors/csharp/`

## 9.3 extractor 是獨立 process

**決定**　extractor 跟 `digua` 分開，用 stdin／stdout 交換 JSON；log 走 stderr，失敗時 exit code 非 0。

**為什麼**　extractor 會載入 SDK 的 Roslyn 和被分析的專案，跟 `digua` 放在同一個 process 容易組件衝突；extractor 卡住或 crash 時，可以直接砍掉它（timeout 尚未實作，見 11.13）。之後其他語言的 extractor 照同一個協定接上。

**代價**　多一層序列化；兩邊的型別各寫一份，要靠 schema 和測試對齊。

**落點**　`schemas/extractor-request.schema.json`、`crates/cli/src/runner.rs` 的 `run_extractor`、`extractors/csharp/src/Digua.Extractor.CSharp/Program.cs`

## 9.4 DI 先做靜態掃描，不執行 app

**決定**　DI 註冊用 Roslyn 掃 `AddScoped<I, T>()` 這類呼叫取得，不像 Projections 那樣實際啟動 app。用在判斷介面呼叫實際跑哪個實作，見 9.133。

**為什麼**　執行 app 的啟動程式碼需要設定檔、環境變數，甚至會嘗試連 DB；CI 裡失敗的原因多、速度慢。

**代價**　掃不到用反射或 Scrutor 動態掃描組件的註冊。在那之前，介面有多個實作時會多報（11.2）。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/ServiceRegistrations.cs` 的 `ServiceRegistrations`

## 9.5 SQL 解析放在 Rust

**決定**　extractor 只輸出還原好的 SQL 字串（含佔位符），由 `digua-core` 用 `sqlparser`（MySQL dialect）解析出操作類型和表名。

**為什麼**　之後 Python、Go 的 SQL 字串可以共用同一套解析器。

**代價**　extractor 和 `digua` 之間多傳一段文字；佔位符的格式成為兩邊的合約。

**落點**　`crates/core/src/trace/sql.rs`、`crates/core/src/trace/sql/`

## 9.6 影響範圍存成子圖，不存成樹

> 報告改寫成 `view-data.json` 之後，影響子圖（`ImpactGraph`）只用來決定 `traced_symbols`（9.46）。畫面和 `digua query` 讀的 `ViewData` 的 `nodes`、`edges` 是 head 的整張圖，加上路徑用到的 base 節點和邊（`from_base`），不截斷；落點 `crates/core/src/view/graph_builder.rs` 的 `build_view_graph`。

**決定**　`impact.json` 的 `graph` 是所有改動合起來的影響子圖：往上是追到入口的所有 symbol，往下只留走得到 SQL 的那幾條路，再加上資料表節點和讀寫的邊；每個節點標上它在哪一層（頁面、前端、GraphQL 文件、後端入口、後端、資料表）。每個改動在 `nodes` 列出它用到的節點，HTML 報告依勾選的改動挑節點來畫。超過 3,000 個節點就截斷，並標 `truncated`。

**為什麼**　同一個 method 被很多地方呼叫時，存成樹會重複展開，檔案會大到沒辦法用。往下只留走得到資料表的路，是因為往下全部列出來，一個共用工具就會拉出上千個節點，reviewer 最在意的是會碰到哪些表。

**代價**　往下走、但沒碰到資料表的呼叫不會畫出來；截斷時哪些節點被留下來只看 id 的順序。

**落點**　`crates/core/src/trace/impact_graph.rs` 的 `ImpactGraph::new`、`crates/core/src/trace.rs` 的 `collect_change_nodes`、`collect_table_paths`

## 9.7 Compilation 用 build 重播，不用 MSBuildWorkspace

**決定**　照 Projections 的 .NET helper：跑專案自己的 `dotnet build`，用 `-getItem:CscCommandLineArgs` 拿到 csc 參數，再用該 SDK 自帶的 Roslyn 重建 Compilation。

**為什麼**　`MSBuildWorkspace` 常遇到 MSBuild 版本衝突和載入失敗；build 重播拿到的 Compilation 跟真正編譯時一模一樣，source generator 也會跑。

起 `dotnet build` 之前，會先清掉 `MSBuildExtensionsPath`、`MSBuildSDKsPath`、`MSBUILD_EXE_PATH`、`MSBuildLoadMicrosoftTargetsReadOnly`、`DOTNET_HOST_PATH`。extractor 如果是從另一個 MSBuild 底下跑起來的（例如 `dotnet test`），會繼承到上層 SDK 的路徑。被分析的 repo 選到另一版 SDK 時，兩版會混在一起，build 就壞了。CI 上 `dotnet test` 用的是 SDK 10，fixture 沒有 global.json，選到的是 SDK 11.0.100，結果每個專案都失敗。

**代價**　需要 .NET SDK 8.0.100 以上（`-getItem` 需要 MSBuild 17.8）；`net462` 這類無法在 Linux build 的專案分析不到。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Reader/BuildReplay.cs`、`Reader/CompilationFactory.cs`；做法參考 githubnext/projections 的 `packages/extractors/dotnet-support/`（MIT）

## 9.8 命名照 Rust 慣例，不照 C# 的 Get／Find 規則

**決定**　Rust 這邊：屬性類的 getter 不加前綴、可能沒有的用 `find_` 回 `Option`、用 key 取值的 `get()` 回 `Option`。C# extractor 照 .NET 慣例。

**為什麼**　作者在 C# 專案的規則是「`Get` 一定拿得到」，Rust 標準庫的 `get()` 卻回 `Option`，意思剛好相反。開源後的讀者多半熟悉 Rust 慣例，照 C# 的規則會誤導他們。

**代價**　兩種語言的命名規則不同，在兩邊之間切換時要留意。

**落點**　`.claude/skills/rust-coding/SKILL.md` 第 4 節、`xtask/src/rules/function_naming.rs`

## 9.9 關掉 clippy 的 missing_errors_doc、missing_panics_doc

**決定**　`Cargo.toml` 的 `[workspace.lints.clippy]` 把這兩條設成 `allow`。

**為什麼**　它們要求 doc comment 寫 `# Errors`、`# Panics` 段落，跟「doc comment 只寫是什麼、最多 2 行」衝突。

**代價**　函式會回哪些錯誤，只能從回傳的錯誤型別看，doc 裡不會寫。

**落點**　`Cargo.toml` 的 `[workspace.lints.clippy]`

## 9.10 巢狀門檻設 3

**決定**　`clippy.toml` 的 `excessive-nesting-threshold = 3`。

**為什麼**　規則是「`if`／迴圈／`match` 最多疊 2 層」。實測（2026-12-06，clippy 1.100.1）：`if` 疊 2 層不紅、疊 3 層紅，門檻 3 剛好對上。

**代價**　clippy 算的是區塊深度，跟作者在 C# 專案自寫的 analyzer 算法不完全一樣，邊界情況可能有出入；升 Rust 版本時要重測一次。

**落點**　`clippy.toml`

## 9.11 模組分層表用 `&'static` 常數

**決定**　`xtask/src/crate_layers.rs` 的 `CrateLayers` 用 `&'static str` 和 `&'static [...]` 欄位，寫成編譯期常數表。

**為什麼**　分層表是寫死在程式裡的設定，`&'static` 指向編譯期就存在的字串，不會有生命週期的問題。改成 `String`、`Vec` 就不能寫成 `const`。

**代價**　「struct 不放引用」這條規則多了一個例外，只限編譯期常數表。

**落點**　`xtask/src/crate_layers.rs` 的 `CrateLayers`、`xtask/src/module_layers.rs` 的 `MODULE_LAYERS`、`.claude/skills/rust-coding/SKILL.md` 第 3 節

## 9.12 GraphQL resolver lambda 各自是一個入口

**決定**　在名字以 `GraphType` 結尾的型別裡，傳給 `Resolve`、`ResolveAsync` 等方法的 lambda，各自成為一個 symbol，種類 `resolver`，入口種類 `graphql`，路由是「GraphQL 型別名.欄位名」，例如 `Query.orders`。GraphQL 型別名取建構子裡的 `Name = "Query"`，沒有就用 class 名去掉結尾的 `Type`（`OrderType` → `Order`）；symbol 的名字仍是「class 名.欄位名」。欄位名從呼叫鏈上的 `Field("name")`、`Name("name")` 或 `Field(x => x.Name)` 讀出來。

**為什麼**　GraphQL.NET 的欄位都寫在型別的建構子裡，一個建構子可能有幾十個 resolver。整個建構子當成一個入口的話，改了任何一個欄位，報告都只會說「這個型別受影響」，看不出是哪個欄位。PoC 驗證的 repo 有 1,232 個 resolver。路由用 GraphQL 的型別名而不是 C# 的 class 名，前端送出的 `query { orders }` 才對得上 `Query.orders`。

**代價**　判斷靠名字（`GraphType` 結尾、`Resolve` 開頭的方法），不認得 GraphQL.NET 以外的寫法；同一個建構子裡欄位名重複時，id 會加 `#2`、`#3`，欄位順序一換就會被當成刪除加新增。`Name` 用變數或常數指定時讀不到，會退回 class 名的規則，前端的 GraphQL 請求就對不上。建構子本身的 body hash 不含 resolver lambda，改 resolver 不會讓建構子被算成改動。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/ResolverLambdas.cs`、`GraphTypeNames.cs`、`CompilationWalker.cs` 的 `WalkResolver`、`BodyHasher.cs`

## 9.13 把方法當參數傳也算一條邊

**決定**　沒有被呼叫、但解析得到一般方法的名稱（`Load(repo.GetAsync)`、`Select(Map)`），記成一條 `calls` 邊，resolution 是 `delegate`。attribute 裡的名稱、`nameof`、建構子、lambda、local function 不算。

**為什麼**　PoC 驗證的 repo 用 `Accessor.LoadAsync(repo.GetUsersByUserIdsAsync, ...)` 這種寫法批次載入資料，只看 `x.Foo()` 的話，resolver 到 repository 這段會整條斷掉。HEAD 上有 601 條這種邊。

**代價**　方法被當參數傳，不代表一定會被呼叫；報告會多出少數實際上走不到的路徑。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/ReferenceCollector.cs` 的 `IsMethodGroup`

## 9.14 用 `git archive` 抽檔，build 只取 csc 參數、不編譯

**決定**　`digua analyze` 用 `git archive` 把兩個版本抽到暫存目錄。extractor 對每個專案跑 `dotnet build -t:Compile -p:BuildProjectReferences=false -p:SkipCompilerExecution=true`：只跑到產生 csc 參數，不實際編譯，也不去 build 它引用的專案。之後依引用順序建 Compilation，被引用的先建；csc 參數裡指向 repo 內其他專案輸出、但檔案不存在的引用，改用那個專案在記憶體裡的 Compilation。被當成分析器或 source generator 引用的 repo 內專案，另外真的編譯一次，才有 dll 可以載入。

**為什麼**　`git archive` 一樣不動被分析 repo 的工作目錄，又比 bare repo 加 `cat-file` 簡單。原本每個專案跑 `-t:Rebuild`，引用越多的專案，它依賴的專案就被重新編譯越多次，一個版本就要好幾分鐘到十幾分鐘。不編譯之後，每個專案只剩還原套件和跑到 `CoreCompile` 的時間。用 `-t:Compile` 而不是 `-t:Build`，是因為不編譯就沒有 dll，`Build` 後面複製輸出檔的步驟會失敗；另外 `-getItem` 一定要配 `-t`，沒指定 target 時 MSBuild 只做評估、不會跑任何 target。

**代價**　repo 內的 source generator 專案要真的編譯，這段沒有 fixture 測試；跳過編譯也就看不到 build 時期才發生的錯誤，被分析的版本要是根本編譯不過，報告不會知道。暫存目錄放的是完整的檔案樹，大 repo 會吃磁碟。

**落點**　`crates/cli/src/git.rs` 的 `export_tree`、`extractors/csharp/src/Digua.Extractor.CSharp/Reader/BuildReplay.cs` 的 `CreateBuildArguments`、`Reader/AnalyzerProjects.cs`、`Reader/CompilationOrder.cs`、`Reader/CompilationFactory.cs` 的 `CreateReference`

## 9.15 SQL 的操作看語句開頭，表名交給 sqlparser 的走訪

**決定**　一條 SQL 語句的操作看它印回文字後的第一個關鍵字（`SELECT`、`INSERT`、`UPDATE`、`DELETE`、`WITH`、`REPLACE`）；表名用 `sqlparser` 的 `visit_relations` 收集，第一個表是那條語句的目標，其他的都算 `SELECT`。`WITH …` 後面接 `INSERT`、`UPDATE`、`DELETE` 時，操作和目標看後面那一句，`WITH` 裡查的表算 `SELECT`。解析前先把 Dapper 的 `IN @Ids` 改成 `IN (@Ids)`；解析失敗時，拿掉單獨成一個字的佔位符（`... WHERE x = @y __digua_hole__`）再解析一次；還是失敗才用關鍵字掃 `FROM`、`JOIN`、`INTO`、`UPDATE` 後面的名稱，標成 `heuristic`（掃法見 9.91）。表名整段是佔位符（`__digua_hole__`、`adexchange.__digua_hole__`）的不算表；只有一部分是佔位符的（`report_day___digua_hole__`）印成 `report_day_*`，當成一組分表。欄位也一樣：整個是佔位符的不算。schema 是資料庫系統自己的（`information_schema`、`performance_schema`、`mysql`、`sys`、`pg_catalog`，不分大小寫）的表不算：那是查權限、查設定用的系統檢視表，不是應用程式的資料，畫在資料庫區只會讓人以為多了一張表（驗證的 repo 在 migrate 前查 `information_schema.USER_PRIVILEGES` 確認帳號權限）。資料表存取和欄位存取都套這條規則。

**為什麼**　`sqlparser` 的 AST 幾乎每個版本都在改，`Update`、`Insert` 的欄位名換過好幾次；看開頭關鍵字和走訪 relation 都是穩定的 API。PoC 驗證的 repo 有 364 處 `IN @Ids`，不先改寫就全部解析失敗。

**代價**　CTE 的名字也會被當成表；`INSERT ... SELECT` 這類語句，只有第一個表會被記成寫入。

**落點**　`crates/core/src/trace/sql.rs` 的 `parse_table_accesses`、`parse_statements`、`split_common_tables`、`remove_standalone_holes`、`is_application_table`、`is_system_table`、`sql/column_reader.rs` 的 `parse_column_usages`、`deduplicate_columns`、`rewrite_list_parameters`、`sql/keyword_scan.rs` 的 `collect_keyword_accesses`

## 9.16 publish 用 curl 打 API（已隨 CI 整合拿掉，見 9.54）

**決定**　`digua publish` 用 `curl` 打 GitLab Notes API 和 GitHub Issue comments API，不在 Rust 裡加 HTTP 套件。token 寫進暫存的 header 檔，用 `--header @檔案` 交給 curl。

**為什麼**　Rust 的 HTTPS 套件會帶進 TLS 的實作和憑證清單，授權和建置都變複雜；CI image 本來就有 curl。header 檔讓 token 不會出現在 process 清單裡。

**代價**　執行環境要有 curl；HTTP 這段沒有單元測試，只用假的 GitLab 伺服器驗證過一次（新增、原地更新、token 錯誤三種情況）。

**落點**　程式已隨 9.54 刪除，原本在 cli 的 forge 模組

## 9.17 sqlparser 關掉 recursive-protection

**決定**　`sqlparser` 只開 `std` 和 `visitor`，不開預設的 `recursive-protection`。

**為什麼**　那個功能會帶進要用 C 編譯器的 `psm`，編 musl 靜態執行檔時就得在建置環境裝 `musl-gcc`。關掉之後整個專案是純 Rust，任何地方都能直接編。

**代價**　極深的巢狀 SQL 可能把 stack 用光；一般 Dapper 寫的 SQL 不會有這種深度。

**落點**　`crates/core/Cargo.toml`

## 9.18 總覽表只列會寫入的表

**決定**　報告的總覽表，每個改動只列會寫入的表（`INSERT`、`UPDATE`、`DELETE`），只讀的表寫成「另讀 N 張」；完整的表清單分成「會寫入的表」和「只讀取的表」兩段。

**為什麼**　往下走會經過很多查詢用的程式，PoC 驗證時一個新增 AdGroup 的 method 就碰到 40 幾張表，大多只是讀取。reviewer 最在意的是會寫入哪些表。

**代價**　只讀的表要往下翻才看得到名稱。

**落點**　`crates/core/src/summary.rs` 的 `describe_tables_briefly`、`render_report_tables`

## 9.19 前端請求用根欄位和路徑對上後端入口

**決定**　`digua-core` 在分析時把快照裡的 `outbound_requests` 接到後端入口，產生 `requests` 邊。GraphQL：query 接 `Query.<根欄位>`、mutation 接 `Mutation.<根欄位>`。HTTP：method 要相同（後端沒標 verb 的 `ANY` 都算），path 逐段比對；後端的 `{id}`、前端的 `*` 都算對上，`{*rest}` 吃掉剩下的段；前端可以多一段前綴（例如 `/api`），開頭是 `*`（base URL 算不出來）時這段可以不算；至少要有一段字面相同才算對上。往上追時，走到後端入口之後只沿著 `requests` 邊繼續往前端走。

**為什麼**　兩個 extractor 各自只看得到自己的語言，接線放在 Rust 才能在同一張圖上看到前後端。路徑比對放寬，是因為前端的 base URL 和 proxy 前綴通常寫在設定檔或環境變數裡，靜態分析拿不到。「至少一段字面相同」是為了擋掉 `GET /{**path}` 這種 SPA fallback，不然它會接上所有 GET 請求。過了後端入口只走 `requests` 邊，是為了不讓「呼叫這個 controller 的其他入口」混進報告。

**代價**　放寬的比對會多接：`/orders/*` 同時對上 `/orders/{id}` 和 `/orders/search`；前端多出來的那段前綴不檢查內容。巢狀的 GraphQL 欄位接不到（11.15）。

**落點**　`crates/core/src/link.rs` 的 `link_requests`、`is_path_matching`；`crates/core/src/trace.rs` 的 `collect_unvisited_callers`

## 9.20 TypeScript extractor 用 TypeScript 6.0.3 的 Compiler API

**決定**　`extractors/typescript` 用 `typescript` 6.0.3（`package.json` 鎖確切版本），GraphQL 文件用 `graphql` 16 解析，esbuild 打包成單一 `.cjs` 檔，用 `node` 執行。

**為什麼**　npm 上最新的 7.0.2 是 Go 寫的原生版本，套件沒有 `main`，也沒有 JavaScript 的 Compiler API；6.0.3 是最後一個有 API 的版本。打包成一個檔，CI 不用 `npm install`。`graphql` 17 要 Node 22，GitLab 範本在 .NET SDK image 裡用 apt 裝到的是 Node 20，所以用 16。

**代價**　停在 6.x，之後 TypeScript 加的新語法這版不認得；要等原生版提供 API，或改走它的 language server。bundle 約 9.6 MB。

**落點**　`extractors/typescript/package.json`、`extractors/typescript/src/reader/program-factory.ts`

## 9.21 一個 TypeScript extractor，框架各寫一層轉接

**決定**　不是每個框架各寫一個 extractor。import 解析、型別推導、呼叫指向哪個函式交給 Compiler API，React、Vue 共用；框架之間不同的只有「什麼算元件」「元件之間怎麼引用」「route 怎麼宣告」。第一版只有 React：元件是名字大寫開頭（或 `default`、`render`）而且有 JSX 的函式；JSX 標籤是 `renders` 邊；react-router 的 `<Route>`（含巢狀與 `index`）和傳給 `createBrowserRouter`、`useRoutes` 的 route 物件是頁面入口，外層 layout 的元件也算進每個子頁面。

**為什麼**　難的部分（型別、path alias、re-export、`lazy(() => import(...))`）只寫一次，加框架時只補框架自己的規則。

**代價**　只抽出了一半。路由已經走 `EntrypointRule`（`jsx-route-rule.ts`、`route-object-rule.ts`），加 Vue Router 是多寫一組 rule；但「什麼算元件」「JSX 標籤是 `renders` 邊」還直接寫在 `declared-symbol.ts`、`reference-collector.ts`，加 Vue 之前要先抽出來。

**落點**　`extractors/typescript/src/collectors/route-definition.ts` 的 `EntrypointRule`、`route-collector.ts` 的 `ENTRYPOINT_RULES`、`jsx-route-rule.ts`、`route-object-rule.ts`、`declared-symbol.ts`、`reference-collector.ts`

## 9.22 TypeScript extractor 不需要被分析 repo 的 `node_modules`

**決定**　Program 開 `noLib`、`types: []`，不讀 `node_modules` 裡的型別。TypeScript 內建的工具型別（`Partial`、`Required`、`Readonly`、`Pick`、`Record`、`Exclude`、`Extract`、`Omit`、`NonNullable`、`Parameters`、`ReturnType`、`InstanceType`、`Awaited`）另外用一份內嵌的宣告補上，以虛擬的 `.d.ts` 加進 Program，透過 `Pick<Api, 'load'>` 這類型別呼叫介面方法才接得到介面。第三方函式庫的呼叫靠名字認：`gql`／`graphql` tag（沒有 tag 的字串，開頭是 `query`／`mutation`／`subscription` 而且解析得過，也算 GraphQL 文件）、`fetch`、`axios` 和 `axios.create` 建出來的變數、`Route`、`createBrowserRouter`／`useRoutes`。只有 repo 內的 import（相對路徑）解析失敗才記成 `unresolved-symbol`。找得到 tsconfig、jsconfig 就照它建 Program，並跟著 project references 找下去；沒有的 `package.json` 資料夾，當成 `allowJs` 的專案分析。測試檔（`*.test.*`、`*.spec.*`、`__tests__`、`__mocks__`）不分析，跟 C# 略過測試專案一樣（這一句已被 9.121 取代：測試照樣讀，只收引用，由 core 分出去算覆蓋）。

**為什麼**　CI 用 `git archive` 抽出的版本沒有 `node_modules`；跑 `npm install` 很慢、要連 registry，還會執行套件的 install script。很多 React 專案只寫 `.jsx`，根本沒有 tsconfig。

**代價**　靠名字認：axios 換名字 import、自己包一層 HTTP client、自己包的 route 元件都認不到（11.16、11.17）。呼叫第三方套件的地方不會出現在圖上，只有幾個已知的 SDK 會記成外部呼叫（9.36）。內嵌宣告只補工具型別，`Array`、`Promise` 這些全域型別還是沒有，經過它們拿到的值（例如 `Promise<Api>` 等到的結果）型別一樣是 `any`。

**落點**　`extractors/typescript/src/reader/program-factory.ts` 的 `ANALYSIS_OPTIONS`、`createAnalysisProgram`、`utility-types.ts` 的 `UTILITY_TYPES_TEXT`、`project-discovery.ts`、`extractors/typescript/src/collectors/http-requests.ts`、`graphql-tags.ts`、`route-collector.ts`

## 9.23 TypeScript 只有模組最上層的宣告是 symbol

**決定**　模組最上層的 function、指定給 const 的函式（含 `memo(...)`、`lazy(...)` 這種包一層的）、最上層物件裡的函式（`orderApi.update`）、class 成員、`gql` 文件各是一個 symbol；模組載入時就呼叫函式算出值的 const 也是（9.49）。函式裡面再定義的函式（事件處理、`useCallback`）不算，裡面的呼叫算在外層的 symbol 上。

**為什麼**　元件裡的 handler 沒有穩定的名字，拆成 symbol 的話，改名或換位置就被當成刪除加新增；算在元件上，改 handler 就是改元件，報告也比較好懂。

**代價**　大元件裡改了任何一個 handler，整個元件都算改動，往上追到的頁面是整個元件出現的頁面。

**落點**　`extractors/typescript/src/collectors/declared-symbol.ts` 的 `listDeclaredSymbols`

## 9.24 HotChocolate 的 resolver：annotation 寫法是 public 方法，code-first 寫法是 lambda

**決定**　HotChocolate 用 annotation 寫法時，下面這些 class 裡的 public 方法各是一個 `graphql` 入口，symbol 種類是 `resolver`：用 `AddQueryType<T>()`、`AddMutationType<T>()`、`AddSubscriptionType<T>()` 註冊的 class；標了 `[QueryType]`、`[MutationType]`、`[SubscriptionType]` 的 class；`[ExtendObjectType("Query")]`（或 `typeof(T)`、`ExtendObjectType<T>`）擴充的 class；`[ObjectType<T>]`、`[ObjectType]` 的 class。路由是「GraphQL 型別名.欄位名」：型別名是根型別名，或被擴充的型別的 `[GraphQLName]`、class 名；欄位名取 `[GraphQLName]`，沒有就照 HotChocolate 的慣例，方法名去掉開頭的 `Get` 和結尾的 `Async`，第一個字小寫。`[GraphQLIgnore]` 的方法不算。code-first 寫法（繼承 `ObjectType<T>`、`ObjectType`、`ObjectTypeExtension`，或 `[ObjectType<T>]` class 的 `Configure`）裡，傳給 `Resolve`、`ResolveWith` 的 lambda 照 9.12 的方式各自是一個 resolver；欄位名從 `Field("x")` 或 `Field(x => x.Prop)` 讀，型別名依序取 attribute 或根型別註冊、`descriptor.Name(...)`、`ObjectType<T>` 的 `T`，最後是 class 名去掉結尾的 `Type`。

**為什麼**　HotChocolate 的欄位就是一般的方法，不像 GraphQL.NET 寫成 lambda，所以直接把方法標成入口，路由用 GraphQL 的名字，前端的根欄位才對得上（9.19）。註冊根型別的呼叫跟 class 不在同一個檔，所以每個 Compilation 先掃一次 `AddQueryType<T>()` 這類呼叫。

**代價**　判斷靠 attribute 和方法的名字，不引用 HotChocolate 的組件。`Resolve(方法名)` 直接傳方法、`AddQueryType(d => ...)` 在註冊時直接寫欄位，這兩種認不到（11.20）。根型別在別的專案註冊時，只有那個專案的 Compilation 知道它是根型別。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/HotChocolateResolvers.cs`、`HotChocolateRoots.cs`、`ResolverLambdas.cs`、`CompilationWalker.cs` 的 `WalkMember`、`FindResolverTypeName`

## 9.25 前端的網址、route 設定、包裝函式，用靜態推算追值

**決定**　TypeScript extractor 用同一套推算（`static-values.ts`）追值。推算的結果是一組候選值（最多 32 個），認得：常數（字串和數字）、常數物件的屬性、`obj[key]`（key 算不出來就取每一個屬性）、`?:`（條件算不出來就兩邊都算）、`??`、`||`、`let` 和它之後的 `=`、`+=`、解構（含 `...rest`）、`map` callback 的參數、函式參數（呼叫端沒傳就用預設值）、`陣列.join(sep)`（陣列字面值，含 `...` 展開）、repo 裡函式的回傳值（把參數對到傳入的值再推算）、class 的欄位（初始值、建構子裡的 `this.x = ...`、`new` 的時候傳的參數）、嵌入的 `gql` 文件。四個地方用到它：

- `陣列.map(({ path, component: Page }) => <Route path={path} element={<Page />} />)`：對陣列的每個元素各展開一個 route，`map` 裡再 `map` 也照樣展開；沒有元件的元素不算頁面
- 頁面元件裡的 `<Routes>`、`useRoutes`：所有檔案分析完之後，找出會畫到這個元件的 route 裡最近的幾個（底下沒有別的候選），各接一次它們的路徑（去掉結尾的 `/*`），所以同一個元件掛在幾個地方就有幾個頁面
- 包裝函式：網址取自參數，而且把參數換成萬用段之後整個網址都算不出來，或參數名字看起來就是網址（`url`、`path`、`endpoint`……），或網址用到 class 的 `this.x`，就當成包裝函式。它自己不送請求，呼叫它的地方把實際傳的字串和 `method` 代進去；`this.x` 從呼叫的物件找回 `new` 的那一行。包裝函式呼叫包裝函式、透過區域物件（`send({ path })`）傳下去，都會跟著追
- GraphQL 文件：用參數組出欄位名的函式（`` gql`mutation { ${name}(...) }` ``）也當成包裝函式，由呼叫端代入；解析失敗時把算不出來的部分拿掉再解析一次，還是不行，就把引數值位置（`take: *`、`eq: *`）換成 `null` 再試。參數是陣列、文件裡寫 `fragments.join('\n')` 的，由呼叫端代入陣列再接起來；用解構參數收物件的建構函式，呼叫端傳的物件（含從外層參數轉傳的簡寫屬性）一樣代得進去

**為什麼**　驗證時兩個真實前端都用到這些寫法：route 用設定陣列產生、頁面裡再分一層 `<Routes>`、HTTP 呼叫都經過自己的 `apiRequest`、GraphQL 欄位名用設定物件或參數組出來。不追的話，大部分頁面收在一個 `/*` 裡，HTTP 請求全部是動態網址。追完之後，一個前端的動態斷點從 10 處降到 3 處（兩處是下載使用者圖片的網址，一處是 `reduce` 組出來的查詢），另一個從 1 處降到 0 處。後來補上 `join`、預設值、數字常數與 `null` 補位，驗證用的前端多接上 18 個 GraphQL 請求（共用 fragment 的 mutation 建構函式、分頁查詢的 `take: ${PAGE}`），沒有任何請求消失；放寬偵測後多認到的文件裡，只有 1 份選取集整段由 `map(...).join` 組出來，記成斷點。

**代價**　不執行程式，所以 `reduce`、迴圈、`map`／`filter` 算出來的陣列再 `join` 組出來的值，以及從 API 拿到的資料，都算不出來（11.16）。候選值超過 32 個會截掉。從多個候選值展開出來的請求會標 `speculative`，接得上後端就照接，接不上就當成不存在的組合，不算進「對不上」；代價是這種請求要是真的打到不存在的端點，報告也不會說。包裝函式的判斷有一部分靠參數名字，名字取得不像網址、前面又有固定前綴的包裝函式（`fetch('/api/' + id)`）會被當成一般函式，自己送出 `/api/*` 的請求。分析時間比只看字面值多（兩個前端各約 30 到 50 秒，機器忙的時候會更久）。

**落點**　`extractors/typescript/src/collectors/static-values.ts`、`jsx-route-rule.ts` 的 `expandMapBindings`、`route-mounts.ts` 的 `resolveRouteMounts`、`request-forwarders.ts` 的 `isForwardingUrl`、`graphql-requests.ts` 的 `emitGraphqlRequests`

## 9.26 ASP.NET Minimal API 的端點是入口

**決定**　`MapGet`、`MapPost`、`MapPut`、`MapDelete`、`MapPatch` 的第二個參數是 handler：傳 lambda 時，lambda 自己是一個 symbol（id 後面接 `#endpoint(路由)`），入口種類 `http`；傳方法名時，那個方法就是入口。路由是第一個參數的常數值，前面接上 `MapGroup("/前綴")` 的前綴，`MapGroup` 的結果存在區域變數裡也追得到。每個 Compilation 先掃一次這些呼叫。

**為什麼**　驗證時一個後端的 HTTP 端點全部用 Minimal API 寫，前端打過去的請求一個都接不上。

**代價**　路由不是常數時寫成 `*`；`MapMethods`、`MapFallback`、從擴充方法回傳的 group 認不到。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/MinimalApiRoutes.cs`、`CompilationWalker.cs` 的 `WalkEndpointHandler`

## 9.27 呼叫 DataLoader 的 `LoadAsync` 接到批次方法

**決定**　呼叫 `LoadAsync`、`LoadRequiredAsync` 時，如果 receiver 的型別（或它的基底）有 repo 裡寫的 `LoadBatchAsync`、`LoadGroupedBatchAsync`、`LoadSingleAsync`，就加一條 `delegate` 邊過去。receiver 是 `IXxxDataLoader` 這種 HotChocolate 產生的介面時，接到標了 `[DataLoader]`、名字照 HotChocolate 的規則對得上的方法（`GetXxxAsync` 對 `XxxDataLoader`）。

**為什麼**　DataLoader 的批次方法是框架呼叫的，靜態分析只看得到 `LoadAsync`。驗證時一個改到 DataLoader 的 MR，43 個改動有 32 個因此追不到入口。

**代價**　靠方法名和命名規則，自己改過 DataLoader 名字的認不到。`delegate` 邊不保證那次請求真的會觸發批次。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/DataLoaderBatches.cs`、`ReferenceCollector.cs` 的 `CollectInvocation`

## 9.28 巢狀 GraphQL 欄位照欄位型別接到 resolver，查不到型別才看欄位名

**決定**　TypeScript extractor 把 GraphQL 文件裡每個巢狀欄位的路徑（`formInstance.cells.fieldCode`，fragment 會展開）寫進 `nested_fields`。C# extractor 另外輸出 `graphql_fields`：HotChocolate schema 裡每個物件型別的欄位回傳什麼型別（拆掉 `Task`、清單、nullable、`NonNullType`、`ObjectType<T>`）。resolver 方法看回傳型別；descriptor 的 `Field(...)` 先看 `.Type<T>()`，再看 `Field(x => x.Prop)` 的屬性型別，再看 `ResolveWith` 呼叫的方法；一般屬性看屬性型別，從 resolver 回傳的型別一路往下收。回傳 `object` 的 resolver lambda 不收，寧可少也不猜。接線時從根欄位的回傳型別開始，沿著路徑一層層查型別，只接「最後那層型別.欄位名」這個 resolver；路徑中間有一層查不到型別，才退回舊做法：只看最後一段的欄位名，接到所有非 `Query`／`Mutation`／`Subscription` 型別上同名的 resolver。巢狀欄位接到的 resolver 不算進「前端送出的請求」的數量，也不列成對不上。路徑最後一段是 `graphql` 的 HTTP 請求是 GraphQL 的傳輸通道，不接也不計數；`__type`、`__typename` 這類 `__` 開頭的 introspection 欄位不算成請求。

**為什麼**　HotChocolate、GraphQL.NET 的巢狀欄位常有自己的 resolver（`[ObjectType<T>]` 的方法），改了它要追得到用到那個欄位的前端頁面。原本只看欄位名，MR 頁畫完整路徑後，接錯的每個 resolver 都會長出一整串呼叫和資料表：驗證的 repo 裡，一支查詢實際只會跑到 5 個 resolver，卻因為 `updatedAt`、`forms` 這類常見欄位名接上了 17 個，那一頁的後端樹邊數從 51 膨脹到 162。型別表不用重建整份 schema，只收 resolver 回傳型別看得到的那些型別。巢狀欄位大多是一般屬性，沒有 resolver，算進對不上的清單只會是雜訊。

**代價**　型別表只認 HotChocolate；GraphQL.NET、自己寫的 descriptor 改了型別、介面或 union 型別（`... on X`）都查不到，那一段退回看欄位名，同名的 resolver 會一起接上（11.15）。

**落點**　`extractors/typescript/src/collectors/graphql-requests.ts` 的 `collectFieldPaths`、`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/GraphqlFieldTypes.cs`、`GraphqlTypeNamer.cs`、`crates/core/src/link/nested_fields.rs` 的 `match_nested_fields`、`find_parent_type`、`crates/core/src/link.rs` 的 `is_graphql_transport`

## 9.29 HTML 報告是一個自帶資料的檔案，用 Cytoscape.js 畫

> 畫圖的部分已被 9.33 取代：viewer 改用 Vue 3 和 Vue Flow，Cytoscape.js 和 dagre 都拿掉了。「一個檔案打開就能看、範本 commit 進 repo」照舊，嵌進去的資料現在是壓縮過的 ViewData（9.47）。

**決定**　`digua analyze` 多寫一個 `report.html`：左邊是改到的檔案樹，右邊是由上到下分層的影響圖，可以縮放平移、找節點（`/`）、點兩個節點追出中間的路徑（`R`）、點節點看詳細資料、依層隱藏、看小地圖、切換明暗主題。圖用 Cytoscape.js 畫，dagre 由上到下排版。圖上預設畫多少東西見 9.32。前端程式在 `viewer/`，用 esbuild 打包，和 CSS 一起內嵌成 `crates/cli/assets/report-template.html` 並 commit 進 repo；Rust 用 `include_str!` 把範本編進執行檔，執行時把 `impact.json` 的內容塞進 `__DIGUA_DATA__`（現在先壓縮再嵌，見 9.47）。GitLab 範本的報告連結改指向 `report.html`。

**為什麼**　這個做法是參考 archify：一個檔案打開就能看，不用安裝、不用連網，CI artifact 直接點開。資料是靜態分析算出來的，不靠 AI 產生，所以同一個版本畫出來的圖每次都一樣。範本 commit 進 repo，是為了讓 build Rust 不需要 Node；CI 的 `viewer` job 會重新打包、比對，範本跟原始碼不一致時會擋下來。

**代價**　每份 `report.html` 約 500 KB，大部分是 Cytoscape.js；repo 裡多一個產生出來的檔案，改 viewer 之後要記得重新打包。節點上千個的時候，dagre 排版要等幾秒。為了自動測試，頁面在 `window.__diguaCy` 放了 Cytoscape 物件的參照。

**落點**　`viewer/src/`、`viewer/scripts/build-template.mjs`、`crates/cli/assets/report-template.html`、`crates/cli/src/report.rs` 的 `render_html`、`crates/cli/assets/THIRD-PARTY-NOTICES.md`

## 9.30 EF Core 的讀寫換成等價的 SQL，交給同一套表名解析

**決定**　C# extractor 把 EF Core 的存取寫成 `db_access`：讀 `DbContext` 上的 `DbSet<T>` 屬性或呼叫 `Set<T>()` 是 `SELECT * FROM 表`；對 `DbSet<T>` 或 `DbContext` 呼叫 `Add`、`AddRange`、`Attach` 是 `INSERT`，`Update` 是 `UPDATE`，`Remove`、`RemoveRange` 是 `DELETE`；查詢上的 `ExecuteUpdate(Async)`、`ExecuteDelete(Async)` 是 `UPDATE`、`DELETE`。表名依序取 `ToTable("x")`（看 receiver 是哪個 `EntityTypeBuilder<T>`；有第二個參數 schema 時寫成 `schema.x`）、entity 上的 `[Table("x")]`（有 `Schema = "schema"` 時一樣寫成 `schema.x`）、`DbContext` 上 `DbSet` 屬性的名字，最後才是 class 名；設定常寫在另一個專案，所以先掃過所有 Compilation。連線的線索寫成 `ef-core:<DbContext 名>`。每筆存取另外記 `via`：經過的 `DbSet` 屬性 id（例如 `cs:Shop:P:Shop.Store.ShopDbContext.Orders`）。直接讀 `DbSet` 屬性時就是那個屬性；`Set<T>()`、`db.Add(x)`、查詢上的 `ExecuteDelete` 從實體型別反查宣告它的 `DbSet`，同一個實體出現在兩個 `DbContext` 時不猜、不記。系統地圖和 MR 頁的後端呼叫樹都照第 8 章「圖上的線」，有 `via` 的存取畫成「方法 ─讀／寫→ `DbContext` 的那個 `DbSet` ─對應→ 資料表」，沒有的（手寫 SQL）照舊直接接到表；改動碰到哪些表、哪些欄位照舊算在寫查詢的方法上。

**為什麼**　驗證的 HotChocolate 後端全部用 EF Core，原本報告上一張表都沒有。換成 SQL 字串，Rust 那邊的表名解析、讀寫分類、影響圖都不用改。

**代價**　先查出來、改了屬性、再 `SaveChanges` 的寫入不會變成 `db_access`，只有路徑清單照 9.150 補上，其他地方仍算讀取（11.21）。命名慣例（例如 snake_case）、`HasDefaultSchema` 這類全域設定不會套用。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/EfCoreModel.cs` 的 `FindDbSetId`、`EfCoreAccessCollector.cs`、`ReferenceCollector.cs` 的 `CollectNode`、`crates/core/src/view/architecture/system_map_builder.rs` 的 `map_edge_use`、`member_placement.rs` 的 `MEMBER_PREFIXES`、`crates/core/src/trace/impact_graph.rs` 的 `build_table_edges`、`create_db_set_node`、`crates/core/src/graph/code_graph.rs` 的 `CodeGraph::find_db_set`、`crates/core/src/view/review/table_merge.rs` 的 `list_edge_tables`

## 9.31 沒寫路由範本的 Controller action 用慣例路由

**決定**　Controller action 的 class 和方法上都沒有路由範本時，用 MVC 的慣例路由產生路徑：範本從 `MapControllerRoute(name, pattern)` 的常數讀，找不到就用 ASP.NET Core 的預設 `{controller=Home}/{action=Index}/{id?}`；`{controller}` 換成去掉 `Controller` 的 class 名，`{action}` 換成去掉結尾 `Async` 的方法名，選填的段（`{id?}`）拿掉。`[action]` token 也照同樣的規則去掉 `Async`。

**為什麼**　驗證的後端有一組登入相關的 Controller 只標 `[HttpPost]`、沒有範本，原本路由寫成 `POST TokenController.Session`，前端打的 `POST /Token/Session` 接不上。

**代價**　只取第一個 `MapControllerRoute`；有好幾條慣例路由、或用 area 的專案，路徑可能不對。關掉 `SuppressAsyncSuffixInActionNames` 的專案，action 名字會多算掉 `Async`。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/ConventionalRoutes.cs`、`ControllerActionRule.cs` 的 `ResolveHttpRoute`

## 9.32 影響圖預設只畫摘要，其他的點了才展開

> 已被 9.34 取代：Vue 版的 viewer 改成以頁面或 API 為單位看影響。這一條留著，是為了記得舊版為什麼這樣做。

**決定**　選一個改動時，圖上只畫：
- 改動本身。
- 它影響的入口：同一個路徑只算一次，頁面排前面，最多 6 個，多的收成一個「還有 N 個入口」節點。
- 它會寫入的表。

入口到改動之間畫一條虛線，標「經過 N 層」，點了才把中間那幾層展開。只讀不寫的表收成「另外讀 N 張表」。「完整呼叫圖」要另外按，超過 150 個節點時先確認。

節點都是兩行：第一行是路徑或方法名，超過 36 字從前面截掉；第二行是種類或「入口數」這類摘要。縮放有下限，字會小到看不清楚時，不再縮小，改成拖曳或方向鍵平移。

左邊照 GitHub MR 的檔案樹排：改動依所在檔案分資料夾，只有一個子資料夾的層會併成一行，每層標改動數。點檔案只看那個檔案的改動，勾選可以疊加。圖例、追路徑、小地圖、明暗主題、快捷鍵都收進「說明」面板；小地圖預設關閉。

**為什麼**　一次把改動的整個呼叫子圖畫出來，在真實的 MR 上常常是上百個節點，排版後字小到看不見，連要放大哪裡都找不到。reviewer 第一個想知道的是「哪些頁面和 API 會受影響、會不會寫到哪張表」，中間經過哪些方法是第二步才要看的。版面參考 archify 的生命週期圖：一張圖控制在十個節點左右，每個節點帶一行短說明，進階工具收起來。

**代價**　中間層要點了才看得到，想一眼看全貌的人要多按一次「完整呼叫圖」。同一個入口如果有好幾條路徑，只畫最短的那條。

**落點**　舊版 viewer 的程式已在 9.33 改寫時刪除

## 9.33 報告的 viewer 改用 Vue 3 和 Vue Flow，前端 lint 跟 Rust 同一套精神

**決定**　`viewer/` 從手寫 DOM 加 Cytoscape 改成 Vue 3 加 Vue Flow（`@vue-flow/core`，MIT），排版自己寫（9.34），Vite 加 `vite-plugin-singlefile` 輸出單一 HTML，再由 `scripts/build-template.mjs` 寫成 `crates/cli/assets/report-template.html`。lint 分四層：
- ESLint：函式長度、陳述式數、巢狀、參數、複雜度、檔案大小、縮寫、註解。
- dependency-cruiser：資料夾的相依方向和純邏輯不碰 Vue，規則整理在第 5 章的 viewer 一節。
- vitest 規則測試：函式名動詞開頭、不夾介系詞、`useXxx` 要用到 reactivity、template 和 CSS 不寫註解。動詞和介系詞清單直接讀 `xtask/src/verbs.rs`，前後端共用一份。
- `vue-tsc` 的 strict 型別檢查。

**為什麼**　新的畫面有兩種模式、三種單位、路徑勾選、分區和展開收合，狀態彼此牽動，手寫 DOM 很容易漏更新。節點改成有標籤、兩行字和徽章的卡片，canvas 畫不好，螢幕閱讀器也讀不到；Vue Flow 的節點就是一般元件，縮放、平移、群組節點都現成。規則照 Rust 那邊的精神寫，讓兩邊讀起來是同一種程式。

**代價**　多一組前端套件要維護。Vue Flow 的社群比 React Flow 小。範本一樣要 commit 進 repo，改 viewer 之後要重新打包。

**落點**　`viewer/package.json`、`viewer/eslint.config.js`、`viewer/.dependency-cruiser.cjs`、`viewer/src/test/codeRules.test.ts`、`viewer/vite.config.ts`、`viewer/scripts/build-template.mjs`；畫面的設計規則見 `DESIGN.md`

## 9.34 MR 審核模式以頁面或 API 為單位，依系統分區排版

**決定**　報告上方切換兩種單位：頁面、API（原本還有「改動」，拿掉了：reviewer 是從頁面和 API 往下看，單一改動走到哪裡，在頁面的路徑裡就看得到）。前後端都有的 repo 預設看頁面，沒有頁面時看 API。選一項之後：
- 上方一句話講完：走到幾個改動、寫入幾張表。數字跟左邊列表用同一個函式算。
- 底下列出走到它的每一條路徑，可以取消勾選；滑過一條路徑，只有那條亮，其他變淡。原本每列還有「只看這條」，跟取消勾選重複，拿掉了。
- 畫布分前端、後端、資料庫、外部服務四個群組，交給 ELK 的 layered（`INCLUDE_CHILDREN`、正交線）排版，排完再讓卡片往上靠（9.57）：卡片放在自己那區的群組裡，同一區的線在群組框內繞。`INCLUDE_CHILDREN` 下整張圖只能有一個方向，所以每次排三種——左到右、上到下、長鏈折成好幾排（`wrapping.strategy = SINGLE_EDGE`）——挑長寬比最接近畫布可用區域的那一種：深而窄的鏈會選上到下，分支多的會選折排。左到右時頂層的區塊拉成一樣高、上到下時拉成一樣寬，跨區的線走在區塊之間的通道；折排時不拉。頂層區塊至少 260×110，沒走到的區也放得下區名和一句話，不會被擠成一個字一行。同一個單位第一次排版選定的排法記在 `arrangementByUnit`，之後展開、收起、勾選路徑都只排那一種，換單位才重挑，免得點一下整張圖就換了方向。展開或收起時（卡片的展開列和「收起」、「＋其他 N 個」、系統架構的資料夾），先記下被點的卡片或區塊在螢幕上的位置，新的排版出來後平移視角讓它留在原處（3 秒內有效，涵蓋非同步排版），並讓它的外框亮 1.6 秒；點卡片、點方法也走同一套（局部圖點卡片會多長一層、整張重新排版）；資料夾卡展開後變成群組框，也找得到。展開列做成卡片底部有底色和框的按鈕，底下有改動時用改動色。展開出來的卡片放進一個框，框裡是父卡片和它展開的卡片，標題寫「useOrders.ts 展開的 3 個檔案」，標題列的「收起」就是父卡片的收起（父卡片自己右上角的「收起」拿掉）；框裡的卡片再展開就是框裡的框。原本展開的卡片散在 ELK 排的位置，每張子卡片右上角都有「收起」，看不出它屬於誰、按了會收掉哪些。展開時記下每張卡是被哪張卡帶出來的（`owners`），框照這個分；同一張卡也被另一張展開的卡用到時，放在先展開的那個框，卡片底部標「也被 xxx 用到」。第 0 層的頁面元件不畫框（它展開的就是整個區塊），只有一個子卡片、自動展開的外殼也不畫框，除非是手動點開的，免得一層包一層的單卡框。後端連到資料表的線（`onDemand`）不進 ELK 排版，平常也不畫：一張後端卡碰到二十幾張表時，每條讀寫各佔一條軌道，會在後端和資料庫之間鋪成一整片格線。改成在卡片底部多一行「碰到 N 張表：…」（列前三張），追線追到時才用直接折線畫出來。排版另外放一條後端區到資料庫區的線，讓資料庫區排在後端後面。兩頁平常都只畫卡片，不畫線（系統架構頁勾選的路徑例外）。點方法，從那一列追；點卡片，從卡片上每一列追；可以複選，再點一次取消，Esc 或點空白處全部取消。左邊的「畫布」分頁列出每個選取，分兩行：上面是卡片標題或方法名，下面用淡色字寫方法在哪張卡；名稱長時在 `_`、`.`、`/` 之後和小寫轉大寫的地方換行，不截成「…」；點名稱會移到那張卡。局部圖的分頁標籤只寫「局部圖」和選取數，完整名稱寫在局部圖窗格的標題，標題可以換行；點卡片或方法時，左邊清單自動展開並切到這個分頁，不另外在畫布上放浮動列，免得蓋住卡片。每個選取各自決定方向（另有「隱藏」：選取留在清單裡，但不畫它的線，局部圖也不帶出它相連的卡片）：「下游」畫起點直接呼叫出去的線、「上游」畫直接呼叫進起點的線、「全部」兩個都畫，新選的預設全部；只有一組全域方向時，選了好幾張卡就分不出切換的是哪一張。都只畫一層，想再往下或往上，就點下一張卡，它會加入選取，畫出它的那一層。下游的線用藍色、上游用紫色，寫入資料表的線也一樣照方向上色；線的種類只靠樣式分（第 8 章「圖上的線」），寫入是粗實線，不再用寫入的紅色搶方向的顏色。原本追整條鏈：互相呼叫的兩張卡會讓下游繞一圈再回來，收起來的卡片又是一群檔案的中轉站，追到整張卡時從卡上每個方法漏出去，點一張卡就冒出近百條線，reviewer 分不出哪條接哪條（驗證的 repo 裡，同一張卡從 97 條降到 13 條）。只看一層時，「走回來」只會出現在兩張卡真的直接互相呼叫的時候。點方法只看那一列的線；點卡片時卡上每一列都是起點；線接到整張卡（沒有列）時，卡上每一列都算碰到。追到的線加粗、沿方向流動（`prefers-reduced-motion` 時不動）；流動只移動虛線的位置，不換掉線本身的樣式，實線追到時不會變成虛線。追的時候照方法，畫的時候同一對卡片、同一種線只畫一條，箭頭指到整張卡，路線沿用 ELK 排好的卡片路線（`cardRoute`，不含轉進某一列的那段）；一個類別有很多方法時，一個方法一條線會畫得密密麻麻。鏈上經過的方法那一列左邊加一條淡藍線，所以合成一條線也看得出經過哪些方法。起點（點選的卡片、或含點選方法的卡片）用粗藍框、標題列染藍；經過的卡片用淺色細框；其他卡片變淡。滑鼠 hover 卡片、區塊、路徑都不影響線。系統架構頁有選取時，地圖右邊滑出「局部圖」窗格，地圖本身不動、不畫線（只標出選取）；窗格可以拖拉調寬，右上角 × 或 Esc 關掉並取消選取，點地圖空白處不會關。畫布標題列可以切換「並排／分頁」，選擇記在 `localStorage`：分頁時地圖和局部圖各自佔滿整個畫布，用畫布上方的分頁切換；從沒有選取變成有選取時自動切到局部圖，之後在地圖上再點卡片就留在地圖，只更新分頁上的選取數，方便連續選好幾張；選取全部清掉時回到地圖。沒在看的那張畫布只藏起來、不卸載，切回來時視角、展開狀態都還在，也不用重新排版。卡片寬度依內容算：最長的一列（圖示、名稱、簽章、註記、ⓘ）、標題、標題下的路徑、底部說明，照字元種類估計寬度（中文和全形字算一個字寬），最少 320 px；排版時寫進卡片的 `width`，ELK、線的接點和路線、資料庫結構圖的欄位間距都讀它，文字不再用「…」截掉。原本所有卡片固定 320 px，長的表名、操作、方法簽章都被截掉。卡片上的簽章只列參數名，接起來超過 40 個字元時留前面幾個，寫成「(instanceId, groupId 等 11 個參數)」，解構參數同樣寫「等 N 個」，「碰到 N 張表」的摘要列前三張後寫「等」，都不用「…」；完整簽章在細節面板。驗證的 repo 最長的簽章原本撐到 1159 px，縮寫後最多 414 px。代價是卡片寬窄不一；寬度是估的，字型跟估計差很多時，右邊會多一點空白，或文字超出卡片邊。原本是整個畫布換成局部圖：點一下就跳到另一個畫面，想看全貌還得按「回到全圖」，地圖的位置也跟著重來。局部圖：只畫選取的東西（類別、方法、資料表、外部服務），和直接用到它、它直接用到的類別、資料表、外部服務；類別卡只列用到的方法，其他收成「其他 N 個」；每張類別卡外面的框標出「專案 › 資料夾」。排版固定用分層、由左到右（呼叫者在左欄、被呼叫的和資料表在右欄），線不用 ELK 的路線，改成在目標前（走進起點的線）或起點旁（從起點出去的線）匯成一條垂直主幹再接過去（兩張卡隔不到主幹預設的 36px 時，改在兩張卡正中間轉彎，不然轉彎點落進目標卡片，線折回來、箭頭朝反方向），二十幾個類別用同一張表時是一把梳子，不是一大束平行線。點局部圖上的卡片會加入選取、多長一層。原本在地圖上畫線：答案那幾張卡散在照資料夾排的地圖各處，線從資料表一路拉過整張圖，reviewer 看不出誰用了這張表。左邊路徑清單 hover 不再有反應，原本的「聚焦路徑」整個拿掉。ELK 開 `elk.layered.mergeEdges`，同一個出發點或終點的線先共用一段主幹再分岔，不再一條線佔一條軌道。代價是區塊可能排成階梯狀，整張圖的左上角是空白；圖放不進畫面時，起始畫面改停在最左邊那張卡（通常是頁面卡），不是整張圖的左上角。前端打到後端的 `requests` 線接到卡片本身，不接到被打的那一列，一份 GraphQL 查詢打到同一張卡的好幾個巢狀欄位時只畫一條，被打的欄位看卡片上標出的列。排版在 Web Worker 裡跑，有快取，排的時候標題列寫「排版中…」。
- 一張卡是一個類別（前端是一個檔案），裡面一列一個路徑上的方法，線接到方法那一列。卡片頭三行：種類（等寬小寫英文字，例如 `class`、`interface`、`namespace`；原本是小圖示，使用者覺得一堆符號看不懂，改成直接寫字；跟區域重複的中文標籤如「後端」「類別」「命名空間」不再顯示；原本右上角還有一個「間接影響」標籤，但沒有任何地方會標上它，從來沒出現過，拿掉了）、名稱、所在資料夾（例如 `frontend/src/api`；資料表、外部服務、命名空間卡沒有資料夾，改放操作、網址或數量），頭和成員之間一條淡分隔線。每一列前面一個固定 60 px 寬的英文字分方法、函式、元件、hook、GraphQL 文件、GraphQL 欄位、資料表欄位（`method`、`function`、`component`、`hook`、`query`、`field`、`column`），方法名後面用淡色等寬字帶參數名（`(id, total)`），來源是 `docs` 的 `signature`，沒有再找 `system_map` 的 `member_signatures`，都沒有或沒有參數就不顯示。解構參數（`({ id, onSave }: Props)`）顯示屬性名，最多 3 個、28 字，多的寫「…」；拿不到名字（`{}`）那個參數就不顯示；細節頁的簽章照舊是完整原文。卡片底比畫布亮一階，外框是中性灰（`--card-edge`，跟卡片底約 1.7:1）。改動的那一列左邊一條 3px 改動色、再掛文字標籤，種類只分新增、修改、刪除；卡片只在上緣加一條 3px 同色的線，外框不換色，不加光暈或改字色。刪除用灰色加刪除線，紅色只留給寫入資料表的線。卡片的高度由 `measureCardHeight` 算給 ELK，方法列中心由 `measureRowCenter` 算給線，兩個數字跟 `card-node.css` 的列高、卡片頭高度綁在 `card-geometry.test.ts` 裡，改一邊沒改另一邊測試會擋。同一個檔案裡同名方法一刪一增（參數改了），合併成一筆「修改」。卡片最下面一列寫「還有 N 個方法不在路徑上」，點了展開。
- 路徑放在左邊清單、選中那一項的底下，標題寫「這頁的路徑 · 已畫 N／M」，旁邊是文字按鈕「全選」「清除」。`F` 收起清單並關掉補充抽屜。一支 API 一條路徑（9.51），依種類分成「API」「畫面」「入口」三組，組名是小標題加數量，前面有摺疊箭頭，點了收起這一組，沒有自己的勾選框；每條路徑分兩行，上面是路由（可換行，在 `/`、`.`、`_` 和大小寫交界斷行，不截成「…」），下面淡色寫碰到幾個改動，沒有編號；畫面路徑寫「畫面改動」，滑過時才顯示完整說明（沒落在任何已知 API 路線上的改動，例如純元件、樣式，或用動態字串組出來的查詢）；原本那句長說明直接當標題，在窄窄的清單裡要換兩三行。每組先列改動最多的前 5 條，其餘收在「再顯示 N 條」，勾著的路徑不管排第幾都會列出來。頁面清單每列是路由加一顆「N 個改動」標籤，右邊一個箭頭標出這頁的路徑是展開還是收起；選中的那列再點一次就收起或展開底下的路徑。資料表的資訊不放在清單上（畫布標題已經寫了），每一列只回答「這頁會走到幾個改動」。列與列之間有分隔線。頁面有 7 頁以上時，清單照路由前綴分群：先去掉所有頁面共用的前綴，再照下一段分組（驗證的 repo 全部頁面都在 `/insight` 底下，所以分成 `/insight/report`、`/insight/patrol` 這些組，而不是只有一組 `/insight`）；分完每組只有一頁或只有一組時維持平鋪。組的標題寫前綴和頁數，可以收起，選中的頁面所在的組不能收；組內照改動數排，先列 5 頁，其餘收在「再顯示 N 頁」，選中的頁面排在後面也照樣列出。組的順序沿用清單本來的排序（改動最多的那一頁所在的組在前）。原本一列塞進勾選框、編號、路由和改動數，長的路由被截成「…」看不出是哪支 API，兩個群組又預設全部攤開；這版照 ui-ux-pro-max 的規則改：重要名稱要能看到完整內容、用大小和間距分層級、複雜的選項逐步展開。選一個單位時預設只勾第一條（碰到最多改動的那支 API），勾選別條才一起畫，一次全畫時一頁常常上百張卡、幾百條線。系統架構的入口清單另外依經過的請求和終點的檔案分組。
- MR 審核的圖上，前端、後端的卡片跟系統架構頁一樣依專案分群（例如 `Shop.Api`、`Shop.Service` 這樣一個專案一群，專案取自 `system_map`），展開的框放在父卡片所屬的專案裡，查不到專案的卡（頁面的路由卡）直接放在區裡。資料表卡的標籤寫出資料庫種類（「MySQL 資料表」）。原本後端只有一個「後端」框，二十幾張類別卡混在一起，看不出哪些屬於同一個專案。
- MR 審核的圖上，前端、後端各自依深度收起。每條路徑在前端、後端各從 0 算起：前端的路由卡不算層，頁面元件是第 0 層，它用到的檔案是第 1 層；後端第一張類別卡是第 0 層。同一張卡在好幾條路徑上，取最淺的那層。預設兩區都展開到第 1 層：深度到上限的卡片收起，這條路徑上它後面、同一區的卡片都併進它；卡片最下面多一列「底下還有 N 個檔案（M 個有改動）」（後端寫類別），有改動時用改動色，滑過列出被收起的名稱。點這一列會把它底下藏的卡片一次全部打開；旁邊另有「只開一層」，只多開下一層。原本只有「開一層」：很深的路徑（一張卡底下藏了 47 個類別）要按好幾次，每按一次版面重排，下一顆按鈕又跑到畫面外，使用者找不到要的類別。開過的卡片右上角有「收起」。沒有改動、在同一區只有一個子卡片的卡片是一層包一層的外殼，不管深度都自動展開，一路開到分岔或有改動的卡片才停；單張按了「收起」還是照使用者的意思。有改動的卡片不收：不管在第幾層都畫出來，接在最近一張看得到的上層卡下面，中間沒改動、被跳過的卡片數寫在改動卡頂端「中間經過 N 個類別」，點它把上層卡往下開一層。原本改動也照深度收、只把改動數寫在收起的卡上，使用者打開頁面就是要找改了什麼，卻要一層層點開才找得到。併到哪張卡是每條路徑各自算的：同一個檔案在兩張卡底下，兩條路徑各自併進自己那張，不會因為共用的檔案把兩張卡接在一起。同一區的上下層也是 core 每條路徑各算一份（`ReviewPath.collapse_cards`，上層排在下層前），viewer 把勾著的路徑合起來，照這個順序一輪一輪查表，算到沒有卡再變為止，決定哪些卡看得到、收在誰底下、改動卡中間經過幾張；不自己沿著線一層一層找。線和排版都照每條路徑上看得到的卡片走；連到資料表、外部服務的線改從收起的那張卡出發，跨區的線不會斷。預設深度固定是第 1 層（`DEFAULT_REGION_DEPTHS`），只能單張卡片往下開或收起，記在 `useExpansion` 的 `depthOverrides`，鍵是 `depth:<區>:<單位>|<卡片>`。原本區塊標題旁還有「展開到第 N 層 − ＋」一次調整整區，使用者不需要，拿掉了。原本會把整條元件鏈攤開，頁面用到的列表、表格，連同它們底下的小元件全部排出來；reviewer 要先看頁面直接用到哪些元件，想看哪個再往下開。原本另有「中間經過 N 個類別」（只收沒改動、沒分岔的直線段），拿掉了，只留一套收合規則。
- MR 審核的圖預設「只看改動」：所有卡片預設收起（路由卡也是），只畫三種卡：有改動的卡、改動會經過的路由卡、改動會經過的後端 API 入口。「會經過」是從改動卡沿著線往上、往下追得到；路由底下第一層的頁面元件只是路過，不算入口，由改動卡頂端的「中間經過 N 個」代表；改動往下走得到的資料表、外部服務一開始就畫出來，不在改動路上的才先藏起來（原本全部藏起來，標題寫「寫入 3 張表」，資料庫區卻寫「沒碰到資料表」，使用者以為壞了）。原本把第 0 層的頁面元件都當入口，跟改動無關的首頁元件、權限閘門這類卡也留在畫面上。被藏起來的卡把線轉接到看得到的卡，改動卡頂端照樣標「中間經過 N 個」。點卡片或方法時，照那個選取的方向把它上下游一層的卡加進畫面，這些卡用虛線外框、淡一點的底標成「點開的」（原本就看得到的入口和改動卡不算），取消選取就收回去；選「隱藏」的選取不長卡。標題列的「只看改動｜全部卡片」切換這個模式，選擇記在使用者偏好裡；只看改動時旁邊寫「藏了 N 張沒改動的卡」，N 是切到全部卡片會多出來的張數，不是路徑上所有沒改動的卡（全部卡片模式還有一些收在「底下還有」裡）。勾選的路徑完全沒改動時，畫面中間說明並給一個「看全部卡片」的按鈕。原本一開始就照深度畫：驗證的 repo 的一條路徑 30 張卡只有 8 張有改動，大部分是路過的卡。
- 左邊清單上面切「路徑」「檔案」兩頁，選哪一頁記在 `useLayoutPrefs`。「檔案」是像 IDE 的資料夾樹：專案、資料夾、檔案，檔案取自 `system_map` 類別的 `path` 加上報告裡 symbol 的位置；有改動的檔案用新增、修改、刪除的顏色標出，資料夾旁邊寫底下幾個檔案有改動，只有一個子資料夾的層併成一列。「只看有改動的」在 MR 審核預設打開，系統架構預設關掉。點檔案：系統架構先展開它所在的 namespace，再把畫布移到那張類別卡並標出它；MR 審核只在目前的圖上有這張卡時才移過去，沒有的話那一列是淡的，滑過寫「這個單位的圖上沒有這個檔案」。都不開抽屜，跟點卡片一樣。
- 系統架構的左邊「路徑」列出整個專案的入口（`system_map.entrypoints`），依頁面、API、排程分段，每一段可以收起；一段超過 6 個入口時再分一層（`groupSectionEntries`）：頁面照路由第一段（`/orders`），HTTP API 照 `/api` 底下那一段（`/api/orders`），GraphQL 照 `Query`、`Mutation`，排程照類別，分了組的預設收起。最上面有搜尋框，比對入口名稱，也比對它的路線經過的 API、讀寫的表和外部服務（`filterSections`），搜尋時符合的組全部打開；原本整個專案的入口攤成一長串，入口一多就找不到。每個入口都從入口的方法沿 `uses` 的 `member` → `target_member` 往下走（深度優先，遇到走過的方法就停，最多 12 層），走到資料表、外部服務或沒有再往下呼叫的方法就是一條路徑，每個入口最多列 10 條，其餘寫「還有 N 條沒列出」。勾了就畫在架構圖上，線從方法那一列接到方法那一列，報告算的路徑也一樣。reviewer 要的常常不是這次改到的那幾條，而是「我改的這個 service，還有哪些頁面會經過它、經過的是哪條路」，所以整個專案的入口都要列得出來。
- 點卡片或方法只會標出它（再點一次取消），不開抽屜；MR 審核模式順便把它的線點亮、其他線變淡。要看細節，按卡片標題或方法那一列右邊的 ⓘ（滑過或選中時才出現，可以用鍵盤 Tab 到）。分開是因為使用者常常只想看線，每點一次就被細節蓋住很煩。
- 右邊只有一個「補充抽屜」，分「結構圖」「細節」兩頁：按方法、資料表、外部服務的 ⓘ 開細節頁（diff、SQL、碰到的欄位、外部呼叫）；點資料庫區標題的「看完整結構」開結構圖頁（全部的表和外鍵關聯）。抽屜寬度可以拖曳，可以收成窄邊，× 只關目前這一頁。兩種補充內容放同一個抽屜，是為了右邊永遠只有一個地方、一套操作，不跟分割畫面混用。
- 資料表卡片的「完整結構」把整張表展開在資料庫區右邊。都不跳頁，因為跳頁之後路徑和連線就看不到了。
- 還沒自己縮放過時，畫布把整張圖放進畫面，最多縮到 85%（卡片內文約 12px），放不下就靠左上對齊、用拖曳看其他部分（左上角照整張圖算，收起來的專案框也算進去；原本只算卡片，前端專案都收起來時整個前端區被推到畫面外。有比對的報告（MR 審核和它的系統架構分頁）從第一張改動卡附近開始，原本 MR 審核只靠左上，示範的 MR 一打開只看到外部服務和一片空的後端框，改動全在畫面右邊外面；只看架構的報告沒有改動，不對齊改動卡；會寫入的資料表也標成 `changed` 好塗紅色，原本畫布把它當成改動、跳到資料庫區。落點 `viewer/src/layout/start-corner.ts` 的 `computeStartCorner`、`MainCanvas.vue` 的 `isComparing`），不為了塞進一個畫面把字縮小。用滾輪或 ＋／－ 縮放過之後記住那個比例；按 ⤢ 回到「整張圖放進畫面」。
- 只有 diff、SQL、路由、簽章、symbol id 用等寬字；類別、檔案、方法名稱和所有中文標籤用一般字體。
- 「系統架構」模式畫專案、namespace、類別，點了才往下展開；它是整個 codebase 的地圖，不標這次 MR 的改動（9.51）。外部服務依呼叫者分成「前端呼叫」「後端呼叫」兩區。
- 資料夾照目錄一層一層巢狀（後端的 namespace 照 `.` 分層），只有一個子資料夾、本身又沒有檔案的層併成一行（`eform/productionRecord`）；專案底下只有一個資料夾時，直接攤在專案裡。前端在地圖類的畫面（系統架構、MR 頁的專案分群、局部圖、搜尋）上不再是一個 `frontend` 框：依 `src` 底下的前兩段資料夾切成一框一框（`eform/engine`、`insight/productionRecord`、`api/graphql`），地位等同後端的專案；專案根目錄的檔案留在專案名那一框，`src` 根目錄的檔案在 `src` 那一框。左邊「檔案」樹和專案數統計照真實目錄，不切。驗證的 repo 前端切成 34 框。前端的 `src` 是透明的一層：它底下的資料夾直接放在專案第一層，跟 `e2e`、`test` 並列，`src` 只留它根目錄的檔案（沒有就不出現），路徑和展開狀態的鍵不變。後端的命名空間第一段（`Ims`）本來就會被攤平，第一層就是 `Api`、`Core` 這種有意義的分類；前端原本第一層只有 `src` 一張卡，2600 多個檔案都在裡面，看不出分類。資料夾最多兩層：第一層是功能資料夾（`eform`、後端的 `Forms`），更深的資料夾不再一層包一層，而是直接放在第一層底下，名字寫相對路徑（`productionRecord/sections/guided`）；前後端同一套。原本前端最深 6 層，要找一個檔案得一路點開。代價是大的功能資料夾底下會有很多群組（驗證的 repo `eform` 有 82 個），所以畫布上方另外有搜尋框：打檔名或類別名，選了就直接開局部圖；左邊「檔案」樹點檔案也是直接開局部圖，不再在地圖上一層層展開去找。群組和資料夾卡只寫最後一段，滑過用 title 看完整路徑。展開狀態的鍵是 `module:<專案>/<完整路徑>`。預設只展開到專案根，資料夾收成一張寫「N 個檔案」的資料夾卡。展開的資料夾裡，檔案有 2 個以上時收成一張「其他 N 個檔案」，點了才攤開；手動點開一個資料夾時，連它的「其他」一起打開。「全部展開」打開全部資料夾，沒改到的檔案還是收在「其他」裡；「回到預設」回到只開有改到的路線。
- 系統架構用 ELK 的 rectpacking 排：每個有子節點的群組（區、專案、資料夾）各自把子節點打包成接近畫面長寬比的方塊，目標比例是畫布可用區域的寬高比。架構圖的卡片之間大多沒有線，分層排版會把它們疊成同一層的一長條（全部收起時長寬比 0.14，改上到下是 6.83），打包後是 1.9。rectpacking 不排線，系統架構的線（勾路徑或點類別才畫）一律用三段折線直接接過去（`buildDirectRoute`），可能從別的卡片上面經過。ELK 在 Web Worker 裡跑（`elk-worker.min.js` 以 `?raw` 內嵌，用 Blob 網址開 worker），排版時右上角寫「排版中…」，畫面不會卡住；同一份輸入排過的結果留著（最多 12 份），收起再打開不重排。
- 系統架構裡點類別或 namespace，畫出它所有的 `uses`；點方法只畫那個方法呼叫出去的和呼叫它的。`system_map` 的 `uses` 每筆可以帶 `member`（這個類別裡發出呼叫的方法）和 `target_member`（對方類別被呼叫的方法），有帶而且那一列看得到時，線從方法那一列出發、接到對方那一列；看不到（namespace 收起、卡片沒展開）或沒帶就接回卡片。方法列的線起點和終點放在那一列的正中間，中間只走水平和垂直，不往回勾。系統架構的資料夾、專案標題前面放圖示，後面寫「N 個檔案（類別）」，資料夾範圍用很淡的底色、專案範圍用左邊一條細線標出來，「收起」是帶 chevron 的小按鈕。
- 兩種模式共用一個「連線：點選時｜全部」的開關。點選時：到資料表、外部服務這類一對多的線，點了（系統架構）或滑過、點選（MR 審核）才畫；全部：一次畫出來但先淡化，滑過才亮。一次全部畫實際試過，線會交錯、穿過卡片，所以預設是點選時。
- 測試檔裡宣告的路由標成「測試路由」，排在最後，不算進頁面數。

本機看畫面用 `npm run dev`：`index.html` 裡還是 `__DIGUA_DATA__` 時，改讀 `viewer/demo/report.json`（一份 `ViewData`）。原本還會疊上手寫的假資料 `viewer/demo/mock-extensions.json`，所有欄位都有真資料之後拿掉了。`report.json` 由 `npm run demo:data` 對 `fixtures/demo` 實際跑一次 `digua analyze` 產生（帶 `--schema-dump fixtures/demo/base/schema.sql` 和 `--source-url`），補充資料的來源見 9.40 到 9.45；正式打包時這段會被拿掉。要用真的 MR 報告看畫面，把 `digua analyze` 產生的 `view-data.json` 複製成 `viewer/demo/local-report.json`：有這個檔時 dev 模式只讀它。這個檔用 `fetch` 直接拿靜態檔，不當成模組匯入：真的報告有幾十 MB，交給 vite 轉換時，掃 `new Worker(new URL(...))` 的 plugin 會 stack 溢位。這個檔列在 `viewer/.gitignore`，公司內部 repo 的報告不會被 commit。

**為什麼**　reviewer 要回答的是「要測哪幾頁、會寫到哪張表」，單位是頁面或 API，不是單一改動。dagre 這類通用排版不會把節點關在分區裡，也不會讓同一條路徑排在同一列，所以自己寫：分區決定 x 的範圍，路徑決定列。demo 資料用 fixture 實際跑出來，不手寫，畫面上的數字才會跟真的報告一致。

**代價**　一支 API 的前端段很寬時（頁面直接用到十幾個模組），第 1 層就有十幾張卡，線也多；一次勾好幾條路徑時更擠，所以預設只勾一條。外殼自動展開之後，外殼很長的頁面一打開就是一長串。排版改成非同步，切單位或展開時畫面會先停在上一次的排版，排完才換。架構圖上接到收起資料夾的線不是 ELK 排的，可能穿過別的卡片；資料夾一次全部攤開所有檔案（真實報告 2587 個）要排十幾秒，所以「全部展開」不攤開檔案。方法列的線借卡片之間的路線，同一張卡的幾條線在卡片旁邊會疊成一束。

**落點**　`viewer/src/layout/edge-style.ts` 的 `EDGE_LINES`、`describeEdgeStyle`、`filter/legend-entries.ts`、`components/LegendSample.vue`、`viewer/src/layout/card-width.ts` 的 `measureCardWidth`、`readCardWidth`、`filter/canvas-tabs.ts` 的 `selectCanvasTab`、`layout/column-stack.ts` 的 `placeColumns`、`components/MainCanvas.vue`、`CanvasHeader.vue`、`composables/useLayoutPrefs.ts` 的 `focusLayout`、`crates/core/src/view/review/unit_builder.rs` 的 `build_review_units`、`change_merge.rs` 的 `merge_review_changes`（viewer 端只剩 `viewer/src/view-data/review-units.ts` 的 `buildReviewUnits`、`review-changes.ts` 的 `listReviewChanges` 把 `ViewData` 轉成畫面的型別）、`layout/review-canvas.ts` 的 `buildReviewStructure`、`view-data/review-links.ts` 的 `collectLinks`、`layout/review-canvas.ts` 的 `normalizeRegionSpans`、`elk-variants.ts` 的 `listReviewVariants`、`table-edges.ts` 的 `markTableEdges`、`filter/edge-trace.ts` 的 `collectTracedEdges`、`locateTraceStart`、`layout/edge-merge.ts` 的 `mergeCardEdges`、`focus-canvas.ts` 的 `buildFocusStructure`、`useFocusCanvas.ts`、`FocusPane.vue`、`elk-variants.ts` 的 `listFocusVariants`、`row-routes.ts` 的 `buildBusRoute`、`filter/unit-groups.ts` 的 `groupUnitsByRoute`、`listShownUnits`、`layout/row-routes.ts` 的 `buildBusRoute`、`filter/card-reveals.ts` 的 `mapRevealedCards`、`review-depth.ts` 的 `countHiddenCards`、`layout/depth-frames.ts` 的 `buildDepthFrames`、`findProjectGroup`、`crates/core/src/view/architecture/folder_tree.rs` 的 `merge_source_root`、`truncate_depth`、`filter/class-search.ts` 的 `findClasses`、`components/ClassSearch.vue`、`composables/useFileFocus.ts` 的 `focusArchitectureFile`、`view-data/table-databases.ts` 的 `describeTableTag`、`filter/review-depth.ts` 的 `owners`、`sharedOwners`、`useArchitectureFocus.ts` 的 `toggleTraceStart`、`applyTraceDirection`、`edge-trace.ts` 的 `describeTraceStart`、`findTraceStartParts`、`components/TraceStartName.vue`、`BreakableText.vue`、`layout/code-text.ts` 的 `splitAtWordBreaks`、`elk-graph.ts` 的 `ROOT_OPTIONS`、`listRegionLayoutEdges`、`FlowCanvas.vue` 的 `findStartCorner`、`viewport-anchor.ts` 的 `createAnchor`、`computeAnchoredViewport`、`findPlacement`、`filterStickyVariants`、`FlowCanvas.vue` 的 `markAnchor`、`applyAnchor`、`listPackedVariants`、`selectClosestVariant`、`composables/useCanvasModel.ts`、`composables/useElkLayout.ts`、`layout/schema-canvas.ts` 的 `buildSchemaCanvas`、`structure-cards.ts` 的 `addStructureCards`、`viewer/src/components/SideDrawer.vue`、`FlowCanvas.vue` 的 `placeCanvasInView`、`viewer/src/layout/code-text.ts` 的 `isRouteText`、`theme-tokens.ts` 的 `THEME_COLORS`、`SchemaPane.vue`、`SplitDivider.vue`、`architecture-canvas.ts` 的 `buildArchitectureStructure`、`architecture-edges.ts` 的 `buildArchitectureEdges`、`row-routes.ts` 的 `resolveRowRoute`、`view-data/card-model.ts` 的 `measureCardHeight`、`measureRowCenter`、`card-icons.ts` 的 `classifyMember`、`KIND_WORDS`、`member-text.ts` 的 `formatSignature`、`crates/core/src/view/architecture/folder_tree.rs` 的 `build_folder_tree`、`viewer/src/view-data/map-projects.ts` 的 `listMapProjects`、`folder-tree.ts` 的 `listFolderKeys`、`layout/architecture-folders.ts` 的 `buildProjectGroup`、`architecture-cards.ts` 的 `buildFolderCard`、`buildRestCard`、`row-routes.ts` 的 `buildDirectRoute`、`composables/useElkLayout.ts`、`composables/useExpansion.ts` 的 `toggleModule`、`filter/path-groups.ts` 的 `groupEntriesByEnd`、`PathList.vue`、`ReviewPathItem.vue`、`UnitRow.vue`、`path-groups.ts` 的 `listShownEntries`、`view-data/unit-summary.ts` 的 `listUnitFacts`、`crates/core/src/view/review/path_cards.rs` 的 `PathCards::measure`、`list_collapse_cards`、`collapse-links.ts` 的 `mergeCollapseLinks`、`filter/collapse-ranks.ts` 的 `settleRanks`、`review-depth.ts` 的 `applyDepth`、`layout/review-canvas.ts` 的 `buildEdges`、`composables/useExpansion.ts` 的 `applyCardDepth`、`CanvasHeader.vue`、`CardNode.vue`、`card-node.css`、`RegionNode.vue`、`KindIcon.vue`、`MainCanvas.vue` 的 `describeDetails`、`DetailsButton.vue`、`viewer/src/view-data/view-data.ts` 的 `ViewData`、`unit-summary.ts`、`viewer/src/main.ts` 的 `readReportText`、`crates/core/src/view/architecture/entry_catalog.rs` 的 `build_entry_catalog`、`catalog_routes.rs` 的 `list_catalog_routes`、`viewer/src/view-data/entry-catalog.ts` 的 `buildEntryCatalog`、`filter/catalog-groups.ts` 的 `groupSectionEntries`、`filterSections`、`components/CatalogSection.vue`、`filter/file-tree.ts` 的 `buildFileTree`、`view-data/file-cards.ts`、`viewer/src/components/LeftPanel.vue`、`EntryCatalog.vue`、`FileTree.vue`、`composables/useFileFocus.ts`、`viewer/scripts/build-demo-data.mjs`、`fixtures/demo/`

## 9.35 頁面經過幾個後端入口，就列幾條路徑

**決定**　（viewer 的 MR 頁已改用 9.51 的 API 路徑，這條只剩 `summary.md` 在用，它讀的是 ViewData 的 `changes`。）每個改動往上追到的入口，頁面以外的照舊只列最短的一條。頁面依它經過的後端入口（HTTP、GraphQL、gRPC 這類頁面以外的入口）各列一條：從改動往上的那次走訪裡碰到的每個後端入口，再從它往上走一次，找到每個頁面的最短路徑，接上後端入口到改動的那一段。完全沒經過後端入口的頁面（前端自己的改動）還是只列最短的一條。同一個頁面最多 5 條，依長度、再依路徑排序，取最短的 5 條，多的不列。JSON 的 `EntrypointPath` 形狀不變，同一個頁面的 `id` 可以出現好幾次。Markdown 摘要的入口數和入口清單依 `id` 只算一次，「從入口到改動的路徑」列出每一條。

**為什麼**　viewer 把一個頁面的路徑依「經過哪個請求」分組（9.34）。只留最短路徑時，同一頁經過 REST 和 GraphQL 兩條路走到同一個 service，只看得到 REST 那條，GraphQL 的請求在報告上消失了。reviewer 要知道這一頁的哪幾個請求會受影響，才知道要測哪幾個操作。

**代價**　每個後端入口多走一次往上的走訪，只在改動有走到頁面時才做。同一個後端入口底下還是只接最短的那段後端路徑，頁面以外的入口也還是只有一條（11.5）。

**落點**　`crates/core/src/trace.rs` 的 `collect_entrypoint_paths`、`collect_paths_through_backend_entries`、`select_page_paths`、`MAX_PATHS_PER_PAGE`、`walk_callers`；`crates/core/src/summary.rs` 的 `list_distinct_entrypoints`

## 9.36 前端的外部呼叫看網址的主機和 import 來源，文件說明取自 JSDoc

**決定**　TypeScript extractor 多產生兩種資料：

- `external_calls`：`fetch`、`axios`（含 `axios.create` 的 `baseURL`）、包裝函式推算出來的網址（9.25），是 `http`／`https` 開頭、主機是常數、而且不是 `localhost`、`127.0.0.1` 的，記成外部呼叫：`service` 是主機名稱，`target` 是 method 加網址（去掉查詢字串，算不出來的段是 `*`），`heuristic: false`。這種網址同時也放進 `outbound_requests`，接不接得上後端由 Rust 決定（9.42）。相對網址（`/api/...`）跟以前一樣是 `outbound_requests`，由 Rust 接到後端入口（9.19）。另外，呼叫從已知 SDK import 進來的名字（`Sentry.captureException`、`loadStripe`、`new Storage()`），記成 `heuristic: true` 的外部呼叫，`target` 是呼叫的寫法。認得的 SDK 只有一張表：`@sentry/*` 是 Sentry（`http`），`@stripe/stripe-js` 是 Stripe.js（`http`），`firebase/storage` 是 Firebase Storage（`storage`），`@google-cloud/storage` 是 GCS（`storage`）。判斷 import 來源用 checker 找名字的宣告，同名的區域變數或函式不算。
- `symbols[].doc`：函式、元件、方法的 `summary` 取 JSDoc 的說明文字，`params` 的型別取 checker 算出的型別（算出 `any` 而原始碼有寫型別時，用原始碼的寫法），說明取 `@param`；`returns` 的型別也取 checker，說明取 `@returns`；`signature` 是一行的宣告寫法，例如 `export function OrderForm(): JSX.Element`。GraphQL 文件的 `signature` 是 operation 開頭（`mutation UpdateOrder($id: ID!)`）。沒有內容的欄位不輸出。

**為什麼**　reviewer 看影響圖時，想知道一個元件除了打自己的後端，還會碰到哪些外部服務，以及這個函式在做什麼。寫死主機的網址幾乎都是第三方 API，丟進 `outbound_requests` 只會變成接不上後端的請求。SDK 沒有網址可看，只能靠 import 來源認，所以標成 `heuristic`。Program 開了 `noLib`、沒有 `node_modules`（9.22），元件的回傳型別 checker 算出來是 `any`，這時元件寫成 `JSX.Element`，其他函式算不出來就不寫回傳型別。

**代價**　SDK 只認表上這幾個，同一個 symbol 裡呼叫好幾個 SDK 函式會各記一筆。JSDoc 不算進 `body_hash`，只改註解不會被當成改動。

**落點**　`extractors/typescript/src/collectors/url-text.ts` 的 `findExternalUrl`、`http-requests.ts` 的 `emitHttpRequest`、`sdk-calls.ts` 的 `KNOWN_SDKS`、`collectSdkCalls`、`symbol-docs.ts` 的 `describeSymbolDoc`、`extractors/typescript/src/snapshot/snapshot-builder.ts` 的 `addExternalCall`

## 9.37 C# 的外部呼叫看呼叫對象的型別

**決定**　C# extractor 產生 `external_calls`，看每個呼叫的方法和呼叫對象的靜態型別：

- `HttpClient`（含繼承它的型別）上的 `GetAsync`、`PostAsync`、`PutAsync`、`DeleteAsync`、`SendAsync`、`GetFromJsonAsync`、`PostAsJsonAsync` 這類方法是 `http`。`target` 是 HTTP method 加網址；`SendAsync` 的 method 和網址從參數裡的 `new HttpRequestMessage(HttpMethod.X, "...")` 讀。網址是常數、插值字串或字串相加時還原成文字，算不出來的段寫成 `{運算式}`。`service` 依序取：絕對網址的主機；`BaseAddress` 的主機，相對網址接在它後面；`CreateClient("名字")` 的名字；呼叫端的型別名。後兩種是猜的，標 `heuristic: true`。`BaseAddress` 寫在 `AddHttpClient<T>(...)`、`AddHttpClient("名字", ...)` 的 lambda 裡的，記在那個 client 型別或名字上；寫在型別自己程式裡的，記在那個型別上。
- 繼承 `Grpc.Core.ClientBase` 的 client 上的方法是 `grpc`，`service` 是 client 型別名，`target` 是方法名。
- 其他 SDK 只有一張表：Google Cloud Storage 的 `StorageClient`（`storage`，服務名接 `bucket`）、Azure Blob 的 `BlobContainerClient`、`BlobClient`（`storage`）、StackExchange.Redis 的 `IDatabase`（`cache`）、Confluent.Kafka 的 `IProducer<,>`（`queue`，服務名接 `topic`）。比對命名空間加型別名，呼叫對象的基底型別和介面也算。`target` 是方法名，表上有指定的參數（例如 Redis 的 `key`、GCS 的 `objectName`）算得出來就接在後面。服務名要接的參數算不出來時標 `heuristic: true`。
- 搜尋引擎的 client 也在同一張表上，kind 是 `search`：`Elastic.Clients.Elasticsearch` 的 `ElasticsearchClient`、NEST 的 `IElasticClient`／`ElasticClient`、`OpenSearch.Client` 的 `IOpenSearchClient`／`OpenSearchClient`，加上各自的 `NamespacedClientProxy`（`client.Indices.RefreshAsync(...)` 這種），以及新版 client 底下的 `Elastic.Transport.ITransport`（`client.Transport.RequestAsync(...)` 送原始請求）。前兩家服務名是 `Elasticsearch`，OpenSearch 是 `OpenSearch`。client 是從屬性或欄位拿到的（例如 `Client => connection.Client`）也一樣，看的是呼叫對象的靜態型別。index 名稱照這個順序找：呼叫本身、參數裡的 lambda（`s => s.Index("x")`、`IndexAsync(doc, i => i.Index("x"))`）、參數裡的 request 建構子（`new SearchRequest("x")`，參數是區域變數時往回看一次它的初始值），只要參數型別是該 SDK 命名空間下的 `Indices` 或 `IndexName` 就算；值是常數、或 `Indices.Parse("x")` 這種只包一個常數的工廠方法，就讀得到。呼叫完全沒給 index 時，改用全 repo 裡同一個 SDK 的 `DefaultIndex("x")` 常數；同一個 SDK 出現兩個不同的 `DefaultIndex` 就不用。index 參數不是常數時，不執行程式、靜態推算它可能的值（`StringValueEvaluator`）：插值字串和字串相加逐段推算再組起來；三元運算和 `??` 兩邊都算；區域變數看初始值；參數往呼叫端追，最多追 3 層；屬性和方法看回傳的運算式，方法的參數綁到這次呼叫的引數；options 類別的屬性先看 appsettings.json 裡綁到的那段設定（認 `Configure<T>(x.GetSection("段"))` 和 `BindConfiguration("段")`，段名要是常數），設定沒寫才用屬性的初始值，都沒有就當成 null、不算一個值；介面或抽象成員列出 repo 裡每個實作各算一次。`client.Transport.RequestAsync` 的原始請求取 `path` 的第一段，`_` 開頭的（`/_bulk`）不算 index。推算不出來的片段寫成 `*`。一次呼叫可能打好幾個 index 時，每個 index 記一筆外部呼叫。只推出一個值、而且每一段都讀得到時 `heuristic: false`；推出好幾個值（例如介面有兩個實作），或有片段讀不到，就標 `heuristic: true`，畫面上當成「可能是」。讀得到 index 時，`service` 寫成 `Elasticsearch <index>`、`target` 寫成 `<方法名> <index>`；一個值都推不出來，或沒給也沒有 `DefaultIndex`，就只寫 `Elasticsearch` 和方法名，標 `heuristic: true`。
  - 為什麼不直接要使用者在設定檔宣告：驗證的 repo 的索引名稱是 options 類別的預設值、appsettings.json 的覆寫、每種索引定義自己的尾巴三段組起來的，三段都寫在原始碼和設定檔裡，推得出來；要人另外宣告，改程式時容易忘了同步。正式環境用環境變數覆寫的值讀不到，畫面上看到的是 appsettings.json 寫的值。
- 畫面上搜尋引擎不算外部服務：kind 是 `search` 的服務放在「資料庫與索引」區，跟資料表並列，標籤寫「搜尋索引」，細節寫讀取、寫入（方法名是 `Bulk`、`Create`、`Delete`、`Index`、`Put`、`Refresh`、`Reindex`、`Update` 開頭的算寫入，其他算讀取）。review 時要問的是「這個改動讀寫哪些資料」，報表查詢最後讀的是索引，跟讀資料表是同一類問題；放在外部服務區會跟通知、外部 HTTP API 混在一起。連到索引的線不算「碰到 N 張表」，也不跟資料表的線一樣收起來。快取、訊息佇列不是資料的正本，留在外部服務區。落點：`viewer/src/view-data/external-services.ts` 的 `classifyExternalRegion`、`describeServiceDetail`，`layout/table-edges.ts` 的 `markTableEdges`。

測試的 fixture 不裝 NuGet 套件，改用同命名空間、同名的空殼型別。

**為什麼**　reviewer 要知道改到的方法會不會打到別的服務、清快取、寫儲存空間。看呼叫對象的型別而不是只看方法名，一般 class 剛好有 `GetAsync` 也不會被當成 HTTP 呼叫。

**代價**　網址或 `BaseAddress` 從設定檔讀時拿不到主機，只能用名字猜（11.24）。SDK 只認表上這幾個型別。外部呼叫只記錄下來，不會變成圖上的邊。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/ExternalCallCollector.cs` 的 `CollectInvocation`、`HttpClientCalls.cs` 的 `FindTarget`、`HttpBaseAddresses.cs`、`GrpcClientCalls.cs`、`ExternalSdkCalls.cs` 的 `KnownSdks`、`SearchIndexNames.cs` 的 `ReadQualifiers`、`SearchDefaultIndexes.cs`、`ArgumentText.cs` 的 `RenderText`、`extractors/csharp/src/Digua.Extractor.CSharp/Snapshot/SnapshotBuilder.cs` 的 `AddExternalCall`

## 9.38 C# 的 symbol 說明：簽章用短型別名，文字取 XML doc

**決定**　method、建構子、resolver 都輸出 `symbols[].doc`：

- `signature`：原始碼上的修飾字（`public async` 這類）加 Roslyn 顯示的回傳型別、方法名、參數（型別、名字、預設值），型別只寫短名，例如 `public async Task<Order?> LoadAsync(int id)`。resolver 和 Minimal API 的 lambda 寫成 `(參數) => 回傳型別`。屬性和事件的 accessor 不輸出。
- `params`：每個參數的名字和型別，說明取 `<param>`。
- `returns`：回傳型別，說明取 `<returns>`。回傳 `void` 的方法和建構子沒有這一項。
- `summary`：`<summary>` 的純文字。`<see cref>` 換成名字的最後一段，`<paramref>` 換成參數名，空白合成一格。

沒有內容的欄位不輸出。build 重播拿到的 csc 參數沒有 `/doc` 時，Roslyn 不解析 `///`，所以建 Compilation 時把 DocumentationMode 從 None 改成 Parse。

class 的說明這次不做。viewer 用 `cs:<Namespace>.<Type>` 拿 class 的摘要，但 class 不是 symbol，要不要多一種輸出，等 Rust 那邊決定（11.26）。

**為什麼**　跟前端（9.36）一樣，reviewer 在細節頁要看得到這個方法做什麼、參數是什麼。直接用 Roslyn 的顯示格式，泛型、nullable、預設值都不用自己組。

**代價**　`<inheritdoc/>` 不展開，只寫 inheritdoc 的方法沒有 `summary`。XML doc 不算進 `body_hash`（只看 token），只改註解不會被當成改動。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/SymbolDocs.cs` 的 `CreateMemberDoc`、`CreateLambdaDoc`、`XmlDocComment.cs` 的 `Parse`、`CompilationWalker.cs` 的 `WalkMember`、`Reader/CompilationFactory.cs` 的 `ReadParseOptions`

## 9.39 EF Core 的設定轉成資料表結構

**決定**　C# extractor 從 EF Core 的設定產生 `schema_tables`，`source` 一律是 `ef-core`。entity 是 `DbContext` 上 `DbSet<T>` 的 `T`，以及 fluent 設定（`EntityTypeBuilder<T>` 上的呼叫）碰到的 `T`，跨所有 Compilation 收集；表名跟 9.30 同一套規則。

- 欄位：entity（含基底類別）可寫入的 public 屬性，型別是值型別、`string` 或 `byte[]` 才算；導覽屬性和 `[NotMapped]` 不算。欄位名依序取 `Property(...).HasColumnName`、`[Column("x")]`、屬性名。型別依序取 `HasColumnType`、`HasPrecision`（寫成 `decimal(p,s)`）、`[Column(TypeName = ...)]`，最後是 CLR 型別對照表（`int` → `int`、`long` → `bigint`、`string` → `varchar`、`DateTime` → `datetime`）。主鍵、`IsRequired()`、`[Required]` 不可為 null，其他看型別：`Nullable<T>`、`string?`、沒開 nullable 的參考型別可為 null。
- 主鍵：`HasKey`、`[Key]`，都沒有就找 `Id` 或 `<型別名>Id`。主鍵另外列成一個 `PK_<表名>` 的唯一索引。
- 索引：`HasIndex(...)`，`IsUnique()` 標唯一；名字取 `HasDatabaseName`，沒寫就是 `IX_<表名>_<屬性名>`。
- 外鍵：`HasOne(...).WithMany().HasForeignKey(...)`、`HasMany(...).WithOne().HasForeignKey(...)`。沒寫 `HasForeignKey` 時照 EF Core 慣例補：參考導覽屬性找 `[ForeignKey("x")]` 指的屬性、`<導覽名><主鍵>`、`<對方型別名><主鍵>`；集合導覽在對方找 `<本型別名><主鍵>`。`references` 是對方的主鍵欄位。
- `ToTable(..., table => table.ExcludeFromMigrations())` 的 entity 不輸出，它的結構由 SQL migration 管，但還是可以當外鍵的對象。
- `source_path`：寫 fluent 設定的檔案優先（通常是 `IEntityTypeConfiguration` 的實作），其次是 entity 的宣告檔，最後是 `DbSet` 所在的檔。

schema dump 和 SQL migration 由 Rust 那邊解析，C# extractor 只出 `ef-core`。

**為什麼**　報告的資料庫區要畫欄位和外鍵。用 EF Core 的專案常常沒有 SQL 檔，model 設定是唯一的來源。表名跟 `db_access` 共用一套規則，畫面上的表才接得起來。

**代價**　只認得上面這些寫法，其他的會少欄位、索引或外鍵（11.25）。欄位型別是對照表給的近似值，不是資料庫實際的型別。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/EfCoreSchema.cs` 的 `CollectTables`、`EfCoreFluentCalls.cs` 的 `ReadCall`、`EfCoreConventions.cs` 的 `AddRelationships`、`EfCoreSchemaTables.cs` 的 `CreateTable`、`EfCoreColumnTypes.cs`、`EfCoreModel.cs` 的 `ReadQualifiedName`

## 9.40 資料表結構依優先序合併三種來源：schema dump、SQL migration、EF Core

**決定**　報告的 `schema` 合併三種來源，同一張表（表名不分大小寫）只取優先序最高的那份，`source` 和 `source_path` 記它實際取自哪裡：

1. schema dump：CI 匯出的結構檔，用 `digua analyze --schema-dump <路徑>` 傳入，`source_path` 是傳入的路徑。
2. SQL migration：head 版本裡的 `.sql`，路徑上任何一層資料夾叫 `migrations`（不分大小寫，例如 `Migrations/Scripts/0219_x.sql`）就算，只看 repo 裡的相對路徑（略過 `.git`、`node_modules`、`bin`），照檔名開頭的版本號依數字排序後依序套用（`V2__` 在 `V10__` 前面，`V1_1__` 拆成 1、1）。`source_path` 是建立那張表的檔案。
3. EF Core：C# extractor 輸出的 `schema_tables`（9.39）。

解析 SQL 用 sqlparser，先用 MySQL 方言，失敗再試 PostgreSQL。認得的寫法：`CREATE TABLE`（欄位、`NOT NULL`、欄位上或表上的 `PRIMARY KEY`、`UNIQUE KEY`、`KEY`／`INDEX`、`FOREIGN KEY`）、`CREATE [UNIQUE] INDEX`、`ALTER TABLE ... ADD COLUMN`、`ADD CONSTRAINT`、`DROP COLUMN`、`MODIFY COLUMN`、`CHANGE COLUMN`、`DROP FOREIGN KEY`、`DROP INDEX`／`DROP KEY`、`DROP PRIMARY KEY`、`DROP CONSTRAINT`、`DROP TABLE`。`MODIFY`、`CHANGE` 換掉欄位的型別和可不可以是空的，主鍵維持主鍵；`CHANGE` 改名時，索引和外鍵（含別張表參照它的）裡的欄位名一起改。`DROP COLUMN` 照 MySQL 的作法，把那一欄從索引拿掉，欄位都沒了的索引整個拿掉；用到它的外鍵（含別張表參照它的）也拿掉，MySQL 會要求先刪外鍵，PostgreSQL 的 `CASCADE` 會一起刪。外鍵的名稱只在套用時記著（`ForeignKeyNames`），不寫進報告；沒取名的照 MySQL 的規則叫 `<表名>_ibfk_<編號>`。sqlparser 不認得 `DROP KEY`，解析前先換成 `DROP INDEX`。主鍵另外列成一個叫 `PRIMARY` 的唯一索引；欄位型別是 sqlparser 印出來的寫法轉小寫（`decimal(12,2)`）。檔案先用 tokenizer 依分號切成一句一句再各自解析，解析不了的那一句略過，在 stderr 印一行 `skipped a SQL statement`，其他句照樣套用。

讀檔放 cli，解析、套用、排序、合併放 core。

**為什麼**　dump 是資料庫真正的樣子，最可信；migration 是 repo 裡的歷史，可能還沒上線或被手動改過；EF Core 的型別是對照表猜的（9.39）。migration 資料夾原本只認上一層剛好叫小寫 `migrations` 的，驗證的 repo 把 SQL 放在 `Migrations/Scripts/` 和 `Migrations/PostDeploy/`，結果一支都沒讀到，所以改成路徑上任何一層、不分大小寫。dump 常帶 `LOCK TABLES`、`SET` 這類 sqlparser 不認得的語句，整份一起解析會因為一句失敗而全部丟掉，所以逐句解析。

**代價**　`RENAME`、PostgreSQL 的 `ALTER COLUMN`、預存程序、`IF` 包起來的 DDL、用 `PREPARE` 執行的字串都不會套用（11.28）。dump 的 `source_path` 是 CLI 給的路徑，不一定在 repo 裡，原始碼連結可能打不開。

**落點**　`crates/core/src/trace/sql.rs` 的 `merge_schema_sources`、`sort_migrations`、`parse_migration_version`，`crates/core/src/trace/sql/schema_catalog.rs` 的 `SchemaCatalog::apply_script`、`split_statements`、`format_statement_token`、`remove_dropped_key`，`foreign_key_names.rs` 的 `ForeignKeyNames`，`ddl_parts.rs` 的 `apply_table_constraint`、`mark_primary_key`、`replace_column`、`replace_column_name`、`remove_columns`、`find_broken_keys`，`crates/cli/src/schema_files.rs` 的 `load_schema_dump`、`load_migrations`、`is_migration_file`，`crates/cli/src/main.rs` 的 `compose_extensions`

## 9.41 碰到的欄位從 `db_access` 的 SQL 解析，寫入的表只列寫到的欄位

**決定**　`column_access` 每一筆是「一個 symbol 送出的一段 SQL 對一張表」：`operation` 跟 9.15 一樣看語句開頭，被寫入的那張表是 `INSERT`／`UPDATE`／`DELETE`，其他表是 `SELECT`。欄位這樣算：

- `INSERT` 的目標表：欄位清單。`UPDATE` 的目標表：`SET` 的欄位。條件裡的欄位不算，因為 reviewer 想知道的是「改到哪幾個欄位」。
- `DELETE` 的目標表與其他表：語句裡所有指到這張表的欄位（含 `WHERE`、`JOIN ... ON`）。
- 有前綴的欄位（`o.id`、`orders.id`、`shop.orders.id`）用別名、表名、完整表名對回表；沒有前綴的欄位，語句裡只有一張表時算那張，有兩張以上就不算。
- `SELECT *` 記成 `*`；`@Id`、`:id` 這類參數不算欄位。

解析不了的 SQL 不輸出欄位（表名還是照 9.15 用關鍵字猜，那條不受影響）。

**為什麼**　沒前綴又有多張表時，要知道欄位屬於哪張表得查結構，這一步只看 SQL，不猜比猜錯好。

**代價**　見 11.27。

**落點**　`crates/core/src/trace/sql/column_reader.rs` 的 `parse_column_usages`、`find_write_target`、`ColumnReader::find_table_index`，`crates/core/src/view.rs` 的 `collect_column_accesses`

## 9.42 用完整網址打的請求，接得上後端就不算外部呼叫

**決定**　TypeScript extractor 遇到寫死主機的完整網址，同時輸出外部呼叫（9.36）和 `outbound_requests`（path 取網址的路徑部分）。Rust 把請求接到後端入口（9.19）之後：

- 同一個 symbol、同一個 HTTP method、同一個路徑的外部呼叫，請求有接上入口就從 `external_calls` 拿掉，接不上才留下。
- 接不上、但有對應外部呼叫的請求，不算進「對不上後端入口」的請求數，因為它本來就是打第三方。

**為什麼**　前端用 `https://api.shop.example/orders/1` 打自己的後端時，原本只記成外部服務，頁面走不到後端入口，路徑就斷了。extractor 分不出主機是不是自己的，Rust 有後端入口可以比對，交給 Rust 判斷。

**代價**　見 11.29。

**落點**　`extractors/typescript/src/collectors/http-requests.ts` 的 `emitHttpRequest`、`crates/core/src/link.rs` 的 `is_same_http_call`、`is_external_request`、`link_requests`，`crates/core/src/link/linked_requests.rs` 的 `matched_requests`，`crates/core/src/view.rs` 的 `collect_external_calls`

## 9.43 diff 片段：整個 repo 跑一次全文 diff，再依 symbol 的行數切

**決定**　`diffs` 的 key 是改動的 symbol id，值是那個 symbol 範圍內的 unified diff。cli 跑一次 `git diff --no-renames --unified=1000000 <base> <head>`，拿到每個改動檔案的完整 diff；core 依檔名分開，新增和修改的 symbol 用 head 的行號、刪除的用 base 的行號，只留範圍內的行，重算 `@@` 標頭。範圍內沒有 `+`、`-` 的 symbol（例如只改了別處、`body_hash` 卻變了）不輸出。

**為什麼**　context 拉到整個檔案，切出來的就是 symbol 的完整內容加上改動，不用另外讀兩個版本的檔案。一次 `git diff` 比每個檔案各跑一次快。

**代價**　改動檔案很大時，diff 會整份讀進記憶體。改名的檔案用 `--no-renames` 拆成刪除加新增，片段會是整段刪掉再整段加回來。symbol 正上方被刪掉的行（例如方法之間的空行）會算進片段的第一行。

**落點**　`crates/cli/src/git.rs` 的 `load_repository_diff`、`WHOLE_FILE_CONTEXT_LINES`，`crates/core/src/compare/diff_slicer.rs` 的 `slice_symbol_diffs`、`slice_hunk`

## 9.44 系統地圖：C# 依 namespace 分模組，前端依資料夾分模組

> 系統地圖被 9.94 拿掉；`groups` 的專案與模組分組還留著，給搜尋和局部圖用，資料夾樹（`root`）拿掉了。

**決定**　`system_map` 的專案、卡片、成員從 head 快照的 symbol、邊、接上的前端請求、`db_access` 組出來，`uses` 從 `ViewData.edges` 投影出來：

- 專案：快照的 `projects`。C# 用 assembly 名稱，前端用專案檔所在資料夾的名稱（`frontend/tsconfig.json` → `frontend`）。C# 的 symbol 看 id 裡的 assembly 歸專案，前端看路徑落在哪個專案資料夾底下，取最長的那個。
- 模組與卡片：C# 從 symbol id（`cs:<assembly>:M:<namespace>.<型別>.<成員>`）切出 namespace 和型別，一個型別一張卡，key 是 `cs:<namespace>.<型別>`，名字去掉泛型的 `` `1``；巢狀型別會被當成 namespace 的一段。前端一個檔案一張卡，key 是 `ts:<檔案路徑>`，模組是相對於專案資料夾的目錄（`src/orders`），專案根目錄的檔案歸在 `.`。（9.109 起：沒有 namespace 的型別 key 前面補組件名，巢狀型別併進最外層的型別）
- 成員：卡片裡的 symbol，C# 去掉 `型別.` 前綴（resolver 是欄位名，建構子是 `.ctor`），依行號排。只出現在邊上、沒有 symbol 的方法（介面方法）也建卡，成員名取自 id，`path` 是空字串。前端的 route symbol 不當成員。
- `uses`：`ViewData.edges` 裡 head 的邊（`from_base` 的不算）把兩端照上面的規則放到卡片和成員上，每條邊記一筆，只略過同一個成員呼叫自己。`calls`、`renders` 和外部呼叫（`external`）記 `calls`，其他照邊的種類記（`references`、`implements`、`overrides`、`requests`、`reads`、`writes`、`maps`）。接到卡片的帶 `member` 和 `target_member`；接到表（`table:`）或外部服務（`external:`）的只帶 `member`。EF Core 的存取在 `ViewData.edges` 裡就是讀寫經過的 `DbSet`（`target_member` 是 DbSet 名），`DbContext` 卡再用 `maps` 接到表（9.30）。經過的 `DbSet` 不屬於任何已知專案、放不上地圖時，`ViewData.edges` 另外帶一條從送出 SQL 的方法直接讀寫表的邊（`crates/core/src/view/unplaced_db_sets.rs` 的 `list_unplaced_db_set_edges`），地圖上就記成那個方法直接讀寫表，跟改成投影之前一樣。其他兩端有一端放不上地圖的邊不記。
- `member_signatures`、`member_summaries`：取 `doc.signature`、`doc.summary`，只有影響路徑經過的卡片才帶（9.46）。
- `entrypoints`：所有有 `entrypoint` 的 symbol，`id` 是 `<kind>:<route>`。頁面入口指到 route `renders` 的那個元件，其他入口指到自己。
- `links`：把每張卡的 `uses` 加總到專案層級，表一律算成 `database`，外部服務是 `external:<服務>`，同專案內的不算。

**為什麼**　reviewer 認得的是 namespace 和資料夾，跟原始碼的組織一致。namespace 直接從 symbol id 切，不用 extractor 多輸出欄位。介面不是 symbol，但呼叫鏈會經過它，不建卡的話服務到 repository 的線會斷掉。

**代價**　同一個 namespace 分散在多個資料夾、或一個資料夾放多個 namespace 時，畫面跟資料夾對不起來。介面卡片沒有路徑，打不開原始碼。class 的說明還沒有來源（11.26）。fixture 裡的空殼型別（EF Core、Dapper）也是 symbol，會出現在地圖上。

**落點**　`crates/core/src/view/architecture/system_map_builder.rs` 的 `build_system_map`、`add_edge_uses`、`map_edge_use`、`collect_entrypoints`、`count_links`，`system_use_kind.rs` 的 `From<ViewEdgeKind>`，`member_placement.rs` 的 `MemberPlacement::locate`，`project_lookup.rs` 的 `ProjectLookup`，`crates/core/src/view/view_builder.rs` 的 `build_architecture`，`crates/core/tests/architecture_projection.rs`

## 9.45 viewer 的補充資料跟報告放在同一份 `impact.json`，沒資料的欄位不輸出

> 已併入第 4 章和第 8 章。`impact.json` 換成 `view-data.json` 之後，「一份 ViewData 裝全部，viewer、`summary.md`、agent 都讀它」就是三層架構本身，不再是一條單獨的決策。補充資料怎麼攤平、空欄位不輸出，寫在第 8 章「JSON Schema 是格式的依據」；三份型別要一起改的代價，寫在第 4 章「代價」。落點：`crates/core/src/view/view_builder.rs` 的 `build_view_data`、`crates/core/src/view.rs` 的 `compose_report_extensions`。

## 9.46 報告只帶畫面用得到的說明，JSON 不縮排

> 文中的 `impact.json` 現在是 `view-data.json`。`docs` 改回帶每個 symbol 的說明（head 的全部加上這次刪掉的），因為 `digua query symbol` 改讀 `ViewData`，要查得到任何 symbol 的說明；系統地圖的 `member_signatures`、`member_summaries` 照舊只留路徑經過的卡片。落點 `crates/core/src/view.rs` 的 `collect_docs`。

**決定**　`ImpactReport::traced_symbols` 算出「影響路徑經過的 symbol」：改動本身、每條入口路徑上的每一步、影響圖上的節點。cli 把它放進 `ReportInputs::traced_symbols` 交給 core：

- `docs` 只留這些 symbol 的說明。
- 系統地圖上，有任何一個成員在這些 symbol 裡的卡片，整張卡的 `member_signatures`、`member_summaries` 都留著；其他卡片清空這兩欄，`members`、`uses` 照舊。
- `impact.json` 改成不縮排的 JSON；嵌進 `report.html` 的那份後來再壓縮（9.47）。

**為什麼**　一個 MR 在真實的 repo 上（308 個改動、3,813 張卡、12,036 筆說明）產生的 `report.html` 有 19.8MB，其中整個系統的 `docs` 佔 4.4MB、成員簽章 1.5MB，縮排的空白約 5MB，畫面都用不到：說明只在點開影響圖上的節點、或看路徑上的卡片時才會讀。`uses` 留著，因為入口清單裡沒受影響的入口要靠它走出路徑（現在由 core 的 `list_catalog_routes` 走），架構模式的連線也要用。影響圖超過 3,000 個節點會截斷（9.6），所以路徑和改動本身另外加進來，不只看圖上的節點。

**代價**　沒受影響的卡片在架構模式只看得到成員名稱，看不到簽章和說明；之後要看，得改成按需載入。同一份報告縮完還有 8.5MB，超過 5MB 的目標，9.47 再壓到 2.7MB（11.32）。

**落點**　`crates/core/src/trace/impact_report.rs` 的 `ImpactReport::traced_symbols`，`crates/core/src/view/report_inputs.rs` 的 `ReportInputs`，`crates/core/src/view.rs` 的 `collect_docs`，`crates/core/src/view/architecture/system_map_builder.rs` 的 `remove_untraced_member_docs`，`crates/cli/src/report.rs` 的 `write_report`

## 9.47 嵌進 `report.html` 的資料先 gzip 再 base64，`changes[].nodes` 不輸出

> 文中的 `impact.json` 現在是 `view-data.json`，壓縮和嵌入的作法不變；`npm run demo:data` 改讀 `view-data.json`。

**決定**　嵌進報告的資料先壓縮，viewer 沒在讀的欄位不輸出：

- Rust 把 `impact.json` 的內容用 gzip 壓縮（`flate2`，最高壓縮等級）、再轉成標準 base64，整個換掉範本裡的 `<script id="digua-data" type="application/json">__DIGUA_DATA__</script>`，變成 `<script id="digua-data" type="application/octet-stream" data-encoding="gzip+base64">…</script>`。範本裡找不到這一整段就報錯，`build-template.mjs` 打包時也先檢查一次。
- viewer 的 `readReportText` 看 `data-encoding`：是 `gzip+base64` 就用瀏覽器內建的 `DecompressionStream('gzip')` 解開；沒有這個屬性就照舊當成 JSON 原文，舊報告和 `npm run dev` 都走這條。其他值直接報錯。
- `impact.json` 檔案本身維持不縮排的純 JSON，CI 和其他工具照樣直接讀。
- `ChangeTrace::nodes` 加 `#[serde(skip)]`：core 裡 `ImpactGraph::new` 還要用它組影響圖，但不寫進 `impact.json`。viewer 的 `ChangeTrace` 型別拿掉這一欄，`npm run demo:data` 改讀 `impact.json`，不再從 `report.html` 挖資料。

**為什麼**　9.46 縮完的那份報告還有 8.5MB，其中 JSON 6.6MB，文字重複度高，gzip 壓完約 0.5MB，base64 後 0.66MB。改成壓縮後，`<` 也不用再跳脫：base64 的字元裡沒有 `<`，資料不可能提早結束 `<script>`。`DecompressionStream` 是瀏覽器內建的，viewer 不用多帶解壓縮的程式。`flate2` 預設用純 Rust 的 `miniz_oxide`，不會帶進 C 程式碼（9.17）；`flate2`、`base64` 和它們帶進來的套件都過了 `cargo deny check`。`changes[].nodes` 是每個改動在影響圖上用到的節點清單，影響圖本身已經在 `graph` 裡，viewer 沒有讀這一欄，在那份報告佔 1.3MB。

**代價**　有四項：

- 用文字編輯器打開 `report.html` 看不到資料，要看就開 `impact.json`。
- 瀏覽器要支援 `DecompressionStream`（Chrome 80、Firefox 113、Safari 16.4 以後），更舊的瀏覽器打不開新報告。
- 要靠 `impact.json` 拿「某個改動用到哪些節點」的工具拿不到了，只能自己從 `graph` 和 `entrypoints` 推。
- Rust 多兩個相依套件。

**落點**　`crates/cli/src/report.rs` 的 `render_html`、`encode_gzip_base64`，`crates/core/src/trace/change_trace.rs` 的 `ChangeTrace`，`viewer/src/main.ts` 的 `readReportText`，`viewer/src/view-data/parse-view-data.ts` 的 `decodeReportText`，`viewer/scripts/build-template.mjs`，`viewer/scripts/build-demo-data.mjs`

## 9.48 React Router 的 `lazy` 也算路由畫出來的頁面

**決定**　路由除了 `element`、`Component`，`lazy` 也算畫面來源，JSX 的 `<Route lazy={...}>` 和 route 物件的 `lazy:` 都看。在 `lazy` 的值裡找 `import('…')`：

- 後面接 `.then((m) => m.RecordPage)` 時，取 callback 裡讀到的 export（`.then(({ RecordPage }) => ...)` 也認得）；`const { RecordPage } = await import('…')` 取解構出來的名字
- 沒有 `.then` 時取 `Component`，這是 React Router 對 `lazy` 模組的慣例
- 值是包一層的呼叫（`lazyPage(() => import(...))`）就往參數裡找，不進包裝函式本身；值是名字（`lazy={loadRollPage}`）就跟到那個 const 或 function 的內容再找，最多跟 4 層

找到的 export 用 `renders` 邊接到路由，跟 `element` 一樣，外層路由的 `lazy` 也算進每個子路由。整棵只有 `lazy` 的 JSX 路由因此也會產生路由 symbol。

**為什麼**　驗證的前端幾乎所有頁面都用 `lazyPage(() => import('./X.tsx').then((m) => m.X))` 載入，有的還整棵 `createRoutesFromElements` 都只寫 `lazy`。只看 `element` 時，18 個路由裡只有 16 個接到元件，`/electric`、`/insight/electric/...` 這些路由根本沒產生，頁面底下的元件、hook、服務全部算「追不到入口」：那個 MR 的 308 個改動有 244 個追不到入口，大部分是這個原因。改完之後路由變成 30 個，每個都接到元件。

**代價**　模組路徑要寫成字面字串，``import(`./pages/${name}.tsx`)`` 這種組出來的路徑接不到。`.then` 的 callback 裡讀了好幾個 export，每個都算畫出來。包裝函式自己裡面寫的 `import()` 不算，只看傳進去的參數。

**落點**　`extractors/typescript/src/collectors/lazy-routes.ts` 的 `collectLazyComponents`、`import-picks.ts` 的 `findPickedExports`，`extractors/typescript/src/collectors/jsx-route-rule.ts` 的 `parseJsxRoute`，`route-object-rule.ts` 的 `parseRouteObject`，`route-collector.ts` 的 `emitRouteSymbol`，`extractors/typescript/src/collectors/symbol-resolver.ts` 的 `resolveModuleExport`

## 9.49 前端經過 interface 的呼叫照 C# 的作法接到實作；模組載入時就呼叫的 const 也是 symbol

> 9.145 之後，只有 class 寫了 `implements` 的邊 resolution 是 `exact`；最上層 const、`satisfies`、上下文型別的物件字面值改成 `structural`，邊照樣拉、照樣往下追，畫面不再當成「實作」。

**決定**　分兩部分：

- **interface**：最上層 const 標了 interface 型別（`const graphqlReportApi: ReportApi = { ... }`）、用 `satisfies`，或 class 寫了 `implements`，就替 interface 的每個方法拉一條 `implements` 邊，從 interface 方法指向實作。interface 方法的 id 是 `ts:<檔案>:<interface 名>.<方法名>`，`type X = { ... }` 寫的型別也算。跟 C# 一樣（`InheritanceCollector`），interface 方法只出現在邊上，不另外產生 symbol。實作的那一端：屬性值是函式就接到 `物件.屬性` 這個 symbol；值只是函式名稱（`{ loadChains }`、`loadTotals: countTotals`）就直接接到那個函式；class 接到同名方法。只看會被呼叫的成員（型別有 call signature），資料欄位不拉邊。呼叫解析到 interface 方法時（`this.#reportApi.loadChains()`），記一條 `calls` 邊接到 interface 方法；所有檔案分析完後，只留下真的有實作的那些。
- **模組載入時的呼叫**：最上層 const 的初始值在函式外面就有呼叫或 `new`（`const FORMS_BY_LOCALE = { zh: DEFINITIONS.map(...) }`、`new FormInstanceService(createSpec())`），或初始值只是另一個名字（`const FORMS = FORMS_BY_LOCALE.zh`），這個 const 也是 symbol，初始化時的呼叫算在它身上。schema 沒有代表「值」的 symbol 種類，先用 `function`。

**為什麼**　驗證的前端把後端呼叫包在標了 interface 的物件裡，服務類別只拿 interface 呼叫，同一個 interface 有正式版和 mock 版兩種實作。用型別判斷，只有真的宣告了實作關係的物件才接得上，同名但沒有型別關係的物件不會被誤接。interface 方法不產生 symbol，是為了跟 C# 走同一套往上追的邏輯（`CallerIndex` 只看邊）。呼叫邊等到最後才留，是因為元件 props 這類 interface 的 callback 大多沒有實作可接，留下來只會多一堆接不到東西的節點。修完之後，`ReportService.loadChains` 經過 `ReportApi.loadChains` 接到 `reportCalls.ts` 的 `loadChains`，`RollPage` 一路走得到 `REPORT_CHAINS`，`Query.reportChains` 接上 3 個頁面；配合 9.48，那個 MR 的「追不到入口」從 244 個降到 24 個。

**代價**　有四項：

- interface 有多個實作時，每個實作都會往上接到所有透過 interface 呼叫的地方，跟 C# 一樣會多報（11.2）。
- 工廠函式回傳型別、`as` 轉型、直接寫在參數裡的物件都還認不到（11.31）。
- 「模組載入時就呼叫」的 const 變成 symbol 之後，改到它們也會算一個改動；驗證的 repo 多了 412 個這種 symbol，同一個 MR 的改動從 308 個變成 314 個。這些 const 的種類標成 `function`，報告上看起來像函式。
- 拿這種 const 當接收者呼叫方法（`client.get(...)`）時，也會多一條 `calls` 邊接到它。

**落點**　`extractors/typescript/src/collectors/interface-members.ts` 的 `collectImplementations`、`findCalledInterfaceMember`、`findInterfaceMemberId`，`extractors/typescript/src/collectors/reference-collector.ts` 的 `walkCall`，`extractors/typescript/src/collectors/source-walker.ts` 的 `linkInterfaceCalls`，`extractors/typescript/src/collectors/declared-symbol.ts` 的 `isInitializedValue`

## 9.50 top-level statements 算一個 `Main` 入口

**決定**　檔案最上層有敘述（`GlobalStatementSyntax`）時，用 `GetDeclaredSymbol(CompilationUnitSyntax)` 拿到編譯器產生的 `<Main>$`，當成一個 symbol：名字寫 `Program.Main`，位置是第一句到最後一句，body hash 和呼叫只算這些最上層敘述，同一個檔案後面宣告的型別照舊各算各的。入口種類 `main`，路由是組件名，跟一般的 `static Main` 一樣。最上層的 lambda（`app.MapGet(...)` 的 handler、resolver lambda）找外層方法時，也接到這個 `<Main>$`。

**為什麼**　ASP.NET Core 6 之後的範本都用 top-level statements 寫 `Program.cs`。原本只認名字叫 `Main` 的方法，驗證的 repo 一個 `Main` 入口都沒有，改了 DI 註冊的方法（`AddXxxBindings`）追不到入口；寫在最上層的 `MapGet` 找不到外層方法，那支端點也不會出現。

**代價**　symbol id 用 Roslyn 的 doc comment id，寫成 `M:Program.{Main}$(System.String[])`；說明裡的簽章是 Roslyn 印的 `<top-level-statements-entry-point>`。DI 註冊的方法只追得到 `Main`，看不出註冊的服務被哪些 API 用到（9.4）。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/CompilationWalker.cs` 的 `WalkTopLevelStatements`、`FindOwnerMethod`、`LocateStatements`，`MainMethodRule.cs` 的 `FindEntrypoint`，`BodyHasher.cs` 的 `ComputeHash`

## 9.51 MR 頁以「頁面打的 API」為路徑，路線先對整個 codebase 算好

> `page_routes`、`touched_paths`、`backend_trees` 不再寫進報告：`build_review_units`（`crates/core/src/view/review/unit_builder.rs`）用它們組出 `ViewData.review.units`，每條路徑帶畫得出來的邊 id、每張卡的層數和「只看改動」的入口卡。

**決定**　分析時先在 head 的圖上，不管這次改了什麼，替整個 codebase 算出兩種路線：

- **頁面路線**：每個頁面入口沿著 `renders`、`calls` 等邊往下走，只走前端，碰到別的頁面入口就停。走到的 `requests` 邊依發出請求的 symbol 分組，一個請求（一份 GraphQL 文件或一次 HTTP 呼叫）是一支 API。它的前端段是「從頁面走得到、而且走得到這個請求」的所有節點，不只最短的那一條；它接到的後端入口可能有好幾個（根欄位加上巢狀欄位的 resolver）。API 的名稱取根欄位（`Query.`、`Mutation.`、`Subscription.` 開頭）或 HTTP 路由，都沒有時用請求 symbol 的名字。
- **後端呼叫樹**：每個後端入口往下走 `calls`、`implements`、`overrides`，有 SQL 的 symbol 接上 `table:` 的讀寫邊（EF Core 的存取照第 8 章「圖上的線」先讀寫經過的 `DbSet`，`DbSet` 再用 `maps` 邊接到表；`DbSet` 不是 symbol，影響圖另外產生它的節點，名字取 `DbContext.DbSet`），同一個入口只算一次，最多 400 個節點，超過就停並標 `truncated`。這個標記跟著路徑進 `ViewData`（`ReviewPath.truncated`，沒追完才寫）：清單裡那條路徑寫「後端方法太多，沒有追完」，畫布上方寫有幾條這樣的路徑。從 base 找到的路徑照 base 的呼叫樹標。

接著用改動的 **method** 挑出被碰到的路徑（`touched_paths`）：改動在某支 API 的前端段或它入口的後端呼叫樹上，就是那條 **API 路徑**；改動是頁面走得到、但不在這頁任何 API 前端段上的前端 symbol，同一頁的併成一條**畫面路徑**，前端段是頁面到每個改動的最短鏈；改動在沒有任何頁面呼叫的後端入口的呼叫樹上，是**入口路徑**。新增、修改的 method 用 head 的路線比；刪掉的 method 改用 base 的路線比，標 `from_base`，因為 head 已經沒有它，這種路徑另外帶上後端段的邊。

`impact.json` 帶 `page_routes`（整個 codebase 的頁面路線，給系統架構頁）、`touched_paths`，以及被碰到的入口的 `backend_trees`。比對用完整的呼叫樹，寫進報告的樹只留走得到資料表、改動或外部服務呼叫（`external_calls` 的 `from`）的邊。外部服務要留：驗證的 repo 有一支查詢最後打 Elasticsearch，不碰資料表，只看資料表和改動時，打 ES 的整段都被剪掉，路徑看起來停在 service 層。影響圖的節點一定包含被碰到的路徑上的每個節點，3000 個上限截斷時先留它們。

**為什麼**　reviewer 要回答的是「這頁打了哪幾支 API、改動落在哪支 API 的哪一段、最後碰到哪幾張表」。原本從改動往上追到頁面，只看得到上游；前端改動往下打到後端的那段，報告只剩一條從改動拉到表的虛線，後端區寫「沒走到後端」。路線先對整個 codebase 算好，前端改動也看得到完整的後端路線。分組用請求而不是後端入口：一份 GraphQL 查詢會接到根欄位和每個巢狀欄位的 resolver，依入口分組時，驗證的 repo 30 個頁面拆出 1185 條路徑；依請求分組是 252 條，一頁最多 21 條。

**代價**　後端呼叫樹超過 400 個節點會截斷，截掉的部分碰到改動時找不到路徑（11.37）。用動態字串組出來的 GraphQL 文件接不到後端入口，打它的前端改動會落進畫面路徑（11.37）。畫面路徑只畫最短鏈，同一個元件被頁面上好幾個地方用到時只畫一條。整個 codebase 的路線多算一次 head、改動有刪除時再算一次 base，但跟 build 重播比起來可以忽略。

**落點**　`crates/core/src/trace/route_trace.rs` 的 `trace_page_routes`、`trace_backend_trees`、`walk_page`、`describe_api_route`，`touched_path.rs`、`view/review/review_path.rs` 的 `truncated`，`viewer/src/view-data/unit-summary.ts` 的 `describeUnfinishedPaths`，`viewer/src/components/ReviewPathItem.vue`，`touch_trace.rs` 的 `collect_touched_paths`、`find_screen_path`、`filter_touched_trees`、`collect_touched_nodes`，`impact_graph.rs` 的 `list_graph_ids`，`crates/core/src/trace.rs` 的 `trace_impact`

## 9.52 資料庫種類取自 EF Core 設定的 provider

**決定**　C# extractor 找 `UseMySql`、`UseMySQL`、`UseNpgsql`、`UseSqlServer`、`UseAzureSql`、`UseSqlite`、`UseOracle` 這幾個呼叫，呼叫對象的型別（含父類別）叫 `DbContextOptionsBuilder` 才算，記進快照的 `database_kinds`（`mysql`、`postgresql`、`sql-server`、`sqlite`、`oracle`）。報告帶 head 的種類，去掉重複。手寫 SQL 從連線或 command 的型別名認種類（`SqlConnection`、`SqlCommand` 是 `sql-server`，`MySqlConnection` 是 `mysql`，`NpgsqlConnection` 是 `postgresql`…），記在那筆存取的 `database`；型別是 `IDbConnection` 這種介面就不記。報告另外帶 `table_databases`：手寫 SQL 記了種類的表照它；EF Core 對應的表（schema 裡的）在整個 repo 只有一種 provider 時用那一種；兩種都沒有的不列。viewer 一種資料庫一張卡，標題寫種類（例如 `MySQL`），EF Core 的那種排前面，認不出種類的表放在「種類不明」那張；卡片 id 是 `database:<種類>`。

**為什麼**　卡片的標籤已經寫「資料庫」，標題再寫一次沒有資訊；reviewer 想知道的是哪一種資料庫。原本標題列的是表名的 schema 前綴，表名沒有前綴時會把每張表都串進標題。不看套件：驗證的 repo 同時引用 MySQL 和 SQL Server 的套件，SQL Server 只拿來連外部系統，資料表都在 MySQL；看套件會兩種都列。EF Core 的 provider 設定就是這些資料表所在的資料庫。

**代價**　provider 只認 EF Core；手寫 SQL 只認連線變數宣告成具體型別的，宣告成 `IDbConnection`、`DbConnection` 的認不出來，那張表會落在「種類不明」（驗證的 repo 原本有 1 張 `information_schema.USER_PRIVILEGES`，系統檢視表不算表之後就沒有了，見 9.15）。同一個表名出現在兩種資料庫時，後讀到的蓋掉先讀到的。方法名和型別名都是靠名字認（跟 EF Core 其他型別一樣），自己寫一個同名的 `DbContextOptionsBuilder` 也會被當成 EF Core。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/DatabaseProviders.cs`、`ConnectionKinds.cs`、`DbAccessCollector.cs` 的 `FindReceiverKind`、`crates/core/src/view.rs` 的 `collect_database_kinds`、`collect_table_databases`、`viewer/src/layout/system-cards.ts` 的 `buildDatabaseCards`、`viewer/src/view-data/table-databases.ts` 的 `findDatabaseCardId`

## 9.53 MR 頁維持照路徑走向排版，不改成系統架構的資料夾畫法

**決定**　MR 審核頁的畫布維持照路徑走向排：頁面 → 元件 → API → 後端 → 資料表，依深度收起，點卡片在同一張圖上畫上下游的線（9.34）。系統架構頁的畫法（專案 → 資料夾 → 類別、點了旁邊開局部圖）只用在系統架構頁。兩頁共用的是：後端依專案、前端依功能框分群（9.44），資料表卡標出資料庫種類（9.52），以及切換模式時各自記住畫面：每個模式記自己的選取，畫布在每個「模式＋頁面」記最後的視角，切回來時還原，不重新縮放到整張圖。

**為什麼**　試過讓 MR 頁跟系統架構一模一樣、只換資料（只留勾選路徑碰到的類別），結果卡片照資料夾放，看不出「這支 API 怎麼走到表」，比原本難用，退回。MR 審核要回答的是改動經過哪條路、碰到哪些表，路徑走向就是答案本身。原本切換模式時選取會被清掉、畫面會重新縮放，在 MR 頁看到一半、去系統架構查一下再回來，剛剛看的地方就不見了。

**代價**　兩頁操作方式不同：MR 頁點卡片畫線，系統架構頁點卡片開局部圖。

**落點**　`viewer/src/components/FlowCanvas.vue` 的 `placeView`、`savedViews`、`components/MainCanvas.vue` 的 `startsByMode`、`viewKey`、`composables/useArchitectureFocus.ts` 的 `applyTraceStarts`、`crates/core/src/view/architecture/map_projects.rs` 的 `split_map_projects`、`viewer/src/view-data/map-projects.ts` 的 `listMapProjects`

## 9.54 主要用途改成本機 CLI 搭配 agent，拿掉 CI 整合

**決定**　digua 不再接 CI：拿掉 `digua publish`、貼 GitLab／GitHub comment 的程式（`forge`、core 的 `comment`）和 `ci-templates/`。使用情境改成：使用者收到 MR，在本機請 AI agent 用 digua 分析；使用者看 viewer，在終端機問 agent 問題，agent 用 digua 的查詢指令回答，必要時把結論寫成筆記放進畫面（筆記後來拿掉，見 9.56）。viewer 保留，是主要的畫面。對話留在終端機的 agent，viewer 不做對話面板。

**為什麼**　實際用起來，審 MR 時身邊就有 agent，比讀一份貼在 MR 上的固定報告更常用；固定報告回答不了「這裡為什麼這樣」這種臨時的問題。在 viewer 裡做對話面板等於在 digua 裡再接一次模型、處理金鑰、跑工具迴圈，做出比終端機裡的 agent 更弱的東西。

**代價**　沒有自動出現在 MR 上的報告，要有人在本機跑；不會用 agent 的人只剩 `report.html`。

**落點**　`crates/cli/src/main.rs`、`docs/plans/2026-12-08-agent-cli.md`

## 9.55 `digua serve` 用標準函式庫的伺服器，一般請求單執行緒處理，只服務本機

**決定**　`digua serve` 只用 `std::net::TcpListener`，綁 `127.0.0.1`。每條連線先在自己的執行緒讀完請求（`ReceivedRequest`），再照讀完的順序交給主執行緒；主執行緒一次處理一個，回完就關掉連線。連線開著卻還沒送資料時最多等 120 秒，開始送之後每次讀取最多等 5 秒；路由列在第 3 章的對外介面。畫面每 2 秒輪詢焦點，選取停 500 ms 後才送。Host 不是 `127.0.0.1` 或 `localhost` 的請求一律 403；`/api/context` 只收 `application/json`。

處理請求時唯一的例外是終端機面板的 `GET /api/terminal`（9.80）：主執行緒照樣檢查 Host、Origin 和 token（第 8 章），回 101 之後把這條 socket 交給一條自己的執行緒，主執行緒馬上回去接下一個請求。WebSocket 的格式交給 `tungstenite`，只用它的同步 API，不開 TLS；PTY 交給 `pty-process`。

**為什麼**　使用者只有一個人、一個分頁，請求很少，不值得為此加 async runtime 或 HTTP 套件（9.1、9.17）。輪詢比 WebSocket 或 SSE 簡單，2 秒的延遲對「agent 寫完焦點、人看到」夠快。綁 localhost 只擋得住別台機器；瀏覽器裡別的網站還是能對 `127.0.0.1` 送請求，DNS rebinding 甚至讀得到回應。檢查 Host 擋住 rebinding，要求 JSON 讓別的網站沒辦法用不經 preflight 的表單送出假的選取。

讀請求不放在主執行緒，是因為瀏覽器會先開好連線、之後才送請求。原本主執行緒會等這種連線 5 秒，實測開三條就讓下一個請求等了 17.9 秒；等滿 5 秒還會先回 400 關掉，之後才在這條連線上送的請求就失敗。讀請求的執行緒只碰自己的 socket，路由照樣在主執行緒跑，不用重新想鎖。

終端機的 WebSocket 會一直開著，留在主執行緒就會卡住其他所有請求。比過三種做法：

- 每個連線都開執行緒：起始頁和報告的路由都要改成可以跨執行緒共用，每支 API 都得重新想鎖，風險跟改動都最大。
- 換成 async runtime 加 HTTP 套件（tokio 加 axum 或 hyper）：相依多一大包，也違反「不用 async」的寫法規則。
- 只有升級成 WebSocket 的那條連線開執行緒：一般請求的行為完全不變，多出來的執行緒只碰終端機自己的狀態（`TerminalSession` 裡用 `Mutex` 保護）。

選最後一種。`tungstenite` 是 MIT 或 Apache-2.0，只管 frame 的編解碼，不綁任何 runtime，可以直接包住已經讀過請求的 `TcpStream`。PTY 當時選了只依賴 `rustix` 的 `pty-process`，因為那時只編 Linux；要支援 Windows 之後換成 `portable-pty`（9.98）。兩個都過 `cargo deny check`。

**代價**　見 11.42。開著沒送資料的連線各占一條執行緒，最多 120 秒，沒有設上限。WebSocket 的執行緒用同步 API，沒辦法同時等「畫面送來的訊息」和「程式的新輸出」，所以 socket 設 10 ms 的讀取逾時，兩邊輪流看：輸出最多晚 10 ms 才送出，終端機接著的時候這條執行緒一秒醒來約 100 次。

**落點**　`crates/cli/src/received_request.rs` 的 `receive_requests`，`serve_command.rs` 的 `serve_request`、`http_exchange.rs` 的 `route_request`、`is_local_host`、`terminal_endpoint.rs` 的 `TerminalEndpoint::open`、`terminal_connection.rs` 的 `serve_terminal_connection`、`viewer/src/composables/useServeBridge.ts`

## 9.56 筆記和畫面選取是報告資料夾裡的 JSON 檔（筆記已拿掉）

> 2026-12-13 拿掉筆記：`digua note`、`notes.json`、`GET /api/notes`、畫面的筆記分頁都沒有了。`context.json`、目標字串的認法和結束碼 2 照舊，現在由 `digua focus`（9.82）和 `digua query` 使用。

**決定**　agent 寫的筆記存在 `notes.json`，畫面目前的選取存在 `context.json`，都跟報告放在同一個資料夾，格式見 `schemas/notes.schema.json`、`context.schema.json`。寫檔先寫暫存檔再改名。筆記的目標字串依序認：`table:表名`（對得到唯一一張帶 schema 的表時，改存成那個全名）、`card:卡片 id`、頁面或 API 的 route、symbol 名稱。名稱對到好幾個 symbol 時，`note add` 和 `query impact` 以結束碼 2 結束，stdout 是候選清單。

**為什麼**　agent 和畫面都已經認得這個資料夾，檔案不需要另一個常駐的程式；`digua serve` 沒開時，agent 一樣能寫筆記，之後開畫面就看得到。結束碼 2 讓 agent 不用解析錯誤訊息就知道要換一個更精確的名稱。表名存成全名，筆記才落得到畫面上的資料表卡。

**代價**　兩個 agent 同時寫筆記會互相覆蓋（後寫的贏），沒有鎖。

**落點**　`crates/core/src/query.rs` 的 `find_focus_target`、`resolve_table_name`、`crates/cli/src/report_folder.rs`、`query_command.rs`、`focus_command.rs`、`context_command.rs`

## 9.57 MR 畫布排完之後，卡片往群組頂端靠

**決定**　MR 審核的畫布由 ELK 排完之後，每個群組由內往外整理一次：群組裡的卡片和子群組依原本的 y 由上往下處理，x 不動，往上推到碰到水平範圍重疊的區塊為止，間距 24 px；群組框縮到剛好包住內容。ELK 的線路線跟著作廢，改用 `buildDirectRoute` 畫直線。

**為什麼**　ELK layered 為了讓線好走，同一欄的卡片常常上下拉得很開，大 MR 的畫布又高又空。計畫原本想「依 x 分欄再由上往下排」，實測兩種分欄法都不好：只看 x 起點會讓寬卡片伸進隔壁欄、往上靠時疊在一起；改成水平範圍重疊就算同一欄，又會串成一大欄，畫布反而更高。往上靠只看真的會撞到的區塊，保證不重疊，也不會比原本更低。在一份 66 張卡的真實報告上，畫布高度從約 6200 px 降到約 5200 px。

**代價**　見 11.43。

**落點**　`viewer/src/layout/column-compaction.ts` 的 `compactColumns`、`viewer/src/composables/useCanvasModel.ts`

## 9.58 從改動往下追，只走改到的行碰到的線

**決定**　TS extractor 在每條呼叫、render、引用的邊上記 `touch_lines`：呼叫或 JSX 開頭標籤佔的每一行，加上呼叫結果存成變數（含解構）之後被用到的行；那個變數再被拿去組另一個變數（物件、條件運算）時，多追一層，連那個變數被用到的行也算；交給另一個呼叫當參數的不算，那個值屬於被呼叫的函式（`summary = useReportSummary(..., machines.machinesForUrl)` 不讓 `summary` 被用到的行算碰到 `machines` 的來源）。同一個函式重複呼叫同一個目標時，各處的行合在一起。core 從整個 repo 的 diff 算出 head 這邊改到的行（新增的行，以及刪除發生的位置），對每個內容改過（`ChangeKind::Body`）的 symbol，列出 `touch_lines` 和改到的行有交集的下游，寫進報告的 `change_reach`。viewer 從一張改動卡往下追線、往下長出卡片，以及「只看改動」找改動會經過的入口時，不走 `change_reach` 沒列到的線；往上追照舊。點一張卡追上下游時，只畫兩端都是真正那張卡的線：起點收在這張卡底下（「底下還有 N 個檔案」），或終點收在別張卡底下的線，雖然畫面上接在卡上，追的時候都不算。終點收在別張卡底下時，線會接到收著它的卡上，例如 `ReportPage` 呼叫收在路由卡底下的工具函式，畫出來就像「下游」連回路由，看起來方向反了。這些卡要看，從左邊清單按「長出」。原本這些線也算，一個元件往下會連到隔了 8 層呼叫的 `reportCalls`，違反「上下游只看一層」；第一版改成「改動碰得到那個檔案才算」，但碰得到是以整個檔案判斷，同一個檔案裡的其他函式也一起被算進去，`ClientLogEndpoints` 照樣漏進來。

**為什麼**　改動的最小單位是整個函式，一個元件只加了一行 `onRetry={summary.retry}`，它呼叫的每個 hook 都被當成下游，審的人會以為這一行影響那麼多東西。實際上這一行只碰到它所在的 JSX 元素，和 `summary` 的來源 hook。這些線沒被拿掉：它們是通往其他改動的路，從別張卡往上追、或看完整路徑時照樣看得到，只是不算「這個改動的下游」。

點了長出上下游時，「誰收著誰」可能繞成圈（A 從 B 長出來、B 的框又收在 A 的框裡），兩個框就都接不回區域群組，裡面的卡不會進排版圖，ELK 會因為線連到不存在的卡而丟例外、畫面停住。框和框之間的歸屬在排版前先檢查，繞成圈就在那個框斷開，改放回它的專案群組；往上找框的時候也記走過的卡，不會繞圈。落點：`viewer/src/layout/depth-frames.ts` 的 `findFramedAncestor`、`mapParentFrames`。

**代價**　見 11.39。

**落點**　`extractors/typescript/src/collectors/touch-lines.ts` 的 `listTouchLines`、`source-context.ts` 的 `createEdgeEvidence`、`extractors/typescript/src/snapshot/snapshot-builder.ts` 的 `mergeTouchLines`；`crates/core/src/compare/change_reach.rs` 的 `compute_change_reach`、`diff_slicer.rs` 的 `list_changed_lines`；`crates/core/src/view/graph_builder.rs` 的 `create_view_edge`（`off_change`）、`viewer/src/view-data/review-links.ts` 的 `collectLinks`、`filter/edge-trace.ts` 的 `collectTracedEdges`、`crates/core/src/view/review/path_cards.rs` 的 `list_anchors`、`walk_linked`，`layout/review-canvas.ts` 的 `buildLinkEdges`（`foldedSource`、`foldedTarget`）

## 9.59 點卡片只選取，長出卡片改成按鈕

**決定**　MR 畫布上點一張卡或一個方法，只做選取：畫出一層上下游的線，列到左邊「畫布」分頁，不改動畫布上有哪些卡。每個選取底下列出它的上游、下游各幾張，每張一行；「只看改動」時每行前面有一個眼睛，像設計軟體的圖層面板：睜開代表在畫面上，劃掉代表不在，點了就把那一張放上畫布或拿掉，一次只動一張；一邊有兩張以上不在畫面上時，標題旁有「全部顯示」。有改動、是入口或在改動路上而一直在畫面上的卡，眼睛不能點。取消選取時，它叫出來的卡一起拿掉。第一版是每個方向一顆「長出 N 張」，改成圖示「＋N」「－」之後沒人看得懂是加什麼、減什麼，名字和按鈕也對不起來，所以改成名字前面直接切換。看細節照舊用卡片上的「詳情」按鈕。上下游的名單照畫線的規則算：改動卡往下只列改動碰到的。

**為什麼**　原本點一下同時畫線又長出卡片：看一眼關係和改變畫布共用同一個動作，點幾張卡畫布就一直重排、視線被拉走，好幾張卡互相長出對方時還繞出圈讓排版當掉（9.58）。資料血緣與相依圖工具的常見做法是點一下選取並亮出相鄰的線，展開鄰居和看細節各自是另一個動作；展開放在明確的按鈕、事先寫出會多幾張，比雙擊這類看不到的手勢好找。

**落點**　`viewer/src/view-data/card-neighbors.ts` 的 `mapCardNeighbors`、`filter/card-reveals.ts` 的 `mapRevealedCards`（`CardPin`）、`composables/useCardReveals.ts` 的 `toggleCardPin`、`addCardPins`、`useCanvasModel.ts`（`pins`）、`components/PickNeighbors.vue`、`CanvasPanel.vue`、`UiIcon.vue` 的 `eye`、`eye-off`

## 9.60 詳情裡的程式碼照 IDE 的樣子排

**決定**　詳情面板裡的簽章、diff、SQL、型別一律用等寬字，照 VS Code Dark+ 的慣例上色：宣告類關鍵字藍色、流程類關鍵字紫色、型別青綠、函式名黃色、字串橘色、數字淡綠、註解灰綠斜體、變數淡藍。上色用自己寫的小 tokenizer：只分關鍵字、字串、數字、註解，識別字後面接 `(`（含泛型）就是函式名，大寫開頭算型別，其餘算變數；SQL 只把關鍵字上色。類別的成員清單像 IDE 的大綱，一行一個成員、前面是種類圖示，這次改到的成員左邊有一條顏色（新增綠、修改橘、刪除紅），哪個成員改了什麼由 core 用系統地圖同一套成員位置算好，放在 `architecture.member_changes`。檔案路徑改成麵包屑，在 `/` 之間斷行，旁邊有複製鈕。程式碼字型清單把等寬字型和 `monospace` 排在中文字型前面。

**為什麼**　原本程式碼和說明文字看起來一樣：字型清單把中文字型排在 `monospace` 前面，電腦上沒有 Cascadia、Consolas 時，英數字落到中文字型的比例字；簽章、diff 也沒有顏色，看不出哪裡是名字、哪裡是型別。不用 highlight.js 這類套件：報告是一個檔，套件會多出約 60 KB，而這裡只需要分出幾種詞。

**代價**　tokenizer 不認語法結構：C# 屬性名、TS 的大寫常數都會被當成型別上色，`const f = () =>` 的 `f` 算變數不算函式。

**落點**　`viewer/src/layout/code-tokens.ts` 的 `splitCodeTokens`、`components/CodeText.vue`、`DetailCode.vue`、`DocBlock.vue`、`ClassDetails.vue`、`PathCrumbs.vue`、`styles/theme.css` 的 `--font-code`、`--syntax-*`；`crates/core/src/view/architecture/member_changes.rs` 的 `map_member_changes`

## 9.61 卡片上的標籤和收合按鈕改成圖示

**決定**　卡片左上的種類只留圖示，「檔案」「類別」「介面」「頁面」這幾個每張卡都一樣的字放進滑過說明和螢幕閱讀器文字；資料表的資料庫種類、外部服務的種類（「搜尋索引」「HTTP 服務」）照舊寫字，因為那是圖示分不出來的資訊。成員的改動照 VS Code 原始碼控制的慣例寫成 **A**（新增）、**M**（修改）、**D**（刪除）並上色。「中間經過 N 個檔案」改成「⋯ N」，「收起」改成向上的箭頭，「只開一層」改成 ↳，左邊清單的上下游用眼睛切換（9.59）。每個圖示都有滑過說明和 `aria-label`，寫出完整的意思。「底下還有 N 個檔案」和上下游的切換鈕維持文字。

**為什麼**　同樣的字每張卡、每一列都重複，畫面滿是「檔案」「修改」「收起」，讀起來像機器產生的；IDE 和程式碼審查工具都用圖示和單字母表示這類狀態。改動不只靠顏色：字母本身就分得出來。

**落點**　`viewer/src/components/CardNode.vue` 的 `GENERIC_TAGS`、`CHANGE_MARKS`、`card-node.css` 的 `.change-mark`、`RegionNode.vue`、`PickNeighbors.vue`、`UiIcon.vue`、`styles/theme.css` 的 `.sr-only`、`filter/review-depth.ts` 的 `addSkippedTag`

## 9.62 選取清單用號碼對應畫布，一筆一行；左邊欄可以拉寬

**決定**　選取依選的順序編號，清單每筆前面和畫布上那張卡（或那一列方法）的左上角掛同一個號碼。清單平常一筆一行：號碼、名稱、目前方向、展開鈕、取消鈕；同時只展開一筆，新選的那筆自動展開，展開後才看得到方向切換和上下游的眼睛清單。選了方法、也選了它所在的卡時，方法縮排排在卡底下，號碼不變。滑過清單的一筆，畫布上那張卡亮外框；滑過畫布上的卡，清單裡對應的那筆亮外框；只動外框，不動線（9.20）。左邊欄和右邊抽屜一樣，可以拖中間的分隔線調寬度（220 到 640 px），也可以用方向鍵，寬度記在版面偏好。

**為什麼**　選了五張卡以上，清單每筆都展開成好幾行，要對應畫布只能一筆一筆讀檔名，`ReportPage.tsx` 和 `ReportPage` 這種又分不清。用號碼不用顏色：藍、紫已經代表下游、上游，而且不能只靠顏色。號碼像地圖搜尋結果的 A、B、C 圖釘。

**落點**　`viewer/src/filter/pick-order.ts` 的 `listPickEntries`、`components/PickItem.vue`、`CanvasPanel.vue`、`CardNode.vue` 的 `.pick-number`、`FlowCanvas.vue` 的 `traceNumbers`、`SplitDivider.vue`（`leading`）、`App.vue`、`composables/useLayoutPrefs.ts` 的 `listWidth`

## 9.63 系統架構的資料表寫整個程式碼對它的操作

> 資料庫卡隨系統地圖被 9.94 拿掉，只給它用的 `architecture.databases`（`database_groups.rs` 的 `build_database_groups`）之後也從 ViewData 拿掉了。

**決定**　系統架構地圖上，資料庫卡裡每張表後面的操作，合併這次 MR 碰到的操作（`tables`）和整個程式碼對這張表的所有操作（`column_access`），照 SELECT、INSERT、UPDATE、DELETE 的順序列，只要有寫入就標成寫入色。

**為什麼**　原本只取這次 MR 碰到的操作，系統架構看的卻是整個系統：一個只讀資料表的 MR，會讓地圖上每張表都只剩 SELECT，像整個系統都不寫入。驗證的 repo 有 20 張表在別處會被寫入，地圖上全部顯示成只有 SELECT。

**落點**　`crates/core/src/view/architecture/database_groups.rs` 的 `map_table_operations`、`list_table_names`，`viewer/src/layout/system-cards.ts` 的 `buildDatabaseCards`

## 9.64 系統架構的路徑列到終點，分頁面、API、排程三塊

**決定**　系統架構左邊的路徑只分三塊：頁面、API（HTTP、gRPC，加上 GraphQL 的 `Query.`／`Mutation.`／`Subscription.` 欄位）、排程（排程工作和背景服務）；GraphQL 型別底下的內部欄位不列。頁面點開列出它打的每支 API，每支後面寫它最後碰到什麼（寫入哪些表、讀幾張表、哪些外部服務），寫入的排前面；API 和排程點開列出它碰到的每張表和每個外部服務，寫入在前。頁面從路由 render 的每個元件一起往下走（系統地圖的頁面入口新增 `renders`），走到請求就停，只算打到 API 那一塊入口的請求；每支 API 再各自往下走，同一張表被兩支 API 碰到時兩支都列。走訪記住走過的方法，不列舉每一條呼叫鏈，最多走 4000 個方法。勾選一列，就把它的路線畫到地圖上（之後改成焦點區的分欄畫法）。

**為什麼**　原本每個入口列舉呼叫鏈，只留 10 條、數到 500 條就停，頁面底下滿是「500 條路徑」，前幾條又多半是元件互相 render，跟這頁打了哪些 API、寫了哪些表無關。頁面入口原本只記路由 render 的第一個元件，像 `/insight/report` 只從 `HomePage` 開始走，真正的報表元件根本走不到，很多頁顯示 0 支 API。GraphQL 前端請求有八百多條打到型別底下的欄位，當成 API 會把清單洗掉。

**落點**　`crates/core/src/view/architecture/system_graph.rs` 的 `build_entrypoint`、`list_entrypoint_placements`，`system_member_ref.rs`，`system_entrypoint.rs` 的 `renders`；`crates/core/src/view/architecture/catalog_routes.rs` 的 `list_catalog_routes`、`route_reach.rs` 的 `RouteReach::walk`、`entry_catalog.rs` 的 `find_section`，`viewer/src/view-data/route-ends.ts` 的 `describeRouteEnds`，`components/EntryItem.vue`、`RouteRow.vue`

## 9.65 不給 `--report` 的 `digua serve` 開起始頁，在畫面上選專案和 MR

**決定**　`digua serve` 沒給 `--report` 時先開起始頁，給了 `--report` 的行為不變。第一步選專案：用過的 repo 記在 `$XDG_CONFIG_HOME/digua/projects.json`（沒設就是 `~/.config/digua/projects.json`），最近用的排前面，最多 12 個；輸入的路徑要是 git repo，存的是它的根目錄。第二步選 MR：origin 的主機名稱含 `github` 就跑 `gh pr list --json number,title,headRefName,baseRefName,author --repo <owner/repo>`，含 `gitlab` 就跑 `glab mr list -F json`；沒裝、沒登入或列失敗時，畫面寫出原因，改從 branch 挑。不論有沒有 MR 清單，都可以自己挑 head 和 base，base 預設是 `origin/HEAD` 指的 branch。選好之後，伺服器開一條執行緒：先 `git fetch origin` 那兩個 `origin/` 開頭的 branch，再跑跟 `digua analyze` 同一段程式（`run_analyze`），報告寫到 `$XDG_CACHE_HOME/digua/reports/<repo 名稱>-<路徑雜湊>/<mr-編號 或 branch-名稱>/`，最後寫 `source.json` 記下 merge-base 和 head 的 commit。下次選同一個 MR，兩個 commit 都沒變就直接開舊的報告（9.93 再加上 `analyzer_fingerprint` 要一樣）。畫面每秒輪詢 `/api/analysis` 顯示跑到哪一步，失敗就顯示錯誤訊息；做好之後伺服器改服務這份報告，畫面換成 viewer，頂列左邊多一個「回起始頁」（原本叫「換一個 MR」，9.71 改名）回到 `/start`。extractor 依序找環境變數 `DIGUA_CSHARP_EXTRACTOR`、`DIGUA_TYPESCRIPT_EXTRACTOR`，執行檔旁邊的 `extractor/`（release 打包的位置），再往上找 repo 裡的 build 輸出；起始頁列出找到哪幾個。`AnalyzeArguments`、`compose_extensions` 因此從 `main.rs` 搬到 `analyze_arguments.rs`。

**為什麼**　不會用 agent、記不住 CLI 參數的人，也要能自己開一個 MR 來看。MR 清單交給使用者已經登入的 gh、glab，digua 不碰 token，也不連其他地方。直接呼叫 `run_analyze`，不另外起一個 digua 子行程，進度才回報得出跑到哪一步。多開的只有分析這一條執行緒，接請求的部分照 9.55 維持單執行緒，進度沿用輪詢。路徑雜湊用自己算的 FNV-1a，不用標準庫的 `DefaultHasher`：它不保證每個 Rust 版本算出一樣的值，換版之後快取會全部對不上。gh 一律帶 `--repo`：origin 用 SSH 別名（例如 `github-personal`）時，gh 認不出那是 GitHub。

**代價**　fork 來的 PR 用 branch 名稱 fetch 不到，會分析失敗（貼連結的話改抓 MR 的 ref，見 9.69）。同一時間只能跑一個分析。列 MR 清單時要等 gh、glab 跑完，這段時間伺服器不回其他請求。SSH 別名的 GitLab 主機不知道真正的網址，只能在 repo 裡直接跑 glab，原始碼連結也沒有。glab 寫的時候這台機器沒裝，JSON 欄位照 GitLab API 的 MR 格式（`iid`、`source_branch`、`target_branch`、`author.username`）寫，沒有實際跑過；gh 也沒裝，畫面上走的是改從 branch 挑的那條路。快取資料夾不會自己清。

**落點**　`crates/cli/src/start_session.rs` 的 `StartSession::route`、`analysis_job.rs` 的 `AnalysisJob::start`、`run`，`change_listing.rs` 的 `ChangeListing::load`、`find_default_base`，`forge_remote.rs` 的 `ForgeRemote`，`merge_request.rs` 的 `parse_github_list`、`parse_gitlab_list`，`report_cache.rs` 的 `compute_report_folder`、`format_change_label`、`list_fetched_branches`，`report_source.rs` 的 `ReportSource`，`recent_projects.rs`、`user_dirs.rs`、`extractor_paths.rs` 的 `ExtractorPaths::locate`，`analyze_arguments.rs` 的 `run_analyze`，`serve_command.rs` 的 `create_responder`；`viewer/src/start/start-page.ts` 的 `selectServedView`、`components/StartPage.vue`、`StartPageLink.vue`、`composables/useStartPage.ts`、`main.ts` 的 `startApp`

## 9.66 系統架構勾選路線時，焦點區排成四欄，地圖只標位置

> 「地圖只標位置」隨系統地圖被 9.94 拿掉：路線卡的定位改成跳到相依地圖上列著那張卡的那一層。

**決定**　系統架構左邊勾了路線（9.64），焦點區就換成路線模式：四欄依序是頁面、API／排程、後端、資料表與外部服務，每條路線一串卡，線一律畫出來。後端中間經過的方法先收成一張卡，標題是最後走到的方法（使用者要先看到走到哪裡，經過幾個是其次），前面寫種類字（`method`，對應資料表的屬性寫 `dbset`），下面小字只寫它的類別，右上角是「展開 N 步」按鈕（`stepToggle`；原本「點了展開」跟種類字同色排在一起，讀起來像同一個詞，步數又混在類別那一行），點了才一個方法一張卡展開，這張卡留在最前面、標題換成「經過 N 步」、按鈕換成「收合」，再點一次收回去（原本展開後它就消失，收不回去）；同一個方法連續經過介面、實作、子類別時（`IMapping` → `Mapping` → `FacebookAdMapping<T>` 的 `EnsureCompleteAsync`）合成一張卡，標題是方法名，泛型類別的 `` `1 `` 寫成 `<T>`，原本一個類別一張卡，同名的方法連排好幾張看起來像重複；路線卡的種類字寫 `method`（路線最後經過的 EF Core `DbSet` 屬性寫 `dbset`，原本也寫 `method`；資料表卡的「讀取／寫入」照清單的 `ends[].writes`，不看最後一段的種類），下面一行前面寫 `class`，接真正執行的那個類別，經過的介面或父類別寫在括號裡（`class FacebookAdMapping<T>（經過 IMapping、Mapping）`），API 卡不寫種類字；原本卡頭寫 `class`、標題卻是方法名，分不出哪個是類別、哪個是方法；路線上的線一律當成追到的線，加粗、用亮藍、沿方向流動，跟 MR 審核點選後的線一樣；路線卡的 ⓘ 打開卡片背後真的方法（`mapTarget` 加 `mapMember`，合併的卡片取最後那個實作類別的方法；資料表、外部服務直接用它們自己），原本拿 `route-hop:` 開頭的卡片 id 去找類別，細節是空的；API 或排程本身就是入口時沒有頁面欄。路線卡比一般卡窄（最少 240 px，方法名或類別鏈比較長時照 `measureCardWidth` 跟著變寬，原本固定 240 px，長的方法名會被切掉），打開路線模式時焦點區至少佔畫面寬度六成。大地圖在有勾路線時不再畫線，只把路線經過的卡留亮、其他卡變淡。焦點區標題寫「路線：N 條」，關閉鈕清掉勾選的路線；畫布切成「分頁」時，局部圖分頁上的數字在路線模式算勾了幾條路線（否則算選取數），從沒勾到勾了第一條路線也跟第一次選取一樣自動切到局部圖，原本只看選取數，勾路線時數字永遠是 0、也不會切過去；沒勾路線時焦點區照舊是點卡片的自由焦點。系統地圖連同一個檔案（或類別）裡方法之間的呼叫也記下來，只略過方法呼叫自己。

**為什麼**　系統架構的地圖用 rectpacking 把資料夾塞滿，沒有方向，路線畫在上面只會是橫跨好幾個框的長灰線；地圖回答「在哪裡」，分欄回答「怎麼走」。「頁面 → API → 後端 → 資料」是固定順序的流程，照流程圖的做法分欄、把次要的中間步驟收起來。系統地圖原本丟掉同一個檔案裡的呼叫，TS 一個檔就是一張卡，`reportCalls.loadMetrics` 經過同檔的 GraphQL 文件才打到後端、`summaryReading.load` 經過同檔的函式才往下走，這些都斷掉，頁面因此列不出它打的 API。

**落點**　`viewer/src/layout/route-columns.ts` 的 `buildRouteColumns`、`groupSameMemberHops`、`formatTypeName`、`linkChain`、`findRouteDetailTarget`，`view-data/route-parts.ts` 的 `splitRoute`，`filter/route-map-marks.ts`，`composables/useFocusCanvas.ts`（`isRouteView`、`toggleRouteVia`），`useCanvasModel.ts`，`components/FocusPane.vue`、`MainCanvas.vue` 的 `focusCount`、`describeRouteDetails`，`filter/canvas-tabs.ts` 的 `countFocusItems`；`crates/core/src/view/architecture/system_map_builder.rs` 的 `map_edge_use`

## 9.67 系統架構焦點區的鄰居也用眼睛控制，預設全部顯示

> 「拿掉那張卡」改成上下游分開記，「全部隱藏」拿掉，見 9.139。

**決定**　系統架構點卡片打開的自由焦點，左邊「畫布」分頁的每個選取也列出上下游鄰居和眼睛，跟 MR 審核共用同一個元件，但預設相反：焦點區本來就畫出所有直接鄰居，所以眼睛預設睜開，點了把那張卡和連到它的線從焦點區拿掉，再點放回來；一邊有兩張以上拿掉時有「全部顯示」。選取的卡本身拿不掉。鄰居名單用拿掉之前的完整局部圖算，拿掉的卡才找得回來。路線模式（9.66）由左邊勾選的路線決定畫什麼，不出現眼睛。

**為什麼**　選了幾張卡之後，焦點區的鄰居一起擠進來，線很難讀；讓人一張一張拿掉不想看的鄰居，比再加一種篩選條件直接。兩種模式用同一個眼睛、同一個意思（睜開就是在畫面上），只是起點不同。

**落點**　`viewer/src/filter/focus-hidden.ts` 的 `removeFocusCards`，`composables/useFocusCanvas.ts`（`focusNeighbors`），`composables/useHiddenFocusCards.ts`（`hiddenFocusCards`、`toggleFocusCard`、`removeHiddenFocusCards`；agent 換聚焦時清空），`components/PickNeighbors.vue`

## 9.68 起始頁用伺服器列資料夾讓人點選 repo，不用自己打路徑

**決定**　起始頁加入新專案時，畫面列出一層資料夾讓人往下點，有 `.git` 的資料夾標成 repo、旁邊有「選這個」，點了照舊走 `POST /api/projects`。資料夾清單由伺服器的 `POST /api/folders` 給：帶 `path` 就列那一層，`path` 是 `null` 就從 `$HOME` 開始（沒有 `HOME` 就從 `/`）；名字開頭是 `.` 或 `$`（Windows 的 `$Recycle.Bin` 這類）的資料夾不列，依名字排序，不分大小寫。清單上方有一排捷徑：家目錄，加上 `/mnt` 底下名字只有一個英文字母的資料夾（WSL 掛 Windows 磁碟就在那裡），標成「C 槽」「D 槽」；在 Windows 原生執行時則列出本機磁碟機代號（`C:\`、`D:\`…）與已安裝的 WSL 發行版（透過 `wsl.exe --list --quiet` 組成 `\\wsl.localhost\<distro>\`），前端麵包屑與所在捷徑比對同步支援 Windows 磁碟與 UNC 路徑。還沒記住任何專案時直接攤開，有記住的專案時收在「加入其他專案」後面。貼路徑的輸入框留著，收在「直接貼路徑」裡。

**為什麼**　瀏覽器的資料夾挑選（`<input webkitdirectory>`、File System Access API）只給相對路徑或一個 handle，拿不到伺服器要的完整路徑，所以只能由本機伺服器自己列。伺服器只聽 `127.0.0.1`、會擋外來的 Host（9.55），列出的只有資料夾名稱，不讀檔案內容。

git 因為 dubious ownership 拒絕讀 repo 時（WSL 裡 Windows 磁碟的檔案擁有者是 root），`POST /api/projects` 回 409 和 git 訊息裡的 repo 根目錄，畫面跳出確認視窗，寫出要信任的 repo 和會執行的 `git config --global --add safe.directory <repo 根目錄>`。使用者按「信任並加入」，畫面才送 `POST /api/trusted-repositories`；伺服器先確認 git 真的因為擁有者拒絕這個資料夾，才執行那行指令，再照常記住專案。

**代價**　任何能連到這個 port 的本機程式都看得到使用者資料夾的名稱。Windows 磁碟上的 repo 要使用者按一次信任才加得進來；digua 不自動略過 git 的這道檢查，因為信不信任這個 repo 是使用者的決定。按下去改的是使用者的全域 git 設定，不只影響 digua；digua 不會替使用者拿掉這一行。藏起來的資料夾點不進去，repo 放在 `.` 開頭的資料夾底下時要用貼路徑。一層底下的資料夾很多時一次全列，沒有分頁。

**落點**　`crates/cli/src/folder_listing.rs` 的 `FolderListing::load`、`load_system_places`、`load_mount_places`、`load_windows_drives`、`load_wsl_places`、`describe_drive`、`parse_wsl_distributions`、`build_wsl_place`，`start_session.rs` 的 `StartSession::list_folders`、`trust_project`、`respond_repository_failure`，`repository_failure.rs` 的 `RepositoryFailure`、`trust_repository`，`git.rs` 的 `add_safe_directory`，`user_dirs.rs` 的 `UserDirs::home`；`viewer/src/start/folder-picker.ts` 的 `parseFolderListing`、`listFolderCrumbs`、`isInsidePlace`，`parseUntrustedRepository`（`start-page.ts`），`composables/useFolderPicker.ts`、`useStartPage.ts` 的 `trustRepository`，`components/StartFolderPicker.vue`、`StartAddProject.vue`、`StartTrustDialog.vue`

## 9.69 起始頁可以貼 MR 連結，head 從 origin 上 MR 的 ref 抓，已合併的 MR 拿合併前的 base 比

**決定**　起始頁第 2 步最上面可以貼 MR 連結。網址裡有 `/-/merge_requests/<編號>` 當 GitLab，有 `/pull/<編號>` 當 GitHub，用網址的格式判斷，不看主機名稱。digua 讀每個記住的專案的 origin，找主機和專案路徑都對得上的（不分大小寫；origin 是沒有 `.` 的 SSH 別名時只比路徑），找不到就請使用者先在第 1 步加入那個 repo。有裝 glab 或 gh 就跑 `glab mr view <編號> -F json` 或 `gh pr view <編號> --json …` 查標題和目標 branch，base 填 `origin/<目標 branch>`；沒裝或查不到，base 先用 repo 的預設 branch，畫面寫出原因，使用者可以改。分析時 head 用 `git fetch origin +refs/merge-requests/<編號>/head:refs/digua/merge-requests/<編號>/head`（GitHub 是 `refs/pull/<編號>/head`）抓到本機的 `refs/digua/` 底下；伺服器只接受這兩種 ref，而且本機 ref 要跟送來的 head 一致。不論 MR 怎麼選來的，算出來的 merge-base 如果就是 head（head 已經在 base 裡，MR 已經合併），就用 `git rev-list --ancestry-path --merges --reverse <head>..<base>` 找最早一個把 head 帶進 base 的 merge commit，改拿它的第一個 parent 跟 head 算 merge-base。

**為什麼**　這台電腦沒有 glab、gh，MR 清單列不出來，只能自己打 branch 名稱。MR 的 head ref 是 GitLab 和 GitHub 自己維護的，不用登入工具也抓得到，來源 branch 刪掉了、從 fork 開的 MR 也都在，補掉 9.65 說 fork 的 PR 抓不到的代價。想回頭測已經合併的 MR 時，原本的算法會得到空的差異：head 已經是 base 的祖先，merge-base 就是 head 自己。merge commit 的第一個 parent 就是合併前的 base，跟當時 MR 頁面上看到的差異一樣；squash 合併時原本的 commit 不在 base 裡，merge-base 本來就是開分支的位置，不用特別處理。

**代價**　rebase 之後 fast-forward 合併的 MR 沒有 merge commit，git 看不出 MR 從哪裡開始，分析會失敗並請使用者自己填 base。沒裝 glab、gh 時，目標 branch 不是預設 branch 的 MR 要自己改 base，否則差異會多出目標 branch 跟預設 branch 之間的 commit。glab、gh 的 `view` 輸出沒有在這台電腦實際跑過，欄位照它們的 list 格式寫。`refs/digua/` 底下抓下來的 ref 不會自己清。

**落點**　`crates/cli/src/merge_request_link.rs` 的 `MergeRequestLink::parse`、`is_same_project`、`remote_ref`、`compute_local_ref`，`merge_request_lookup.rs` 的 `MergeRequestLookup::load`、`load_forge_details`，`forge_remote.rs` 的 `ForgeRemote::build_view_command`、`run_forge_tool`，`merge_request.rs` 的 `parse_github_view`、`parse_gitlab_view`，`analysis_job.rs` 的 `AnalysisJob::fetch_merge_request`、`find_merged_change_start`，`git.rs` 的 `fetch_merge_request`、`find_merging_commit`，`start_session.rs` 的 `StartSession::load_link_target`；`viewer/src/start/start-page.ts` 的 `parseMergeRequestLookup`、`buildLinkJob`，`composables/useStartPage.ts` 的 `loadLinkTarget`，`components/StartLinkForm.vue`、`StartProjectWorkspace.vue`

## 9.70 沒設 `DIGUA_DOTNET` 時，digua 自己找 dotnet

**決定**　跑 C# extractor 用的 dotnet 依序找：環境變數 `DIGUA_DOTNET`，PATH，`$DOTNET_ROOT`，`~/.dotnet`，`/usr/share/dotnet`，`/usr/lib/dotnet`，`/usr/local/share/dotnet`（Windows 是 `C:\Program Files\dotnet`、`C:\Program Files (x86)\dotnet`，檔名照 `PATHEXT` 補成 `dotnet.exe`，見 9.98），用第一個存在的檔案；node 只找 `DIGUA_NODE` 和 PATH。`DIGUA_DOTNET`、`DIGUA_NODE` 有設時只認它：它指到的檔案不存在，就算找不到，不再往 PATH 和安裝資料夾找。用的是一個完整路徑、而且環境裡沒有 `DOTNET_ROOT` 時，啟動 extractor 前把 `DOTNET_ROOT` 設成那個 dotnet 所在的資料夾。起始頁列出 dotnet、node 各找到哪一個；有 extractor 卻找不到對應的執行程式時，直接寫出要裝什麼、要設哪個環境變數。dotnet 跑不起來時，錯誤訊息寫的是 dotnet 和 `DIGUA_DOTNET`，不是 extractor 的 dll。整個找不到時，分析在匯出版本之前就停下來，說這個 repo 為什麼要用、怎麼裝（9.101）；這段訊息只剩設了 `DIGUA_DOTNET`、`DIGUA_NODE`、檔案也在，卻啟動不了的時候會出現。

**為什麼**　dotnet 官方的安裝腳本預設裝在 `~/.dotnet`，而且不會改 PATH；照著裝完的人，`digua serve` 一分析就失敗，錯誤訊息還說找不到 dll。要每個人自己去改 shell 設定才用得了，太難上手。extractor build repo 時跑的 `dotnet build` 沿用啟動它的那個 dotnet（`DotnetHost`），所以把 dotnet 找對、再補上 `DOTNET_ROOT`，裡面的 MSBuild 也找得到 SDK。設了環境變數卻指錯時不往下找，是因為使用者已經明講要用哪一支，悄悄換成別支會把設錯藏起來。端對端測試也靠這點假裝這台電腦沒有 dotnet：原本測試只清掉 PATH，GitHub 的 Linux、macOS runner 在 `/usr/share/dotnet`、`/usr/local/share/dotnet` 都裝了 dotnet，digua 照樣找得到，測試就失敗。

**代價**　PATH 以外的位置是寫死的清單，裝在其他地方的還是要設 `DIGUA_DOTNET`。這台電腦只實際跑過 `~/.dotnet` 這個位置（不設任何環境變數，對 `fixtures/csharp/call-graph` 跑 `digua analyze`，build 和快照都正常），系統套件的那幾個位置沒有跑過。

**落點**　`crates/cli/src/runner/extractor_runtime.rs` 的 `ExtractorRuntime::locate`、`find_program`、`find_broken_setting`、`is_present`、`list_install_folders`、`find_root`，`runner.rs` 的 `find_missing_root`、`describe_start_failure`，`start_session.rs` 的 `StartSession::list_projects`；`viewer/src/components/StartPage.vue` 的 `missingRuntimes`

## 9.71 起始頁可以只看系統架構，只讀一個 branch、不做比對

**決定**　起始頁可以切「MR 審核」「系統架構」（版面後來改成工作台，見 9.72），名稱和順序跟 viewer 頂列的模式切換一樣，選哪一個記在 `localStorage` 的 `digua.start-view`。系統架構只要挑一個 branch（預設是 repo 的預設 branch），送出的分析 `base` 和 `head` 都是它，另帶 `architecture_only`：伺服器只解析 head 的 commit、拿它同時當 base，報告放在快取的 `architecture-<branch>/`，跟比對同一個 branch 的 MR 報告分開。`run_analyze` 遇到 base 和 head 是同一個 commit 時只讀一次程式，快照複製一份當 base，進度跳過「讀 base」那一步，畫面只列四步。viewer 打開 base 和 head 相同的報告時直接進系統架構模式，頂列寫「系統架構」和 commit，不顯示模式切換；頂列回起始頁的連結從「換一個 MR」改成「回起始頁」。

**為什麼**　系統架構只用 head 快照的 `system_map`（9.44），不需要差異；但原本一定要挑一組 MR 或兩個 branch，才拿得到報告，只想看專案長什麼樣子的人也得先找一組比對，而且要讀兩次程式、等兩次 C# build。只讀一次，等待時間大約減半。兩邊用同一組名稱，使用者在起始頁選的跟打開後看到的是同一件事。

**代價**　架構報告沒有改動，MR 審核模式在這種報告裡沒有東西可看，所以藏起來；要審 MR 得回起始頁重新選。`AnalysisStatus::Running` 多帶一個 `architecture_only`，只為了讓進度少列一步。

**落點**　`crates/cli/src/analysis_job.rs` 的 `AnalysisJob::architecture_only`、`compute_change_label`、`resolve_change`，`analyze_arguments.rs` 的 `extract_revisions`，`analysis_status.rs` 的 `AnalysisStatus::Running`，`report_cache.rs` 的 `format_architecture_label`；`viewer/src/start/start-page.ts` 的 `buildArchitectureJob`、`listStageSteps`，`composables/useStartPage.ts` 的 `loadView`，`useCanvasNavigation.ts` 的 `initialMode`，`useReviewState.ts`，`components/StartArchitecturePanel.vue`、`StartReviewPanel.vue`、`TopBar.vue` 的 `isArchitectureOnly`、`StartPageLink.vue`

## 9.72 起始頁改成左右兩欄的工作台，列出最近開過的報告

**決定**　起始頁不再是一欄由上而下的「1 選專案、2 要看什麼」，改成左右兩欄。左欄 300 px 常駐：logo、找專案（超過 3 個才出現）、最近用過的專案、「從資料夾加入專案」、最下面的分析環境（extractor 和 dotnet、node 找到沒有，滑過看完整路徑；手機寬度時全部正常就藏起來）。右邊依狀態換內容：還沒有專案、或按了加入時是資料夾挑選；選了專案是工作區，標題列左邊是專案名和路徑、右邊貼 MR 連結，貼完的結果用亮藍框卡片放在標題下面，再下面切「MR 審核｜系統架構」，內容左邊是清單或表單、右邊 320 px 是「最近開過的報告」。打開起始頁時自動選好最近用過的那個專案。最近開過的報告由 `POST /api/reports` 讀快取資料夾，列出這個 repo 有 `source.json` 和 `view-data.json` 的報告（當時是 `impact.json`），最多 8 份、新的在前；點了送 `POST /api/reports/open`，伺服器只接受剛才列得出來的資料夾名稱，直接改服務那份報告，不重跑分析；有分析在跑時回 409。報告做好時把規模記進 `source.json` 的 `summary`（前端、後端專案數，資料表、外部服務、入口數，與改動的新增、修改、刪除數；資料表數跟畫布標題一樣先看 `schema`，沒有才看碰到的表），最近開過的報告在 MR 報告上掛 viewer 同一套新增、修改、刪除標籤，架構報告只寫時間，規模交給下面的專案概況，同一份報告不講兩次。工作區左下多一個「專案概況」：拿最近一份有摘要的架構報告，用 viewer 四個區的底色和框線畫成「前端 → 後端 → 資料庫／外部服務」的分叉，箭頭只畫在兩端都有東西的地方（沒有前端就不畫前端到後端），數量是 0 的區只寫「沒有」、不用虛線（虛線在 viewer 已經代表讀取的線和資料表分組），前端是 0 時那一格縮窄；860 px 以下改成直向的分叉、箭頭往下，不拆成四格數字。按鈕直接打開那份報告。只有舊版做的架構報告（沒有 `summary`）時，寫明要重新打開一次，不說「還沒看過」；在系統架構分頁時不放切換分頁的按鈕。切換專案時右邊整塊淡入、往上移 6 px（0.22 秒），離開時 0.08 秒淡出。起始頁的樣式只在 `StartPage.vue` 引入一次，全部包在 `.start-shell` 底下（CSS nesting），不用每個元件各自 scoped 引入。

**為什麼**　使用者說舊版像在填表單、東西擠在一欄、沒有特色，而且回到用過的專案、貼 MR 連結、看架構三種用法都常用。工作台讓專案常駐在左邊，右邊永遠是「這個專案現在能做什麼」，三種用法都在第一屏。最近開過的報告原本只能靠重選同一個 MR、等伺服器比對 commit 後重用，現在一點就開。樣式原本被十幾個元件各自 scoped 引入，報告範本因此多出 130 KB，只引入一次後比改之前還小。

**代價**　舊的報告沒有 `summary`；再分析同一組 commit、直接沿用舊報告時，從 `view-data.json` 補算後寫回 `source.json`（`save_missing_summary`），不用整個重跑。只打開最近開過的報告不會補。左欄佔掉 300 px，窄螢幕時改成疊在上面，第一屏看不到主要動作。最近開過的報告只看快取資料夾，快取被清掉就沒有了，也不知道報告做好之後 repo 有沒有新的 commit。

**落點**　`crates/cli/src/saved_report.rs` 的 `SavedReport::list`、`find`，`report_summary.rs` 的 `ReportSummary::compute`，`analysis_job.rs` 的 `AnalysisJob::save_source`、`save_missing_summary`，`report_cache.rs` 的 `compute_project_folder`，`start_session.rs` 的 `StartSession::list_saved_reports`、`open_saved_report`；`viewer/src/start/saved-reports.ts` 的 `formatSavedAt`、`filterProjects`，`composables/useSavedReports.ts`、`useStartPage.ts` 的 `selectLatestProject`，`listChangeBadges`、`listOverviewRegions`、`findLatestArchitecture`，`components/StartPage.vue`、`StartProjectOverview.vue`、`StartProjectRail.vue`、`StartRuntimeStatus.vue`、`StartProjectWorkspace.vue`、`StartReviewPanel.vue`、`StartArchitecturePanel.vue`、`StartRecentReports.vue`、`StartLinkForm.vue`、`StartLinkTarget.vue`、`StartAddProject.vue`、`StartWelcome.vue`、`start-page.css`

## 9.73 畫面文字照「說人話」檢視過一輪，原始碼連結照主機寫 GitHub 或 GitLab

**決定**　起始頁、viewer、伺服器會顯示在畫面上的中文，照使用者的「說人話」規則看過一輪：指到不存在的按鈕或步驟的改掉（說明裡的「回到全圖」、找不到專案時的「第 1 步」），同一個動作只用一個說法（「選這個」），含糊的句子補上主詞或下一步（「agent 只看得到前 N 個」「請重新分析一次」），信任視窗講清楚只對這一個路徑生效。起始頁的「開著的 MR」在 GitHub 的 repo 寫「開著的 PR」；細節面板的原始碼連結照網址主機寫「在 GitHub 打開」「在 GitLab 打開」，認不出來寫「打開原始碼」，原本一律寫 GitLab。原本叫「焦點圖」的畫面改名「局部圖」，跟旁邊的「系統地圖」成對：一個看全部，一個看你選的那一小塊或勾的路線。

**為什麼**　這些字照著做會找不到東西，或讀成相反的意思；信任視窗是安全確認，範圍講錯的代價最大。

**代價**　主機名稱不含 github、gitlab 的自架服務只會寫「打開原始碼」。

**落點**　`viewer/src/components/HelpDialog.vue`、`FocusPane.vue`、`StartProjectOverview.vue`、`CanvasHeader.vue`、`MainCanvas.vue`、`StartAddProject.vue`、`StartFolderPicker.vue`、`StartTrustDialog.vue`、`StatusBar.vue`、`SymbolDetails.vue`、`UnitList.vue`、`StartReviewPanel.vue`、`DetailHeader.vue`，`viewer/src/view-data/source-links.ts` 的 `describeSourceLink`，`start/start-page.ts` 的 `describeRequestKind`；`crates/cli/src/merge_request_lookup.rs` 的 `find_project`，`start_session.rs` 的 `StartSession::open_saved_report`

## 9.74 系統地圖分開記覆寫與實作，畫面寫出繼承關係，不畫成互相呼叫

**決定**　組系統地圖時，C# extractor 給的 `Overrides`（父類別方法到子類別的覆寫）和 `Implements`（介面方法到實作）不再併成 `calls`，各自記成 `overrides`、`implements`。畫面上：這兩種線用 MR 審核原本就有的點線畫，夠長的線中間寫「覆寫」「實作」（短於 64 px 不寫，字會擠成一團）；類別卡的資料夾後面接 `extends 父類別`、`implements 介面`，從這兩種線反推，泛型寫成 `<T>`；局部圖左邊的上下游清單在這種鄰居旁標「覆寫」「實作」（往下）或「父類別」「介面」（往上），同一張卡也有一般呼叫時不標；路線卡的類別寫成「`UserCache`（實作 `IUserCache`）」「`FacebookAdMapping<T>`（覆寫 `Mapping`，經過 `IMapping`）」。

**為什麼**　使用者看到 `McpOperationHandler<T>` 和子類別 `UpdateAdGroupByDailyMaxCostHandler` 之間兩個方向都有呼叫線，以為是迴圈相依。實際上只有子類別依賴父類別；父類別的 `Split` 呼叫自己的抽象方法、執行時跑到子類別的覆寫，這條線是為了讓影響穿過抽象方法往下追，不是程式碼依賴。兩條都畫成實線呼叫，看起來就是互相依賴，會誤導人。

**代價**　舊報告的系統地圖還是只有 `calls`，要重新分析才分得出來。`extends` 只寫得出有被覆寫的方法連到的父類別；子類別沒覆寫任何方法時，從系統地圖看不出它繼承誰。泛型的型別參數不知道實際填了什麼，一律寫 `<T>`。

**落點**　`crates/core/src/view/architecture/system_use_kind.rs` 的 `SystemUseKind`、`From<ViewEdgeKind>`，`system_map_builder.rs` 的 `map_edge_use`；`crates/core/src/view/architecture/lineage_builder.rs` 的 `collect_class_lineage`，`viewer/src/view-data/class-lineage.ts` 的 `mapClassLineage`（只把類別 key 排成文字），`dispatch-edges.ts` 的 `describeDispatchEdge`、`describeDispatchRelation`，`card-neighbors.ts` 的 `mapCardNeighbors`，`layout/route-columns.ts` 的 `describeRunningClass`，`view-data/type-names.ts` 的 `formatTypeName`、`describeClassKey`，`layout/route-path.ts` 的 `findRouteMidpoint`、`measureRouteLength`，`architecture-edges.ts`、`focus-canvas.ts`、`architecture-cards.ts`，`components/RoutedEdge.vue`、`FlowCanvas.vue`、`CardNode.vue`、`PickNeighbors.vue`

## 9.75 版本號和 release 交給 release-please，merge Release PR 才發版

**決定**　push main 時，release-please 照 Conventional Commits 前綴算下一個版本，開或更新一個「chore(main): release x.y.z」PR，裡面改 `Cargo.toml` 的 `workspace.package.version`、`Cargo.lock` 裡 `digua-cli`、`digua-core` 的版本，和 `CHANGELOG.md`。merge 這個 PR 才打 `vx.y.z` tag、建 GitHub release，同一個 workflow 接著 build 各平台的壓縮檔附上去（9.99）。1.0 之前，breaking change 只升 minor。原本 release workflow 要自己 push `v*` tag 才會跑，一直沒人打，所以一個 release 都沒有。

**為什麼**　commit 本來就照 Conventional Commits 寫，版本號可以自動算。不選每次 push 就直接發版的 semantic-release：一天 push 好幾次就會發好幾版，什麼時候發版應該由人決定。build 放在同一個 workflow，是因為 GitHub 不讓 `GITHUB_TOKEN` 打的 tag 再觸發別的 workflow。

**代價**　repo 設定要打開「Allow GitHub Actions to create and approve pull requests」，release-please 才開得了 PR。用 `GITHUB_TOKEN` 開的 Release PR 不會觸發 CI，merge 前看不到那個 PR 的檢查結果，merge 後 main 上照常跑。extractor 的版本（`extractors/typescript/package.json`、快照裡的 `extractor.version`）不跟著升。

**落點**　`release-please-config.json`、`.release-please-manifest.json`、`.github/workflows/release.yml`；`README.md`（英文，GitHub 預設顯示）、`README.zh-TW.md` 的「安裝」

## 9.76 畫面加一層瀏覽器端到端測試，照使用情境點一遍

**決定**　`viewer/e2e/` 用 Playwright 開真的 `digua serve`（或直接打開 `report.html`），照使用者的步驟點：起始頁加專案、信任視窗、貼 MR 連結（含已合併的）、挑 branch、只看架構、最近的報告、分析失敗；MR 審核的只看改動、選方法、上下游切換、細節、檔案樹；系統架構的入口搜尋、勾路線、局部圖兩種版面、實作與覆寫的標示；`digua focus`、`digua context` 跟畫面的往返。資料用 `fixtures/demo` 做的 git repo，extractor 換成重播 `viewer/e2e/fixtures/*-snapshot.json` 的假 extractor，不需要 .NET。CI 的 `browser` job 每次跑，失敗時上傳 Playwright 報告和 trace。

**為什麼**　單元測試各自都對，組起來在畫面上才錯的問題一再出現：只看改動時資料庫區寫「沒碰到資料表」、局部圖的數字一直是 0、細節面板破版、說明視窗按 Esc 關不掉（全域快捷鍵把 Esc 吃掉了，這一層測試寫好才抓到）。有人發 PR 時，測試是第一道關卡，畫面這一層也要擋得住。

**代價**　CI 多一個 job，要裝 Chromium，大約多一到兩分鐘。重播用的快照是錄好的，`fixtures/demo` 或 extractor 的輸出改了，要重新錄 `viewer/e2e/fixtures/base-snapshot.json`、`head-snapshot.json`。測試用畫面上的中文字找元素，改文字要一起改測試。

**落點**　`viewer/e2e/`、`viewer/playwright.config.ts`、`viewer/tsconfig.e2e.json`、`.github/workflows/ci.yml` 的 `browser` job、`CONTRIBUTING.md`；`viewer/src/components/TopBar.vue` 的 `runShortcut`

## 9.77 畫面分英文和繁體中文兩種語言，文字只寫在語系檔

**決定**　viewer 的畫面文字全部搬進 `viewer/src/i18n/en/` 和 `zh-TW/` 兩份語系檔，依區分檔（`common`、`shell`、`start`、`canvas`、`details`）。元件用 vue-i18n 的 `useI18n().t`；`src/` 底下的純邏輯資料夾（`view-data`、`filter`、`layout` 等）規定不能碰 Vue，改用同一套訊息格式的 `@intlify/core-base`，包成 `translate`、`translatePlural`。語言在頁面載入時決定一次：先看使用者在畫面上選過的（`localStorage` 的 `digua.locale`），沒選過就看瀏覽器語言，中文用繁體中文，其他一律英文。切換語言時存起來、重新載入頁面。頁面同時把語言寫進 `digua.locale` cookie，`digua serve` 每個請求照 cookie 挑錯誤訊息的語言，沒有 cookie 就看 `Accept-Language`，預設英文。測試裡，英文語系檔是 key 的標準：中文少一個 key、兩邊參數名稱不同、英文檔混進中文字，`messages.test.ts` 都會紅；`src/` 裡語系檔以外的地方出現中文字，`codeRules.test.ts` 會紅。單元測試和既有的端到端測試固定跑繁體中文，`viewer/e2e/english.e2e.ts` 用英文瀏覽器確認畫面上沒有剩下中文、語言切換和伺服器訊息都跟著變。

**為什麼**　想讓更多人用，GitHub 預設的 README 改成英文，畫面也要有英文。純邏輯的資料夾裡很多文字是組出來的（卡片標題、摘要、說明列），這些資料夾又規定不碰 Vue，所以翻譯核心要用不依賴 Vue 的那一層。語言只在載入時決定，純邏輯算出來的文字就不用處理響應式，切換時重新載入頁面最單純。伺服器的錯誤訊息是組好再送給畫面的，畫面沒辦法翻，所以伺服器要知道畫面現在用哪種語言；cookie 每個請求都會自動帶上，不用改每一支 `fetch`。

**代價**　切換語言要重新載入頁面。展開狀態的 key 一律用不翻譯的識別字（檔案樹的「其他」是 `other`，路徑分組是路徑種類 `api`、`screen`、`entry`），語言只換顯示的文字；不過檔案樹和路徑分組的展開狀態只放在記憶體，切換語言重新載入頁面後還是回到預設。終端機這一側（`digua --help`、`summary.md`、`digua query`、`digua context` 的文字輸出）怎麼挑語言，見 9.78。

**落點**　`viewer/src/i18n/`（`locale.ts`、`translate.ts`、`messages.ts`、語系檔）、`viewer/src/i18n-plugin.ts`、`viewer/src/vue-i18n.d.ts`、`viewer/src/components/LanguageSwitch.vue`、`viewer/src/main.ts`、`viewer/src/filter/file-tree.ts` 的 `OTHER_ROOT`、`path-groups.ts` 的 `groupPaths`、`viewer/src/test/import-in-locale.ts`；`crates/core/src/ui_language.rs` 的 `UiLanguage`，`http_request.rs` 的 `HttpRequest::parse_head`，`repository_failure.rs` 的 `RepositoryFailure::describe`，`runner.rs` 的 `describe_start_failure`，以及 `start_session.rs`、`analysis_job.rs`、`folder_listing.rs`、`saved_report.rs`、`merge_request_link.rs`、`merge_request_lookup.rs` 組訊息的地方；`viewer/e2e/english.e2e.ts`

## 9.78 終端機那一側照 locale 環境變數挑語言，`--help` 只有英文

**決定**　`digua` 在終端機跑的指令，照 `LC_ALL`、`LC_MESSAGES`、`LANG` 的順序取第一個有值的，`zh` 開頭用繁體中文，其他（包括 `C`、`POSIX`、都沒設）一律英文。這個語言用在 `digua analyze` 寫的 `summary.md`，以及 `digua query`、`digua context` 的 `--format text` 輸出（目前只有空欄位的「（無）」／「(none)」）。從起始頁觸發的分析，`summary.md` 照該次請求的語言（9.77 的 cookie）。語言的判斷和 `UiLanguage` 一起搬到 `digua-core`，因為 `summary.md` 是 core 組的；讀環境變數留在 `cli` 的 `main.rs`，core 只拿到已經讀好的值。`summary.md` 每一句的兩種寫法集中在 `SummaryText`，`summary.rs` 只排段落。extractor 啟動失敗的訊息終端機和畫面都會出現，終端機照 locale，畫面照 cookie。JSON 輸出的欄位名稱和值不翻，那是給 agent 解析的。`digua --help` 的說明只有英文：clap 讀的 doc comment（`DiguaCommand`、各指令的參數 struct 與欄位）寫英文，其他 doc comment 照舊用中文。

**為什麼**　瀏覽器有 `Accept-Language`，終端機對應的就是 locale 環境變數，判斷規則照 9.77：中文用繁體中文，其他英文，沒線索就英文。`summary.md` 多半是 agent 代跑、agent 先讀（`docs/agent-guide.md`），agent 的 shell 常常沒設 locale 或是 `C.UTF-8`，這時給英文，跟 GitHub 上的英文 README 一致；想看中文的人，本機 `LANG` 多半本來就是 `zh_TW.UTF-8`，不用多記一個參數。`--help` 不跟著 locale 換，是因為 clap 的 derive 在編譯期把 doc comment 變成說明文字，要換語言只能在執行期把每個指令、每個參數的說明重設一次，等於兩種語言各寫一份、還要對著參數名稱一個一個接，漏一個也不會有人發現；說明的主要讀者是 agent，英文最穩。

**代價**　中文使用者看到的 `--help` 是英文。改指令或參數時，說明要用英文寫。同一個 MR 換語言再分析一次，起始頁會沿用快取的報告，`summary.md` 留在第一次的語言（11.40）。

**落點**　`crates/core/src/ui_language.rs` 的 `UiLanguage::parse_locale_variables`；`crates/cli/src/main.rs` 的 `read_terminal_language`、`LOCALE_VARIABLES`；`crates/core/src/summary.rs` 的 `render_summary`、`crates/core/src/summary/summary_text.rs` 的 `SummaryText`；`crates/cli/src/plain_text.rs` 的 `render_answer`；`crates/cli/src/analyze_arguments.rs` 的 `run_analyze`、`report.rs` 的 `write_report`；`--help` 的英文說明在 `main.rs` 的 `CommandLine`、`DiguaCommand`，`analyze_arguments.rs`、`query_command.rs`、`context_command.rs`、`serve_command.rs` 的參數型別

## 9.79 agent 寫 `focus.json` 讓原本的架構圖聚焦，不另外存功能子圖

**決定**　看一個功能的架構，不是多畫一種圖，而是讓 agent 指揮原本的系統架構圖。`digua focus` 把 agent 給的目標字串算成報告資料夾裡唯一一份 `focus.json`：要顯示的卡（ViewData 卡片的 key）、要展開的成員（ViewData 節點的 id）、要選取的卡或成員，加上原本的目標字串、沒對到的目標、走不到入口的起點、被上限截掉的地方。裡面不放邊，也不放節點的資料；畫面拿這些 id 查表，放進既有的局部圖，線照 ViewData 的 `uses` 畫。它跟 `context.json` 方向相反：`context.json` 是畫面寫給 agent，`focus.json` 是 agent 寫給畫面。`--seed` 的起點由 core 沿著 ViewData 裡 head 這邊的邊走（`FeatureGraph`）：往下每種邊都走；往上走到入口就停，只有經過後端入口時，沿著前端的 `requests` 邊繼續走到頁面；起點本身是入口時照樣往上走。停下來的規則跟 `trace` 的 `collect_unvisited_callers` 同一條，用 `crates/core/tests/specs/agent_focus/focus_reach.rs` 的 `entrypoints_above_a_symbol_seed_match_what_digua_query_impact_answers` 對齊。`--show`、`--expand`、`--select` 讓 agent 直接列卡和成員，可以跟 `--seed` 混用；沒給 `--select` 時選起點。重新分析時照存著的目標字串重算，對不到的列進 `unresolved`。

**為什麼**　使用者要的是「AI 幫我操作那張架構圖」：選卡、往上往下展開、把無關的藏起來，不是另一種畫面。之前的作法把每個功能子圖存成一份 `kind` 是 `feature` 的 `ViewData`（`views/<名稱>.json`），等於把節點、邊、卡片、補充資料再抄一份：schema 多一種、viewer 多一套解碼、伺服器多一個清單 API，每次重新分析還要逐份重算，畫面也得為它另做一張圖。改成只存 id，`ViewData` 回到「描述程式碼」這一件事，焦點只是一小份狀態；畫面上的每張卡、每條線一定來自 `view-data.json`，id 對不到就不畫，規則 3 不用對第二份資料再驗一次。寫 JSON 而不是模擬點擊：agent 不用等畫面開著，結果寫得進測試，也看得到 digua 實際算出什麼。起點沿著 `ViewData` 的邊走、不建 `CodeGraph`，是因為資料表、`DbSet`、外部服務是 `ViewData` 組出來的節點（第 8 章「圖上的線」），`CodeGraph` 走不到表，也沒辦法拿表當起點往上走；`trace` 的往下追滿 5000 個時還會不出聲地停下來。

**代價**　焦點只有一份，新的蓋掉舊的，沒有存起來的清單；上一步、下一步只放在畫面的記憶體裡，重新整理就沒了。之前的功能子圖帶每個節點離起點幾跳和入口到起點的最短路徑，現在不算了，畫面要標路徑得靠局部圖自己的追蹤。頁面在系統架構圖上不是一張卡，viewer 把頁面換成那個 route render 的元件；成員名稱跟系統地圖對不上的少數節點（例如建構子）在局部圖上沒有對應的列，只放卡。「往上走到入口就停」的規則有兩份，一份在 `trace`，一份在 `FeatureGraph::list_steps`，靠上面那支測試守著。每個起點各走一次，一張卡片當起點時會走好幾次。目標對不到時 `digua focus` 直接失敗，重新分析時卻不能失敗，所以同一種情況有兩種處理：指令列擋下來，重算時記進 `unresolved`。

**落點**　`crates/core/src/query/focus.rs` 的 `Focus`，`focus_builder.rs` 的 `build_focus`、`resolve_focus_target`；`crates/core/src/view/feature/subgraph_walk.rs` 的 `walk_feature_subgraph`、`FEATURE_NODE_LIMIT`，`feature_graph.rs` 的 `FeatureGraph::list_steps`，`seed_reach.rs` 的 `SeedReach::walk`，`walk_budget.rs` 的 `WalkBudget`；`crates/core/src/trace.rs` 的 `collect_unvisited_callers`；`crates/cli/src/focus_command.rs`，`report.rs` 的 `refresh_focus`，`report_folder.rs` 的 `save_focus`、`remove_focus`，`http_exchange.rs` 的 `route_request`；`schemas/focus.schema.json`；`viewer/src/view-data/agent-focus.ts`，`viewer/src/filter/agent-focus-plan.ts` 的 `buildAgentFocusPlan`，`viewer/src/layout/focus-canvas.ts` 的 `buildFocusStructure`，`viewer/src/composables/useAgentFocus.ts`；`crates/core/tests/focus.rs`

## 9.80 終端機面板跑使用者自己的 `claude`，`digua serve` 開一個 PTY 工作階段，重新整理接得回去

**決定**　`digua serve` 管一個終端機工作階段（`TerminalSession`），畫面用 `GET /api/terminal` 升級成 WebSocket 接上（9.55）。

- **跑什麼**：`--terminal-command`（或環境變數 `DIGUA_TERMINAL_COMMAND`）用空白切成程式和參數，不支援引號；沒給就找 `PATH` 上能執行的 `claude`，再來是 `$SHELL`，都沒有就 `/bin/sh`（Windows 是 `%COMSPEC%` 和 `cmd.exe`，見 9.98）。環境變數沿用 `digua serve` 自己的，另外設 `TERM=xterm-256color`，以及 9.86 的 `DIGUA_SERVE_STATE` 和 `PATH`。
- **在哪裡跑**：起始頁模式下已經開了報告，就在那份報告分析的 repo（`OpenedReport::repository`）；其他情況（還沒開報告、`--report` 模式）用 `digua serve` 啟動時的目錄，讀不到才用家目錄。
- **什麼時候啟動**：第一個畫面接上時才啟動，不是 `digua serve` 一開就跑。目錄在啟動和重新啟動的那一刻才決定。
- **重新整理**：一個 serve 只有一個工作階段，所有分頁共用。WebSocket 斷掉不會停掉程式；重新接上時先收到 `attached`，接著是最近 256 KiB 輸出的重播，之後才是新的輸出。
- **結束與重新啟動**：程式結束時送 `exited`（結束碼、訊號，或啟動失敗的原因），工作階段停在結束狀態，畫面送 `restart` 才重新啟動，重播跟著清空。還在跑的程式也可以 `restart`：先對整個 process group 送 SIGHUP，再對程式本身送 SIGKILL（Windows 改用 `TerminateProcess`，見 9.98）。`digua serve` 結束時 PTY 關掉，裡面的程式收到 SIGHUP。

WebSocket 上的訊息：

| 方向 | frame | 內容 |
|---|---|---|
| 畫面 → 伺服器 | 文字 | `{"type":"input","data":"…"}` 鍵盤輸入；`{"type":"resize","cols":N,"rows":N}` 視窗大小（都要至少 1）；`{"type":"restart"}` 重新啟動 |
| 畫面 → 伺服器 | 二進位 | 原樣寫進 PTY，跟 `input` 一樣 |
| 伺服器 → 畫面 | 文字 | `attached`（`command`、`directory`、`exit`：還在跑時是 `null`）；`started`（`command`、`directory`，畫面要清掉舊內容）；`exited`（`code`、`signal`、`failure`）；`error`（`message`，畫面送來的訊息讀不懂或寫不進去） |
| 伺服器 → 畫面 | 二進位 | 程式的輸出，原樣的位元組；重播也是一則二進位訊息 |

畫面這一側的連線在這裡說，面板本身（xterm、停靠、收合）見 9.83。`useTerminalSession` 從頁面讀 token，沒有 token（直接打開 `report.html`、`vite` 開發模式）就是 `unavailable`，不會去連。它不會自己連線，元件呼叫 `open()` 才連，避免沒打開面板就啟動 `claude`。斷線照 0.5、1、2、4、8 秒退避重連，最多等 10 秒，一直重試；收到 `attached` 時把最後一次 `resize` 的大小補送一次，因為伺服器那邊可能是新開的程式。`attached` 和 `started` 之前會先通知元件清畫面，接著的二進位訊息就是重播或新程式的輸出。

**為什麼**　面板裡要是使用者自己的 `claude`，他的 skill、CLAUDE.md、plugin、設定才會照常生效；自己刻聊天介面做不到（DESIGN.md「終端機面板」）。等畫面接上才啟動，沒打開面板就不會白跑一個 `claude`。目錄選分析的 repo，`claude` 讀到的才是那個 repo 的 CLAUDE.md；退回 `digua serve` 啟動的目錄，是因為大家通常就在 repo 裡下指令，而且 `--report` 的報告資料夾沒記 repo 在哪裡。重播存的是位元組，不是畫面：伺服器不用解析 ANSI，`claude` 這類全螢幕程式重畫時會送出整個畫面，重播最後一段就畫得回來。輸出走二進位 frame，切在半個 UTF-8 字元的地方由 xterm 自己接起來，伺服器不用管。

**代價**　重播是從 256 KiB 的位置硬切，開頭可能是半個跳脫序列，最上面會有幾個亂碼。好幾個分頁同時開著時共用同一個大小，後送 `resize` 的贏。程式把 PTY 交給背景程式之後自己結束，要等背景程式也放掉 PTY 才收得到 `exited`。只有一個工作階段：要多個的話，`/api/terminal` 要帶 id，`TerminalEndpoint` 改放一張表。`--terminal-command` 不支援引號，參數裡有空白就要包一支 script。`digua serve` 重開之後 token 換了，舊的頁面會一直停在 `reconnecting`，要重新載入頁面才拿得到新的 token；瀏覽器不讓頁面看到 WebSocket 被拒絕的狀態碼，畫面分不出「伺服器還沒起來」和「token 不對」。

**落點**　`crates/cli/src/terminal_session.rs` 的 `TerminalSession`（`attach`、`write_input`、`resize`、`restart`），`terminal_process.rs` 的 `TerminalProcess`（`spawn`、`stop`），`terminal_command.rs` 的 `TerminalCommand::resolve`，`scrollback.rs` 的 `Scrollback`，`terminal_input.rs` 的 `TerminalInput`，`terminal_event.rs` 的 `TerminalEvent`，`terminal_attachment.rs`，`terminal_exit.rs`，`terminal_connection.rs` 的 `serve_terminal_connection`，`serve_command.rs` 的 `create_directory_locator`、`resolve_terminal_command`，`opened_report.rs` 的 `OpenedReport::repository`；`crates/cli/tests/specs/terminal/terminal_session.rs`、`crates/cli/tests/specs/terminal/terminal_choices.rs`、`crates/cli/tests/specs/terminal/exit_codes.rs`；`viewer/src/terminal/terminal-protocol.ts`（`parseServerControl`、`readTerminalToken`、`buildTerminalUrl`）、`terminal-state.ts`（`advanceTerminalState`、`computeRetryDelay`）、`terminal-connection.ts` 的 `TerminalConnection`（`sendBytes` 送 xterm 的二進位輸入），`viewer/src/composables/useTerminalSession.ts`

## 9.81 相依地圖以專案和第一層資料夾為單元，線上的數字是 ViewData 邊的條數

> `.digua/architecture.yml` 宣告的分層已經拿掉，違反與否改看專案自己的 dependency-cruiser 規則，見 9.127。

> 「單元分三層」後來改成照真的資料夾一路往下分，見 9.105；最上層照舊。

**決定**　系統架構的第一層改成分層的相依地圖（`architecture.dependencies`），全部在 core 算好：

- 單元分三層。後端：C# 專案（assembly 名稱）→ 專案名稱後面的第一段 namespace（`Ims.Service.Orders.Queries` 歸 `Orders`，直接在 `Ims.Service` 底下的類別不分組）→ 類別。前端只有一個專案時：`src` 底下第一層資料夾 → 第二層資料夾 → 檔案；`src` 根目錄的檔案歸在 `src`，專案根目錄的檔案歸在專案名稱。前端有好幾個專案時：套件（專案資料夾名稱）→ `src` 底下第一層資料夾 → 檔案。類別沒有下一層，點下去是原本的局部圖。
- 一筆引用是 `ViewData.edges` 裡 head 的一條邊，兩端放到卡片上；同一張卡裡的邊不算。實作和覆寫反過來，由實作的一方指向介面或父類別（第 8 章）。`kinds` 照 `SystemUseKind` 分開數。
- 最上層和每個非類別的單元各有一層：`units` 是它底下的單元，`edges` 是至少一端在它裡面的線，另一端換成跟它分岔的那一層祖先（例如展開 `Ims.Service` 時，`Ims.Api` 裡的類別換成 `Ims.Api`），或外部群組。
- 每一層用 `petgraph` 的 `tarjan_scc` 找強連通元件：兩個以上單元的元件就是一個循環，兩端在同一個循環裡的線標 `in_cycle`。把循環收成一點之後，照最長路徑排列：被用到的排在用它的下面，沒有線的在第 0 列。外部群組不排列，畫面一律放最下面。
- 宣告的分層：單元的層取它自己或祖先裡最上面那個名字對得到的，類別只繼承、不比名字；同一區（前端或後端）兩端都有層、而且起點的層在終點下面，這條線標 `violation`。沒列到的單元不受限制，前端和後端不互相比。
- 外部群組：所有資料表一組（`database`），種類是 `http` 的外部服務一組（`http`），其他外部服務照服務名稱的第一個字分組（`service:Elasticsearch` 收 `Elasticsearch shop-orders`、`Elasticsearch legacy-orders`）。依引用數排，超過 6 組時第 7 組以後併成 `other`，`members` 列出併進去的群組；只多出 1 組時不併。資料庫永遠自己一組：引用數排不進前 6 名時，佔掉第 6 個位置。
- `.digua/architecture.yml` 讀 head 那一版。

**為什麼**　使用者看系統架構時，第一眼要看出相依方向（`Api → Service → Infrastructure → Core`），方向錯了要在第一層就看得到；原本的系統地圖是類別和資料夾塞滿的矩形，看不出誰在誰上面。專案和第一層資料夾是寫分層規則時用的單位。引用數直接是邊的條數，agent 拿 `ViewData.edges` 數得出一樣的數字，不用另外解釋「一次引用」是什麼。外部服務原本一個服務名一張卡，Elasticsearch 每個索引各有一個服務名，C# fixture 的前六名幾乎全被 Elasticsearch 的索引佔走；extractor 給的服務名是「產品名」或「產品名 加上索引、bucket、topic」，取第一個字就能收回同一家。設定檔跟程式碼讀同一版，MR 同時改了分層和設定時，比的是同一件事。

**代價**

- 畫不出 NuGet 套件這一種外部群組（`MySqlConnector`、`HotChocolate.Types` 這種）：C# extractor 的 `SnapshotBuilder.ListAnalyzedEdges` 只留打到被分析專案的邊，呼叫套件的邊不進快照，只有 9.36、9.37 表上認得的 SDK 會變成外部服務。要畫，得先讓 extractor 留下這些邊，快照會大很多。
- 第一個字當產品名：服務名本身有空格的（`Azure Blob`）群組名稱是 `Azure`；gRPC 的服務名是 client 型別名，每個 client 一組。
- 沒有 DI 這一種關係：快照沒有 DI 註冊的邊，透過介面注入的依賴是「呼叫介面方法」加上「實作」兩條線。
- 單元固定三層，namespace 很深的專案，第二層底下的類別會很多。
- 設定檔沒 commit 的修改不會生效；起始頁看兩個 commit 決定要不要重新分析，只改了工作目錄裡的設定檔，會直接開舊的報告。
- fixture 裡 EF Core、Dapper 的空殼型別寫在專案裡，會變成專案底下的 namespace。

**落點**　`crates/core/src/view/architecture/dependency_map_builder.rs` 的 `build_dependency_map`、`list_unmatched_layers`、`is_violation`；`unit_tree.rs` 的 `UnitTree`、`list_folder_steps`；`class_reference.rs` 的 `ClassReference::list`；`scoped_edges.rs` 的 `ScopedEdges`、`locate_chain_end`；`level_ranks.rs` 的 `LevelRanks`；`external_group_index.rs` 的 `ExternalGroupIndex`、`MAX_NAMED_GROUPS`、`ensure_database_kept`、`create_service_group`；`architecture_config.rs`、`declared_layers.rs`；`crates/core/src/view/view_builder.rs` 的 `describe_architecture_config`；`crates/cli/src/architecture_config.rs` 的 `load_architecture_config`；`crates/core/src/query/dependency_lookup.rs` 的 `find_dependency_level`；`schemas/architecture-config.schema.json`；`viewer/src/filter/dependency-level.ts` 的 `selectDependencyLevel`；`crates/core/tests/specs/dependency_map/`、`dependency_demo.rs`

## 9.82 畫面收到 agent 的聚焦就直接切到局部圖

> 原本的「上一步、下一步只在記憶體」被 9.92 取代：聚焦列上的上一步、下一步拿掉，改用瀏覽器的上一頁、下一頁。

**決定**　`digua serve` 開的畫面讀到新的 `focus.json`，就切到系統架構、打開局部圖，不問使用者：

- 起點換成 `buildAgentFocusPlan` 算出的起點（agent 沒選任何東西時，用第一張卡）。
- 局部圖只放焦點列出的卡和列，線只畫它們之間的 `uses`，其他卡不畫。只列卡、沒列成員的類別整張展開。
- 聚焦時的展開另外記一份（`AgentRestriction.expanded`），收合、展開不動系統地圖上的展開。
- 局部圖標題列下面多一條聚焦列：「agent 聚焦：名稱」、對不到的目標數、走不到入口的起點數、有沒有被截斷，加上「顯示全部」。
- 顯示全部只拿掉限制，起點留著，局部圖回到平常的「起點加上直接相連的類別」。關掉局部圖（Esc 或關閉鈕）也一起離開聚焦。
- 收到聚焦、按顯示全部、使用者改起點，都是瀏覽器歷史的一步（9.92）。網址記著聚焦的 `created_at`，畫面記著最近 20 個收過的聚焦，退回去時把當時的限制套回來；更早的聚焦退回去只剩起點，不再限制。
- 只有畫面打開之後才寫進來的聚焦會切過去。畫面打開（包括重新整理、開新分頁）時 `focus.json` 裡已經有的那份，`useAgentFocus` 拿第一次讀到的全文比對認出來，只收下來、不切過去，狀態列給「回到 agent 聚焦」；網址本來就停在那個聚焦時，照網址套回限制。
- agent 用 `digua focus --clear` 清掉焦點時，畫面如果正在聚焦，就關掉局部圖回到完整的地圖。
- `focus.json` 讀不懂、或一張卡都對不到時，畫面不動，只在狀態列標出來。使用者離開聚焦之後，狀態列留一個「回到 agent 聚焦」的按鈕。
- 畫面寫回 `context.json` 時多帶 `focus`：正在顯示的聚焦名稱；沒在聚焦時不寫這個欄位。

**為什麼**　使用者要的是 agent 幫忙操作那張圖，agent 寫完焦點就該看到結果；多一個「要不要套用」的確認，等於又要使用者自己點。焦點本來就只有一份（9.79），畫面只留最近收過的幾個，夠瀏覽器歷史退回去用。聚焦的展開跟系統地圖分開，不然 agent 一聚焦就把使用者在地圖上攤開的卡全部收掉。`context.json` 帶上聚焦名稱，agent 才知道使用者還在看它畫的圖，還是已經按了顯示全部。打開前就在的聚焦不切過去，是因為 `focus.json` 會一直留在報告資料夾裡，重新分析時還會照原本的目標重算：原本每次開新分頁都被拉進同一個舊聚焦（使用者每次打開 IMS 的報告，都停在「生產紀錄單報表－稼動率路徑」），按「顯示全部」也只改當下的畫面。重新整理時網址已經記著使用者停在哪裡，再切過去等於把人拉走。比對全文而不是 `created_at`，是因為 `created_at` 只到秒，同一秒寫的兩份會被當成同一份。

**代價**　agent 寫焦點時，使用者正在看的局部圖會被換掉，只能按上一頁回去。退到 20 個以前的聚焦，或在新分頁貼上有 `agent=` 的網址、而那個聚焦已經不是 `focus.json` 裡的那一份，只看得到起點，限制回不來。聚焦時使用者另外點的卡只會加上起點的樣式，不會帶出它的上下游，要按顯示全部才看得到。`context.json` 舊檔沒有 `focus`，讀的時候當成沒在聚焦。agent 在畫面還沒打開時寫的聚焦，使用者打開後要自己按「回到 agent 聚焦」才看得到。

**落點**　`viewer/src/composables/useAgentRestriction.ts` 的 `useAgentRestriction`、`receiveAgentFocus`、`applyAgentFocus`、`removeAgentFocus`，`useServeBridge.ts` 的 `subscribeAgentFocus`、`receiveFocus`、`readAgentView`，`useAgentFocus.ts` 的 `isOpeningFocus`；`viewer/e2e/agent.e2e.ts`；`viewer/src/filter/agent-focus-plan.ts` 的 `buildAgentFocusPlan`、`AgentRestriction`；`viewer/src/components/AgentFocusBar.vue`、`FocusPane.vue`、`StatusBar.vue`；`crates/core/src/query/view_context.rs` 的 `ViewContext`；`schemas/context.schema.json`

## 9.83 終端機面板用打包進去的 xterm.js，停靠位置由使用者選，預設展開、靠右

**決定**　`digua serve` 打開的主視窗有一塊終端機面板，裡面是 xterm.js（`@xterm/xterm`、`@xterm/addon-fit`），跟 viewer 一起打包進單一 HTML，不從 CDN 載入。

- **什麼時候出現**：只有 `served`、主視窗（不是彈出的補充視窗），而且頁面裡有 token（`useTerminalSession` 不是 `unavailable`）才顯示。直接打開的 `report.html` 沒有面板，圖示列上也沒有它的按鈕。
- **停靠**：使用者用標題列的兩個按鈕選右邊或下面，預設展開、靠右。靠右時面板在畫布和補充抽屜之間，靠下時只佔畫布那一欄的寬度。寬度和高度用 `SplitDivider` 拖（靠下時是橫的分隔線），位置、寬高、收合都存在 `useLayoutPrefs`（localStorage 的 `digua.layout.v3`）。
- **收合**：標題列的收起按鈕、圖示列最下面的終端機按鈕、`` Ctrl+` `` 都能切換。收起來時面板 `display: none`，畫布回到全幅（DESIGN.md 的 Canvas-Is-Largest）；xterm 和連線都留著，程式照跑，再打開時畫面還在。面板第一次變成看得到的那一刻才 `open()`，上次收起來的話，要等使用者打開才啟動 `claude`。
- **標題列**：標題、指令（等寬字，滑過顯示工作目錄）、連線狀態（綠點是執行中；橘色是連線中、斷線重連中；灰點是已結束，寫出結束碼或訊號）、程式結束時的重新啟動、停靠切換、收起。啟動失敗時標題列下面多一行原因和「再試一次」。
- **一直連不上**：同一輪重試到第三次（大約 3.5 秒）還沒接上，標題列下面提示 serve 重開過的話要重新載入頁面，附一顆重新載入的按鈕。這是 9.80 的代價：token 換了，畫面分不出是伺服器沒起來還是 token 不對。
- **配色和字**：xterm 的配色在建立時從 `:root` 的 CSS 變數讀（`--bg` 底、`--ink` 字、`--accent` 游標、選取用半透明的 `--accent`，ANSI 16 色對到畫面既有的顏色），字型是 `--font-code`，13px，不載入網路字型。
- **大小**：`ResizeObserver` 看面板的大小，變了就用 fit addon 重算行列，行列有變才送 `resize`。
- **鍵盤**：焦點在 xterm 裡時，頂列的 `/`、`F`、`Esc` 快捷鍵不作用（`TopBar` 跳過 textarea 和可編輯元素），`Esc` 要留給 `claude`。`` Ctrl+` `` 由 xterm 的 `attachCustomKeyEventHandler` 放掉，不送進程式，交給視窗切換面板。

**為什麼**　使用者要的是自己的 `claude` 跑在畫面旁邊（9.80），不是另一個聊天介面，所以畫面只放一個真的終端機模擬器；xterm.js 是瀏覽器裡最成熟的一套，fit addon 負責換算行列。打包進去是因為 viewer 要能離線當單一 HTML 打開（第 2 章、DESIGN.md 的 No-Network Font Rule）。停靠位置交給使用者，是因為螢幕寬窄差很多：寬螢幕靠右，畫布還夠寬；筆電靠下，畫布保住整個寬度。收起時不拆掉 xterm，是因為重建要等重播，畫面會閃，`claude` 的全螢幕畫面也要等它下次重畫才回得來。

**代價**　每份 `report.html` 都多了 xterm 的程式碼，報告範本從約 2.3 MB 變成約 2.7 MB，直接打開的報告用不到也一樣：vite-plugin-singlefile 會把動態 import 也內嵌進來，延後載入省不了大小。配色只在建立 xterm 時讀一次，之後改 CSS 變數不會跟著變。靠右時補充抽屜在面板右邊，打開抽屜會把面板往左推。`` Ctrl+` `` 在少數鍵盤配置上可能被輸入法或系統拿走，這時只能用按鈕。

**落點**　`viewer/src/components/TerminalDock.vue`、`TerminalPanel.vue`，`viewer/src/composables/useTerminalDock.ts`（`useTerminalDock`、`isTerminalShortcut`）、`useTerminalScreen.ts`、`useLayoutPrefs.ts` 的 `createTerminalPrefs`，`viewer/src/terminal/terminal-status.ts`（`describeTerminalStatus`、`needsReloadHint`）、`terminal-theme.ts` 的 `buildTerminalTheme`，`viewer/src/components/SplitDivider.vue` 的 `orientation`，`ActivityRail.vue`，`TopBar.vue` 的 `isTypingTarget`；`viewer/e2e/terminal.e2e.ts`

## 9.84 系統架構先開相依地圖，原本的系統地圖留著切換，點類別才進局部圖

> 系統地圖和「兩張地圖疊著」被 9.94 拿掉，定位改成跳到相依地圖上列著那張卡的那一層；排版、線的樣式、點卡片照舊。

**決定**　系統架構的畫布預設畫 `architecture.dependencies` 的最上層（`DependencyCanvas`），畫布標題列的「相依地圖／系統地圖」切回原本的分區地圖。

- **挑一層**：畫面只呼叫 `selectDependencyLevel`，拿到的卡、線、循環照用，不自己找鄰居。目前在哪一層（`dependencyScope`）和看哪張地圖（`architectureMap`）只放在記憶體，重新整理回到相依地圖的最上層。
- **排版**：不經過 ELK，`placeDependencyCanvas` 自己算座標（前後端分兩區、循環加框，改成 9.87 的樣子）。每張卡照 core 給的 rank 一列，同一列照分區（前端在左）、再照已經排好的鄰居平均位置、再照名字排，超過六張折行。展開某一層時，線另一端在外面的單元：用到這一層的排最上面，被用到的排在這一層下面；外部群組一律最下面。線怎麼走改成 9.88 的樣子。
- **線的樣式**：違反分層 > 循環 > 外部群組 > 一般，照這個順序取一種（`describeTone`）。違反和循環用新的 `--problem`（問題粉）。線中間原本寫 `count`，9.87 拿掉了，改成滑鼠停在線上看 `kinds` 分開的數和違反、循環的說明。
- **點卡片**：專案、套件、namespace、資料夾換到它那一層；類別（前端是檔案）跟系統地圖上點卡片一樣切換局部圖的起點（`class:<key>`），局部圖照舊在右邊。資料庫群組打開資料表結構，其他外部群組不能點。左上角的路徑一段一段按回上一層。
- **設定檔**：`coverage.architecture_config` 寫在路徑面板第二行：沒有設定檔、照哪個檔檢查、哪幾層對不到、讀不懂（問題粉）。
- **兩張地圖疊著**：兩個 Vue Flow 都留在畫面上，沒在看的那張設成透明、`inert`、`aria-hidden`。其他地方要在地圖上定位一張卡（`locateCanvasCard`：選取清單、狀態列、筆記、路線卡）時，先切到系統地圖。

**為什麼**　9.81 的資料就是為了讓第一眼看到相依方向；放在第二個分頁裡，使用者不會去點。系統地圖留著，是因為路線、筆記、選取清單的「定位」都靠它的卡片座標，相依地圖的卡是加總過的單元，對不上一張類別卡。兩張地圖都掛著，切換時系統地圖不用重排，定位的動畫也不會因為剛掛上去而被「整張放進畫面」蓋掉；用 `display: none` 藏起來的 Vue Flow 量不到大小，切回來時位置會錯。排版不用 ELK：rank 已經是 core 用最長路徑算好的層，ELK 的分層會自己重算一次，結果可能跟 `digua query deps` 講的不一樣（PRODUCT.md 原則 3）；單元又只有幾十張，一列一列擺就夠。顏色另外加一個問題粉，是因為既有的語意色都有固定意思（DESIGN.md 的 Meaning-Only Color Rule），橘是改動、珊瑚紅是寫入，循環和違反分層拿它們來用，會讓人以為跟這次 MR 有關。

**代價**　系統架構一打開就排兩張圖，系統地圖的 ELK 排版照樣在背景跑。同一列卡太多時折行，折出來的那幾行之間沒有線，看起來像不同層，要看 rank 相同才知道是同一層。定位卡片會把使用者從相依地圖切走，要自己按「相依地圖」切回來。

**落點**　`viewer/src/layout/dependency-canvas.ts` 的 `placeDependencyNodes`，`dependency-edges.ts` 的 `placeDependencyCanvas`、`describeTone`，`edge-style.ts` 的 `describeDependencyEdgeVisual`、`findLegendLine`、`findTraceColor`；`viewer/src/composables/useDependencyMap.ts` 的 `useDependencyMap`、`openDependencyScope`；`viewer/src/components/DependencyCanvas.vue`、`DependencyUnitNode.vue`、`DependencyExternalNode.vue`、`DependencyEdge.vue`、`CanvasZoom.vue`，`MainCanvas.vue` 的 `showDependencies` 和 `cardFocus` 的 watch，`CanvasHeader.vue` 的 `MAP_OPTIONS`；`viewer/src/filter/legend-entries.ts` 的 `listLegendGroups`；`viewer/src/styles/theme.css` 的 `--problem`、`@keyframes edge-flow`、`.edge-flow`；`viewer/e2e/architecture.e2e.ts`

## 9.85 viewer 的 template 只放名字，DESIGN.md 擋得住的規則交給測試，警告一律算失敗

**決定**　9.33 的 lint 再加三組，原則是「擋得住的規則就交給機器」：

- **template 只放名字**（ESLint）：
  - 事件處理不在 template 裡賦值或遞增（`vue/no-restricted-syntax`：`VOnExpression AssignmentExpression, VOnExpression UpdateExpression`），一律綁一個有名字的函式。
  - `vue/v-on-handler-style: ['error', ['method', 'inline']]`：沒有參數寫 `@click="toggleLegend"`；要帶 `v-for` 的變數才寫 `@click="selectHit(index)"`；不寫行內箭頭函式。
  - template 裡不寫三元運算子（`VExpressionContainer ConditionalExpression`，屬性和 `{{ }}` 都算），改成 script 裡的 computed 或具名 helper（`foldIcon`、`describeGroupLock(group)`）。
  - class 只用物件寫法：不寫 `[cond && 'name']`（script 的 `no-restricted-syntax` 和 template 的 `vue/no-restricted-syntax` 都擋 `ArrayExpression > LogicalExpression[operator='&&'][right.type='Literal']`）；`:class` 裡也不寫 `&&`、`||`、`??`，條件先在 script 取好名字（`isCodeLabel`、`cardClasses`、`describeRowClasses(row)`）。
  - `v-if` 裡的 `&&`、`||` 不擋，擋了只會多出一堆沒意義的 computed。
- **DESIGN.md 的規則寫成測試**（`viewer/src/test/designRules.test.ts`）：
  - 顏色只寫在 `theme.css` 和 `theme-tokens.ts`，其他地方用 `var(--token)`。
  - `font-family` 只能用 `--font-ui`、`--font-code`，等寬字只走 `--font-code`。
  - 樣式、template、`index.html` 不從網路載入字型、樣式、腳本或圖示。
  - 畫面文字、CSS `content`、翻譯字串不拿箭頭、符號或 emoji 當圖示。符號貼著標籤或字串邊界才算；`base → head` 這種前後有空格、夾在兩段字中間的連接詞不算。
  - 按鈕裡的 SVG 用 16 單位 viewBox。
  - 有模糊的陰影只能用 `--shadow`，彩色只能是沒有模糊的外環。
  - 亮藍不畫單邊色條（選取、目前位置都用完整外框）。
  - 分區底色不超過 4%。
  - `prefers-reduced-motion` 的全域歸零還在。
  - 文字不截斷（9.107）：樣式裡沒有 `text-overflow: ellipsis`、`line-clamp`，同一條規則不同時寫 `overflow: hidden`（或 `clip`）和 `white-space: nowrap`；帶 `clip` 的螢幕閱讀器隱藏字不算。程式和 template 的字串不出現「…」或「...」（展開運算子不算）；翻譯字串的「…」只能直接接在字後面，接在逗號、頓號或空白後面就是在說「還有沒列出的」。
  - 不只靠滑鼠停（9.107）：template 裡有 `@mouseenter`、`@mouseover`、`@mousemove`、`@pointerenter`、`@pointerover`、`@pointermove`、`@node-mouse-enter` 的元素，同一個元素也要有 `@click`、`@node-click`、`@focus` 或 `@focusin`。樣式裡 `:hover` 才改 `opacity`、`visibility`、`display` 的規則，選擇器清單裡至少要有一個不帶 `:hover` 的（選取、focus）。
- **沒用到的程式算失敗**：`npm run lint` 在 ESLint 之後跑 knip（`viewer/knip.json`），沒人 import 的檔案、沒人用的 export 和型別、`package.json` 裡沒用到的套件都會紅。測試算用到；`src/test/sourceFiles.ts` 用 `import.meta.glob` 把所有原始碼讀成文字給規則測試掃，不算用到，所以排除在 knip 的 `project` 外，不然每個檔案都會被當成有人用。只在同一個檔案裡用的東西不寫 `export`。語系檔另由 `messages.test.ts` 檢查：英文語系的每個 key 都要在 `src/i18n/` 以外的原始碼裡用引號包著出現，或落在 `` `canvas.dependency.kind.${kind}` `` 這種組字的前綴底下；畫面拿掉了，字串就要一起刪。
- **警告算失敗**：`npm run lint` 帶 `--max-warnings 0`；vitest 的 `fail-on-warning.ts` 讓印出 `console.warn`、`console.error`（包含 Vue warn）的測試失敗；`vite build` 記到警告就讓結束碼變 1，只關掉 rolldown 的 `checks.bundlerTimings`：它在 plugin 花的時間占 build 比例偏高時印 `[PLUGIN_TIMINGS]`，看的是機器忙不忙，跟頁面內容無關，留著會讓 build 時好時壞。CI 跑的就是這幾個 npm script。Rust 原本就是 `clippy --all-targets -D warnings`，C# extractor 原本就開 `TreatWarningsAsErrors`，`cargo xtask lint` 和 dependency-cruiser 的規則都只有 error 一級，這次沒動。

**為什麼**　template 裡塞賦值、三元和一長串條件，讀畫面的人得在 HTML 裡解程式，那段邏輯也沒有名字。搬到 script 之後，條件有名字（`isStructureOpen`），處理函式照前後端共用的動詞規則取名（`showAllCards`、`toggleLegend`）。DESIGN.md 的規則原本只靠 review，掃得到的就寫成測試，改畫面時不用再記一份清單。警告不擋就會一直累積，最後沒人看。

**代價**　每個按鈕多一個小函式，script 變長，`vue/max-lines-per-block` 的 250 行比較快碰到。`xtask/src/verbs.rs` 多了 `show`、`hide` 兩個動詞。呼叫目標有選填參數時（`openSchema(table?)`），不能直接綁成 `@click="state.openSchema"`，不然 click 事件會被當成參數傳進去，所以要另外包一層（`openAllTables`）。`designRules.test.ts` 用正規表示式掃原始碼，沒有真的解析 CSS 和 HTML，寫法太特別時可能漏掉。

DESIGN.md 裡沒寫成測試的規則：語意色只表示一件事、不拿語意色鋪大面積、畫布兩側不加常駐面板、不自己刻聊天介面、種類字寫 11px 等寬小寫英文、程式碼名稱字重 400、圖示線寬 1.3–1.5、狀態列只講事實。這幾條要看用途或畫出來的樣子才判斷得了，正規表示式分不出「這個橘色是改動還是裝飾」。`cargo doc` 沒放進 CI：文件沒有對外發布，而且 `focus_command.rs` 的 clap 說明裡有 `table:<name>`，rustdoc 會當成沒關的 HTML 標籤；改成反引號，反引號又會跑進 `--help`。

**落點**　`viewer/eslint.config.js` 的 `templateSyntax`、`conditionalClassItem`；`viewer/src/test/designRules.test.ts`、`viewer/src/test/fail-on-warning.ts`；`viewer/knip.json`，`viewer/src/i18n/messages.test.ts` 的 `isUsed`；`viewer/vite.config.ts` 的 `createStrictLogger`；`viewer/package.json` 的 `lint`；`xtask/src/verbs.rs`；`viewer/src/components/UiIcon.vue` 的 `external`、`arrow-left`

## 9.86 沒給 `--report` 時讀 `digua serve` 開著的報告，面板裡的 `claude` 用 `--plugin-dir` 載入 digua skill

**決定**　兩件事，都為了讓終端機面板裡的 `claude` 不用人教就會用 digua。

- **serve 登記在使用者快取**：`digua serve` 啟動時在 `~/.cache/digua/serve/`（照 `XDG_CACHE_HOME`，Windows 是 `%LOCALAPPDATA%\digua\serve\`）先建 `<pid>.lock`，serve 活著的期間一直持有它的獨佔鎖；鎖住之後才建 `<pid>/` 資料夾，裡面放 `state.json`（`pid`、`port`、`report`）和 `bin/digua`（指向這支執行檔的 symlink；Windows 是 `bin\digua.exe`，見 9.98）。`--report` 模式一開始就寫報告資料夾（轉成絕對路徑）；起始頁模式在 `StartState::open_report` 換報告時重寫 `state.json`，打開舊報告和分析完成都走這一支。啟動時順便刪掉鎖已經沒人持有的資料夾。
- **面板拿到的環境**：PTY 裡的程式多兩個環境變數：`DIGUA_SERVE_STATE` 指向自己這個 serve 的 `state.json`；`PATH` 最前面加上 `<pid>/bin`。
- **找報告的順序**：`digua query`、`context`、`note`、`focus` 的 `--report` 改成選填。有給就用。沒給時，`DIGUA_SERVE_STATE` 指到的 serve 還活著，就用它開著的報告；它還沒開報告，或報告資料夾不見了，就失敗，訊息寫那個 serve 的網址和該怎麼做。沒有這個變數，或它指到的 serve 已經結束，就看快取裡所有還活著的 serve：開著的報告（資料夾還在）只有一份就用它，好幾個 serve 開著同一份也算一份；不同的就失敗，列出每個 serve 的網址和資料夾；一份都沒有也失敗。兩種失敗都叫人加 `--report`。「活著」的判斷是對 `<pid>.lock` 拿共用鎖，拿得到就代表 serve 已經結束。`digua context` 的輸出多一個 `report` 欄位，寫這次讀的資料夾。
- **skill**：原始檔是 `skills/digua/SKILL.md`，只寫什麼時候用、先跑 `digua guide` 和 `digua context`、`--report` 怎麼省、常見問題對哪個指令；細節一律在 `docs/agent-guide.md`。兩份檔案都用 `include_str!` 編進執行檔：`digua guide` 印說明，`digua skill show` 印 skill，`digua skill install [--dir <skills 資料夾>]` 寫成 `<資料夾>/digua/SKILL.md`，預設是 `CLAUDE_CONFIG_DIR` 或 `~/.claude` 底下的 `skills`。serve 啟動時把 skill 包成只有一個 skill 的 plugin（`.claude-plugin/plugin.json` 加 `skills/digua/SKILL.md`），寫在 `<pid>/claude-plugin/`；面板要跑的程式檔名是 `claude` 時（預設找到的，或 `--terminal-command` 給的都算），參數後面加 `--plugin-dir <那個資料夾>`，skill 在 `claude` 裡叫 `digua:digua`。

**為什麼**　使用者在面板裡問「我想看報表相關的架構」時，`claude` 常常開在別的專案目錄，不知道有 digua；就算知道，也得自己翻 `~/.cache/digua/reports/<repo>/<ref>/` 找報告資料夾。畫面開著哪份報告只有 serve 知道。走 HTTP 問 serve，要多一支不帶 token 的 API（token 只在頁面 HTML 裡，第 8 章），等於把報告路徑交給任何打得到 `127.0.0.1` 的人；寫在使用者自己的快取裡，看得到的人本來就看得到報告。用檔案鎖判斷活著（標準庫的 `File::lock`，Unix 是 `flock`，Windows 是 `LockFileEx`），不看 pid 存不存在：pid 會被重用，鎖則在 process 結束時由 kernel 放掉，`kill -9` 也一樣。Rust 開檔預設不讓子程式繼承（Unix 的 `O_CLOEXEC`），PTY 裡的程式不會繼承這把鎖，serve 死了不會被 `claude` 撐著。鎖檔先建好、鎖住才建資料夾，別的 serve 清理時看到資料夾，鎖一定已經有人拿著，不會把建到一半的資料夾當成死的刪掉。`bin/digua` 放在 `PATH` 最前面，是因為 serve 常用絕對路徑或 `./target/debug/digua` 啟動，`PATH` 上不一定有 `digua`，有的話也可能是另一個版本、讀不懂這份報告；資料夾裡只有 `digua`，蓋不到使用者其他的程式。

skill 只指路、細節交給 `digua guide`：兩份寫同樣的東西一定會漂移，從說明產生 skill 又要多一個產生步驟和一份檢查。`digua guide` 印的是跟這支執行檔同一版的說明，`claude` 在別的專案目錄也讀得到。載入方式選 `--plugin-dir`，因為它只對這次工作階段有效，不寫進使用者的 `~/.claude` 或專案的 `.claude/`。`--append-system-prompt` 會把說明塞進每一輪的 system prompt，跟架構無關的對話也要付這個代價，skill 則是描述對上了才讀；`--add-dir` 和 `--settings` 動到的權限和設定比需要的多。想在自己終端機的 `claude` 也有這份 skill 的人，自己跑 `digua skill install`，寫進設定是他明確要的。

**代價**　serve 被 `kill -9` 或當掉時，`<pid>/` 資料夾留在快取裡，要等下一個 serve 啟動才清；在那之前指令把它當成死的，不會誤用。不在面板裡、又開著兩個不同報告的 serve，一定要給 `--report`。要不要加 `--plugin-dir` 只看檔名是不是 `claude`：用 script 包起來的 `claude` 拿不到 skill，`--terminal-command` 的參數裡已經有別的 `--plugin-dir` 也照樣再加一個。面板標題列顯示的指令因此多一段 `--plugin-dir <路徑>`。使用者自己也用 `digua skill install` 裝過時，面板裡的 `claude` 會同時有 `digua` 和 `digua:digua` 兩份。`digua guide` 印的說明是中文，跟 agent 說明本身一樣。Windows 上做不到硬連結時，`bin\digua.exe` 是複製的一份（9.98）。

**落點**　`crates/cli/src/serve_registration.rs` 的 `ServeRegistration`（`create`、`publish`、`list_terminal_variables`）、`remove_dead_instances`，`serve_record.rs` 的 `ServeRecord`（`is_alive`、`find_live`、`lock_path`）、`SERVE_STATE_VARIABLE`，`report_locator.rs` 的 `resolve_report_folder`、`select_report_folder`，`start_state.rs` 的 `StartState::open_report`，`serve_command.rs` 的 `create_registration`、`resolve_terminal_command`，`terminal_command.rs` 的 `TerminalCommand::add_claude_plugin`、`environment`，`user_dirs.rs` 的 `serve_folder`，`agent_docs.rs` 的 `AGENT_GUIDE`、`SKILL_TEXT`、`write_claude_plugin`，`skill_command.rs` 的 `SkillCommand`，`context_command.rs`；`skills/digua/SKILL.md`；`crates/cli/tests/specs/queries/open_report_default.rs` 的 `digua_in_the_terminal_reads_the_served_report_without_report`，`crates/cli/tests/specs/queries/closed_server.rs` 的 `without_report_commands_read_the_report_open_in_the_running_serve_until_it_stops`，`crates/cli/tests/specs/queries/open_report_default.rs` 的 `commands_without_report_follow_the_report_the_start_page_opens`

## 9.87 相依地圖收起間接的線、前後端分兩區、測試不當單元，線上不寫數字

**決定**　使用者在真的專案（20 個單元、65 條線）上看最上層，反應線太多、太亂，線上的數字沒用。改成下面這樣，規則都在 core 算好，畫面只照著畫：

- **間接的線**：原本 core 把「經過別的單元也走得到」的線標 `implied`，畫面平常不畫、停在卡上才畫。使用者不接受線被收起來，9.89 把 `implied` 整個拿掉，每條線都畫。
- **前後端各排各的**：算 rank 和找循環時，不看前端和後端之間的線，兩區都從第 0 列排起。畫面把兩區放成左右兩個分區框（前端在左），框的底色和框線跟系統地圖的分區一樣；跨區的線直接在兩框之間連。外面的單元照舊排在最上面或最下面，外部群組排在兩框下面。
- **不算單元的東西**：測試類別（`is_test_location` 認得的資料夾和檔名，多認一個 `e2e`；以及最後一段是 `test`、`tests`、`spec`、`specs`、`e2e`，或結尾是 `Tests`、`Test` 的 C# 專案）不進單元樹，連到它們的引用也不算，只在 `skipped_test_classes` 記數量。只有一個前端專案時，專案根目錄和 `src` 根目錄的檔案（`vite.config.ts`、`main.tsx`、`router.tsx`）也不進來，記在 `skipped_root_files`。有好幾個前端專案時，根目錄的檔案照舊歸在套件底下。
- **沒有線的單元**：一層裡沒有任何線碰到的單元標 `isolated`，畫面排在自己那一區最下面，卡片退成 `surface` 底、名字用 `muted`。不刪掉，因為它真的在 codebase 裡（例如 `Ims.Analyzers`、只有一支檔案的 `styles`）。`isolated` 後來改成「沒有線連到同一層的其他單元」，畫面改收在分區旁邊的一格，見 9.104。
- **循環**：同一個循環的卡排在一起，外面一個問題粉虛線框，框上寫「循環 N：幾個單元互相用到」，停在框名上看成員。卡片不再各自標「循環 N」，也不再用問題粉外框。循環裡的線怎麼畫，改成 9.90 的相依矩陣。
- **線上不寫數字**：`count` 留在 ViewData 和 `digua query deps`，畫面不畫。滑鼠停在線上（線兩側各 7px 的透明區）看引用數、`kinds` 分開的數，以及違反分層、循環的說明。

**為什麼**　真實專案最上層的 65 條線裡，15 條來自測試和入口檔案（光 `test` 一個資料夾就連到其他九個），12 條是「`Api → Core`」這種已經有 `Api → Service → Core` 的線，20 條是同一個循環裡六個資料夾互相用到；方向本來就看得出來，多畫只是讓人找不到主幹。間接的線放在 core 算，是因為畫面不准自己走圖（`graphRules.test.ts`），agent 也要拿到同一份答案。不把循環裡的線收起來，是因為循環本身就是要修的問題；但六個單元互相用到有二十條線，全畫成粗粉線就看不到別的，所以改成一個框加淡線。前後端之間的線不當路徑：前端各資料夾打 API 的線，會被「前端某資料夾 → `lib` → `Ims.Api`」這種只有一筆引用的路徑蓋掉，留下來的反而是最不重要的那條。前後端分開排，是因為原本後端被前端的 rank 推到第 5 列以下，畫面一半是空的；兩區本來就分別寫分層規則（9.81），不互相比。測試和入口檔案會用到幾乎所有資料夾，畫進來只會多出一堆往下的線，而且它們不是要分層的程式。數字拿掉，是因為 1666 和 2 畫在一樣粗的線上看不出差別，使用者也說不會看；要比的時候停在線上就有。

**代價**

- 前後端之間的線全部照畫，真實專案還是有 4 條從前端打到 `Ims.Api`。
- 一個循環超過六張卡時會折行，框把兩行一起包住；循環裡的線放在旁邊的矩陣（9.90）。
- 只有一個前端專案時，`main.tsx` 這類入口檔案在相依地圖上看不到，要到系統地圖或局部圖看。
- C# 測試專案靠名字認：不照 `.Tests` 命名的測試專案會被當成一般專案（9.121 之後 C# extractor 不再跳過測試專案，名字是 core 認測試專案唯一的依據）。
- `is_test_location` 多認 `e2e` 資料夾，入口清單和審查單元裡 `e2e` 底下的頁面也一起標成測試。
- 用到 `rank` 的舊報告：前端和後端的 rank 不再接著排，比較兩份報告的 rank 會對不上。

**落點**　`dependency_map_builder.rs` 的 `is_mapped`、`is_cross_region`、`mark_edges`、`mark_isolated`；`unit_tree.rs` 的 `place_class`、`list_folder_steps`、`split_source_folders`；`test_location.rs` 的 `TEST_DIRECTORIES`、`is_test_project_name`；`ranked_unit.rs` 的 `isolated`，`dependency_map.rs` 的 `skipped_test_classes`、`skipped_root_files`；`schemas/view-data.schema.json`；`viewer/src/layout/dependency-canvas.ts` 的 `placeDependencyNodes`、`placeColumnLines`、`placeCycleFrame`，`viewer/src/components/DependencyCanvas.vue`、`DependencyFrameNode.vue`、`DependencyEdge.vue`、`DependencyUnitNode.vue`；`crates/core/tests/specs/dependency_map/`、`dependency_demo.rs`

## 9.88 相依地圖的線走卡片之間的空隙，一律從終點卡的頂邊進去

> 出入口怎麼選、跨區的線從哪邊進去、同一列的線怎麼走，9.89 改掉了；「只走空隙、在格線上找路、同一條空隙錯開」照舊。
>
> 同一張卡同一邊出去的線不再沿邊分開，改成共用一個出口、先合成一條再分開，見 9.110。

**決定**　相依地圖的線不再是兩端之間的一條曲線，改成走卡片之間空隙的折線（轉角 12px 圓角）。規則只有一套：

- **終點一律在卡片頂邊**，箭頭朝下。起點看終點在哪：終點整張在起點下面，從起點的底邊出；終點在上面或在同一列（往上的線、同一列的循環、前端打到後端第一列的線），從起點的頂邊出。同一張卡同一邊的多條線照另一端的位置沿邊分開；底邊的出口比頂邊的入口往右錯 5px，上下疊在一起的兩張卡，出去和進來的線不會接成一直線。收起來的間接線也先占好位置，停在卡上畫出來時，其他線的端點不動。
- **只走空隙**：卡片往外 14px 是禁區，分區框和循環框左上角的標題也是禁區。線只能走列與列之間、卡與卡之間、兩區之間，以及整張圖的最外圈。格線取這些框邊界的中點，加上每個端點的位置和離卡片一小段（最多 24px）的出入口；在格線上找「總長加轉彎」最小的路，每轉一次彎算 80px。穿過另一區的框、貼著別張卡走、跟前面的線擠同一段，都多算一點；別條線出入卡片的那一段直線多算更多，盡量不去跟它疊，所以後端連到資料庫的線會先在後端那一區往下，再從兩區下面繞過去，不從前端那一區穿過；前端打到後端的線走兩區之間的空隙或最上面那一圈，最後從後端那張卡的上方下來。
- **同一條空隙裡的線錯開**：同一條格線上重疊的線段，照它們從哪邊來、往哪邊去排好，每條錯開 6px；錯開後撞到別條線就再挪半格，整個過程跑三輪。空隙不夠寬時縮小間距，但離卡片至少留 10px，進終點前的最後一段也至少 10px，箭頭不會貼在卡片邊上。
- **停在卡上只多畫間接線**：找路只在換層時做一次（`routeDependencyEdges`），間接線也一起找，但排在最後，不會搶走一般線的空隙。滑鼠停在卡上時只挑出要畫的線、重新錯開、轉成 SVG 路徑（`showDependencyEdges`），不重新找路。
- 分區框的標題列加高到 80px，循環框的卡片離框頂 72px，標題下面多出一條給線走的空隙。

**為什麼**　使用者在真的專案上問：「為何 `Ims.Service` 會拿 `Api`？為何 `Ims.Service` 會被 frontend 拿？」資料沒錯，是畫法誤導。`frontend:lib → Ims.Api` 這條線從 `lib` 往上拉，進到 `Ims.Api` 的底邊，正好穿過下面 `Ims.Service` 那張卡，看起來像 `Ims.Service` 用到 `Api`、前端連到 `Ims.Service`；`Ims.Api → Ims.Core` 這種跳層的線也直接畫過 `Ims.Infrastructure`。曲線只看兩端，不知道中間有卡，所以要改成會避開卡片的路。終點固定在頂邊，是因為箭頭從下面進去時，下面那張卡看起來就像起點；固定一邊之後，看箭頭就知道方向。找路用自己的格子，不用 ELK 的正交繞線：ELK 會自己重新分層，排出來的層不一定是 core 算的 `rank`（9.84）；卡片只有幾十張，格子上找路就夠了。找路是在畫布座標的格子上找，不是沿著 ViewData 的邊走圖，`graphRules.test.ts` 擋的是後者，這裡不用加例外。

**代價**

- 線比較長、轉角比較多。循環裡同一列互相用到的線，會在那一列上面擠成好幾條平行線，有時還多一個小折角；循環本來就要修，這些線平常也是淡的。
- 擠在一起的線太多時，錯開的間距會小於 6px，看起來接近一條，要停在卡上看亮起來的那幾條。
- 找路的成本跟卡片數、線數一起長。真實專案最上層（20 個單元、50 條線）換層時要 30 到 160ms；停在卡上只要幾 ms。
- 循環框標題的寬度是估的（240px），目前的中英文都夠；標題再變長，線可能壓到字尾。9.97 曾在標題下多一行解法、把禁區放大成 560×48，那一行拿掉後改回來了。
- 標題列加高，整張圖往下多了幾十 px。

**落點**　`viewer/src/layout/dependency-edges.ts` 的 `routeDependencyEdges`、`showDependencyEdges`、`listDependencyObstacles`、`selectSourceSide`、`placePorts`、`measureStub`；`gutter-grid.ts` 的 `listGridLines`、`buildGutterGrid`；`gutter-search.ts` 的 `findGutterPath`；`gutter-spread.ts` 的 `splitSharedLanes`；`dependency-canvas.ts` 的 `DEPENDENCY_REGION_TOP`、`DEPENDENCY_CYCLE_TOP`；`viewer/src/components/DependencyCanvas.vue` 的 `routedEdges`、`placedEdges`；`viewer/src/specs/cycles/dependency-edges.test.ts`、`viewer/src/specs/dependency-map/dependency-edges.test.ts`

## 9.89 相依地圖每條線都畫：同一個終點合成一個入口，跨區從側邊進，同一列走弧線，外部群組放在用到它的那一區下面

> 「同一列的線走弧線」被 9.90 的相依矩陣取代；其他照舊。
>
> 點進去的一層不再畫外面的卡和外部群組，改成上下兩條和卡上的標籤，見 9.103；最上層照舊。

**決定**　拿掉 9.87 的「間接的線收起來」，每條線都畫，改用畫法讓線變乾淨：

- **不再標 `implied`**：core 拿掉 `ImpliedEdges` 和 `DependencyEdge.implied`，schema 一起拿掉；`digua query deps` 的 `edges` 就是這一層所有的線，沒有 `implied_edges`。路徑面板不再寫「收起幾條間接的線」，停在卡上也不再多畫線，只把它的線加粗、其他線變淡。
- **出入口自由挑**：一條線在起點和終點各有一條「出入口線」（離卡片邊 16–24px），找路時這條線上落在卡片邊 12%–88% 範圍裡的每個格點都可以當起點或終點，離中間越遠多算一點。格線多加每張卡的中線，以及上下（或左右）有重疊的兩端的重疊中點，所以對齊的兩張卡會直接連成一條直線，不再為了錯開而多一個小折角（拿掉 9.88 的 5px 錯開）。
- **同一個終點合成一個入口**：連到同一張卡同一邊的線共用一個入口（`bundle`），第一條找好的入口就固定下來，後面的線走它走過的格線段只算四分之一的長度，所以會先在空隙裡併成一條再進去，只有一個箭頭。錯開的時候，同一個入口的線一起移動，不互相錯開。
- **跨區的線從側邊進**：前端打到後端的線，箭頭從終點卡面向另一區的那一側水平進去；起點旁邊（往另一區的方向）沒有別張卡時，從起點那一側出，不然照上下方向從頂邊或底邊出。
- **同一列的線走弧線**：兩端在同一列（循環裡的卡）時不找路，從起點頂邊 35% 往上、橫過去、從終點頂邊 65% 下來。短的線放下面一層，長的放上面，同一層的線左右不重疊，每層差 8px（`placeArcLanes`）。弧線占的那一塊當成障礙，別的線不穿過去；上面被弧線占住的卡，往外的線改從底邊出。循環框上緣照層數加高（`measureCycleTop`）。
- **外部群組放在用到它的那一區下面**：這一層直接連到它的單元都在同一區，就排在那一區的框下面，照用到它的卡的平均位置排；兩區都用到就照舊排在兩框中間。只看這一層的線兩端，不走圖。數量是單數時整排往右挪半張卡，讓中間那一疊卡左右的空隙落在外部群組卡上，虛線能直直往下。

**為什麼**　9.88 之後使用者還是覺得線很醜：循環框上面二十幾條淡粉線擠成一團，前端打 `Ims.Api` 的線爬到整張圖最上面再下來，對齊的兩張卡之間有 5px 的小折角，外部群組放在前端下面，後端的虛線要繞過整個前端。先試過把循環裡的線也收起來，使用者明確說線收起來不行，要的是每條線都在、但看得懂。合成入口讓 `Ims.Core`、`i18n`、`lib` 這種被很多單元用到的卡只有一個箭頭，像手畫的分層圖一樣先併成一條；跨區的線從側邊進，箭頭方向就說明「從另一區打過來」，路線也最短。同一列的線用格子找路時，會沿著卡片頂邊那條出入口線擠在一起，看不出誰連誰；改成一層層的弧線，每條線的起訖一眼看得到，跟弧線圖（arc diagram）一樣。外部群組只看直接連到它的單元屬於哪一區，是一跳的查表，`graphRules.test.ts` 不用加例外，也不用 core 多給欄位。

**代價**

- 合成一條之後，從線看不出是哪幾張卡連過來，要停在卡上看亮起來的線，或停在線上看 tooltip。
- 循環裡的線很多時，弧線層數跟著變多，循環框上緣會很高（真實專案六張卡、二十幾條線排成十幾層，框頂比原本高了一百多 px）。
- 一個循環折成兩行以上時，只有第一行上面留了弧線的空間；第二行之後同一行的弧線會壓到上一行卡片下面的空隙。
- 外部群組往右挪半張卡，是假設那一區中間有一疊卡；那一區的卡不在中間時，挪了也不一定比較直。
- 舊報告裡的 `implied` 欄位畫面直接忽略；schema 不再認得這個欄位，用新的 schema 驗舊報告會報錯。

**落點**　`viewer/src/layout/dependency-terminals.ts` 的 `selectSides`、`listTerminalChoices`、`measureOverlapLine`；`dependency-edges.ts` 的 `routeDependencyEdges`、`routeEdge`、`findRoute`、`showDependencyEdges`；`dependency-arcs.ts` 的 `routeRowArcs`、`isUnderZone`；`row-arcs.ts` 的 `placeArcLanes`、`measureArcRoom`；`gutter-search.ts` 的 `findGutterPath`（多個起點和終點、`TRUNK_SHARE`）；`gutter-spread.ts` 的 `splitSharedLanes`（照入口錯開）；`dependency-canvas.ts` 的 `measureCycleTop`、`placeExternals`、`findHomeRegion`；`viewer/src/components/DependencyCanvas.vue`；`crates/core/src/view/architecture/dependency_map_builder.rs` 的 `mark_edges`，`dependency_edge.rs`；`crates/core/src/query/dependency_lookup.rs`、`dependency_answer.rs`；`schemas/view-data.schema.json`；`viewer/src/specs/cycles/dependency-edges.test.ts`、`viewer/src/specs/dependency-map/dependency-edges.test.ts`、`dependency-canvas.test.ts`；`crates/core/tests/specs/dependency_map/skipped_layers.rs` 的 `edge_that_skips_a_layer_stays_on_the_map_as_a_plain_edge`

## 9.90 循環裡的線改成框裡的相依矩陣，不再畫弧線

> 取代 9.89 的「同一列的線走弧線」；9.89 其他部分照舊。
>
> 列和欄的順序、卡片的順序改照 core 的 `order`，列頭的名字和停在上面的說明見 9.103。

**決定**　同一個循環裡兩個單元之間的線不畫成線，改成循環框裡一張 N×N 的相依矩陣（DSM）：

- **怎麼讀**：列是用到的那一方，欄是被用到的那一方，表頭寫「列用到欄」。有線的格子鋪問題粉、寫引用數；違反宣告分層的格子用問題粉實心底、`on-accent` 深色字；對角線空著。停在格子上，原生 tooltip 寫兩端、引用數和各種引用的數量。
- **順序跟卡片一樣**：列和欄都照循環裡卡片由左到右、一行接一行的順序排。列頭寫編號加名字，欄頭只寫編號，名字放在 `title` 和只給螢幕閱讀器的文字裡。
- **放哪裡**：矩陣跟第一行卡片頂端對齊，前端放在卡片左邊，後端放在右邊，都是遠離另一區的那一側，跨區的線不用繞過它。循環框把卡片和矩陣一起包住，框頂照舊離卡片 72px（9.97 一度改成 92px，後來改回）。矩陣在找路時跟卡片一樣是障礙，線不穿過它。
- **卡片照舊**：成員卡還是點了往下一層或開局部圖，進出循環的線照樣從卡片連出去。停在卡片上，它在矩陣裡的那一列和那一欄一起變亮，循環裡用到它和它用到的卡也一起亮；停在格子上（或用 Tab 移到有數字的格子），兩端的卡變亮。
- **資料**：矩陣只用 core 給的 `cycle` 和這一層的邊，挑出兩端都是同一個循環成員的邊，不走圖；core 的 `in_cycle` 就是「兩端在同一個循環」，跟這個條件一樣，不用多給欄位。

**為什麼**　9.89 把循環裡的線畫成卡片上方一層層的弧線。真實專案前端六個資料夾互相用到二十幾條線，弧線疊成十幾層粉線，還是一大團，看不出誰連誰。使用者的規則是線不能收起來，所以不能只畫框；矩陣把每一條關係都放在一格裡，誰用到誰、用了多少一眼就看得到，也不再需要 `row-arcs.ts`、`dependency-arcs.ts` 那套分層與避讓。引用數在線上拿掉（9.87），是因為不同粗細的線上看不出差別；矩陣的格子本來就是用來比數字的，所以寫回來。

**代價**

- 循環框變寬：六個成員多出約 350px，十四個成員多出約 560px，分區框跟著變寬。
- 從矩陣看循環，要對照編號找欄；欄頭只有編號，名字要停在上面才看得到。
- 矩陣的大小是固定的（格子 34px、名字欄 132px），名字太長會截斷，引用數到五位數時格子會擠。
- 循環折成兩行以上時，矩陣只跟第一行對齊；成員很多時矩陣比卡片高，框的下緣照矩陣算。

**落點**　`viewer/src/layout/cycle-matrix.ts` 的 `buildCycleMatrix`、`measureMatrixSize`；`dependency-canvas.ts` 的 `placeCycleSegment`、`placeCenteredBlocks`、`placeCycleFrame`；`dependency-edges.ts` 的 `isMatrixPair`、`listEdgeEnds`；`viewer/src/components/DependencyCycleMatrix.vue`、`DependencyCanvas.vue`（`hoveredPair`、`cellTitles`）；`viewer/src/filter/legend-entries.ts` 的 `cell-cycle`；`viewer/src/specs/cycles/dependency-canvas.test.ts`、`viewer/src/specs/dependency-map/dependency-canvas.test.ts`、`dependency-edges.test.ts`。拿掉 `row-arcs.ts`、`dependency-arcs.ts`、`DependencyTone` 的 `cycle`。

## 9.91 只在 SQL 裡看到的表也算表，關鍵字掃描只認表的位置

**決定**

- **只在 SQL 裡看到的表**：`db_access` 的 SQL 碰到、但 schema dump、migration、EF Core 都沒有的表，照樣放進 ViewData 的 `schema`，`source` 是 `sql-only`，`source_path` 是空字串，沒有索引和外鍵。欄位取自 `column_access` 裡這張表碰到的欄位名（不分大小寫去重、照字母排、不含 `*`），型別是空字串、`nullable` 一律 `false`，只代表「有人用過這個名字」。系統地圖的資料庫區、相依地圖的資料庫、影響追蹤、`digua query table`、`search` 本來就從 SQL 拿表名，不用改；改變的是讀 `schema` 的地方：報告摘要的表數、畫布標題的表數、結構面板、表的詳細資料、「看完整結構」。詳細資料對 `sql-only` 的表寫明「只在程式送出的 SQL 裡看到，沒有結構，欄位不是完整清單」，不給檔案連結。
- **同一張表怎麼認**：表名不分大小寫相同，或其中一個沒有 schema 前綴、去掉另一個的前綴後相同，就算同一張（`adexchange.campaign` 對 `campaign`）；兩個都有前綴但前綴不同（`billing.orders`、`shop.orders`）是兩張表。結構來源裡已經有的表不再補 `sql-only`。viewer 用表卡的名字找結構時，名字完全相同的優先，否則照上面的規則找，找到兩張以上就當沒有，不猜。
- **關鍵字掃描**（9.15 解析失敗時的後備）：改用 sqlparser 的 tokenizer，字串和註解裡的字不會被當成關鍵字。`FROM`、`JOIN`、`INTO`、`UPDATE` 後面接的必須是表名：識別字或反引號包起來的名字，可以用 `.` 串起來；`(`、`*`、`@參數`、數字、`SELECT`、`VALUES`、`SET`、`DUAL` 這類字都不算，整段是佔位符的也不算。`LOW_PRIORITY`、`IGNORE` 這類修飾字跳過再讀。函式呼叫括號裡的 `FROM`（`EXTRACT(YEAR FROM x)`）不算，子查詢括號（下一個字是 `SELECT`、`WITH`）裡的才算。`ON DUPLICATE KEY UPDATE`、`FOR UPDATE` 的 `UPDATE` 不算。好幾句時照分號切開，每一句看自己的開頭；`WITH` 開頭的從括號外第一個 `SELECT`、`INSERT`、`UPDATE`、`DELETE`、`REPLACE` 起算那一句真正做的事。
- **C# extractor**：除了常數、`readonly` 欄位，`private` 而且整個型別裡沒有被賦值過的欄位（`private string selectFrom = @"SELECT ..."`），也照它的初始值還原 SQL。

**為什麼**　用 Dapper 手寫 SQL、沒有 migration 也沒有 EF Core 的 repo（驗證的 controlpanelapi），`schema` 是空的，報告摘要寫 0 張表、結構面板說沒有資料表，可是同一份報告的系統地圖畫了 193 張表卡。表的清單應該跟圖上的表一致，不該只看有沒有結構檔。補進 `schema` 而不是另開一份清單，是因為 viewer 和 CLI 讀表清單的地方都讀 `schema`，一個來源就夠；`source` 分得出哪些是推出來的。

那 193 張裡有 5 張是垃圾：`*`、`adexchange.*`、`dsp_report.*` 來自整段是佔位符的表名（`FROM __digua_hole__`、`UPDATE adexchange.__digua_hole__ SET ...`），`SELECT` 來自關鍵字掃描把 `FROM ( SELECT` 的 `SELECT` 當表名，`Domain` 來自 `INSERT ... VALUES __digua_hole__ ON DUPLICATE KEY UPDATE Domain = Domain`。改完是 188 張，沒有垃圾。原本 846 段 SQL 有 23 段解析失敗，先拿掉單獨的佔位符再解析之後剩 11 段走關鍵字掃描；那 12 段改由 sqlparser 讀，`column_access` 從 1051 筆變成 1060 筆。

**代價**

- `sql-only` 的欄位只是用過的名字：`SELECT *` 讀的欄位、沒有前綴又有兩張表的欄位都不會出現，也沒有型別、主鍵、外鍵。
- 同一張表在 SQL 裡有時寫前綴、有時不寫（驗證的 repo 有 `creative`、`layoutstyle`、`pixelid` 三組），圖上本來就是兩張表卡，`schema` 也照樣是兩筆。已由 9.95 併成一張。
- 拿掉佔位符再解析，改變了語句的樣子：讀到的表是對的，但被拿掉的那段如果本來是條件或欄位，欄位清單就少了它。
- 關鍵字掃描只認上面那些寫法，`DELETE t1 FROM t1 JOIN t2`、括號包起來的 `JOIN` 這類少見寫法可能讀錯。
- extractor 只看同一個型別裡的賦值；`ref` 傳出去再改、反射改的認不出來。9.95 改成看整個 repo，也不再限 `private`。

**落點**　`crates/core/src/view/sql_only_tables.rs` 的 `list_sql_only_tables`、`crates/core/src/view.rs` 的 `compose_report_extensions`、`crates/core/src/schema/schema_table_source.rs` 的 `SqlOnly`、`crates/core/src/trace/sql.rs` 的 `is_same_table_name`、`crates/core/src/trace/sql/keyword_scan.rs` 的 `collect_keyword_accesses`、`find_main_start`、`is_table_position`、`read_table_name`；`schemas/snapshot.schema.json` 的 `schema_table.source`；`viewer/src/view-data/schema-tables.ts` 的 `findSchemaTable`、`findTableEntry`，`viewer/src/components/TableDetails.vue`、`viewer/src/layout/structure-cards.ts`、`schema-canvas.ts`、`viewer/src/view-data/canvas-captions.ts`；`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/SqlTextResolver.cs` 的 `IsNeverReassigned`

## 9.92 畫面停在哪裡寫進網址，瀏覽器的上一頁、下一頁一次退一層

> 網址裡的值改成數字、拿掉「地圖」這一項、多一個標出的卡（`card`），見 9.94；其他規則照舊。
>
> 一層畫成圖還是矩陣（`matrix`）也算一個地方，見 9.103。

**決定**　viewer 用 vue-router 的 hash 模式（`createWebHashHistory`）記「畫面停在哪裡」（`Place`）。換一個地方就推一筆瀏覽器歷史，上一頁、下一頁（瀏覽器按鈕、滑鼠側鍵、Alt+←／→）一次退一層、進一層。網址就是目前的地方，重新整理或貼到新分頁會回到同一處。

- **算一個地方的**：
  - 模式：MR 審核、系統架構。
  - MR 審核選的頁面或 API（單元種類加 `unit`）。
  - 系統架構的地圖：相依地圖或系統地圖；相依地圖停在哪一層（寫在路徑上，`/architecture/dependencies/<層的 id>`），點卡片往下、點路徑跳回上層都算。
  - 局部圖：打開、關掉、加減起點、改起點的方向（`start`，寫成 `方向:卡片 id`）；系統架構勾選的路線（`path`）。
  - agent 的聚焦（`agent`，寫聚焦的 `created_at`）；按「顯示全部」拿掉它也算一步。
  - 資料表結構圖（`schema`，空字串是全部的表，有值是聚焦在那張表）。
- **不算的**：停在卡片上、同一張圖裡選卡片看細節、卡片展開收合、路線裡的分段展開、MR 審核裡逐條勾掉路徑、MR 審核裡拿來看上下游的起點、面板大小、局部圖並排或分頁、局部圖分頁和地圖分頁之間切換、終端機面板、語言。
- **網址長這樣**：`#/review/page?unit=…`、`#/architecture/dependencies/backend:Ims.Api/Health?start=both:class:…&schema=`。層的 id 本身就有 `/`，照原樣放進路徑，只有 `?`、`#` 這類字元編碼。之後要在某一層標出一張卡，在同一個網址加 `card` 就好，不用改路徑的形狀。只寫目前模式那一邊；另一個模式停在哪裡記在畫面記憶體，切回去照樣回到原處，重新整理之後才回到預設。
- **規則**：
  - 第一次打開用 `replace` 寫進網址，不多一筆。所以要從第一個地方再按一次上一頁，才會離開報告，回到起始頁或前一個網頁。
  - 同一個地方不推第二筆，比的是網址（`isSamePlace`，query 順序不算）。同一輪事件裡改了好幾樣，只推一筆。
  - 按上一頁、下一頁只把畫面換到那個地方，不推新的一筆。
  - 網址對不上這份報告（單元不存在、層不存在、只看架構的報告卻停在 MR 審核），就換成最近的合法位置，用 `replace` 寫回。
- **單一來源**：`Place` 是一個 `shallowRef`。`mode`、`unitKind`、`selectedKey`、`architectureMap`、`dependencyScope`、系統架構的起點與路線、`schemaOpen`、`schemaFocus` 都改成讀寫它的 computed，原本各自的 `ref` 拿掉了；寫入時先 `normalizePlace`。畫面改了 `Place` 就 `router.push`；瀏覽器自己換網址（`RouterHistory.listen` 收到 pop）時，才從網址解回 `Place`。網址和 `Place` 的互換、比對、修正都在純邏輯的 `viewer/src/place/`。
- **拿掉 9.82 的上一步、下一步**：局部圖的記憶體歷史（`focus-history.ts`、`useFocusHistory`）和聚焦列那兩顆按鈕都刪了。瀏覽器歷史已經記到局部圖的每一步，留著會有兩套歷史互相打架：聚焦列的上一步只退局部圖，瀏覽器的上一頁卻連模式、地圖一起退。
- **只在主視窗**：拉出去的抽屜視窗（`#drawer`）不裝 router，它的 `Place` 只在記憶體，靠 `useWindowSync` 跟主視窗同步。起始頁也不裝。

**為什麼**　使用者在相依地圖點進三層、打開局部圖之後按上一頁，預期回到上一層，結果整個報告被關掉、回到起始頁，因為畫面完全沒碰瀏覽器歷史。hash 模式不用伺服器配合，`digua serve` 和直接打開的 `report.html`（`file://`）都能用，重新整理也不會打到伺服器不認得的路徑。用 vue-router 而不自己包 `pushState`，是因為第一次的 `replace`、`popstate`、`history.state` 這些細節它都處理好了。選 4.x 不選 5.x：5.x 會把檔案式路由的建置工具一起拉進來，這裡用不到。

**代價**

- 多一個執行期套件（vue-router 4.6.5），`report.html` 跟著變大。
- `mode`、`traceStarts` 這些變成 computed。系統架構的起點寫進 `Place`，MR 審核的起點還是畫面自己的 `shallowRef`，同一個 `traceStarts` 依模式讀寫不同地方。
- 網址只記目前模式那一邊：從 MR 審核切到系統架構再重新整理，MR 審核原本停在哪個頁面就忘了，回到第一個。
- 改起點方向、加減起點各推一筆，連續點很多次的話，上一頁要按很多下。
- 卡片 id 原樣寫在網址裡，namespace 長的話網址很長。複製出來的網址拿去開另一份報告時，不存在的起點不會被拿掉（不走圖就沒辦法確認卡片在不在），局部圖只會是空的。
- 判斷「瀏覽器自己換網址」靠 `RouterHistory.listen`，它在 vue-router 的 popstate 處理裡同步呼叫。改用 `window` 的 `popstate` 不行：vue-router 的導航在它自己的 listener 之後就跑完了，輪到我們的 listener 時 `afterEach` 早就過了。之後的 vue-router 如果改了這個順序，上一頁會換了網址卻沒換畫面；`viewer/e2e/history.e2e.ts` 守著這件事，jsdom 的單元測試抓不到。

**落點**　`viewer/src/place/place.ts` 的 `Place`、`PlaceRules`、`normalizePlace`、`createFirstPlace`，`place-route.ts` 的 `encodePlace`、`decodePlace`、`isSamePlace`、`formatPlaceRoute`、`PLACE_ROUTE_PATHS`，`place-rules.ts` 的 `buildPlaceRules`；`viewer/src/composables/usePlace.ts` 的 `usePlace`，`usePlaceHistory.ts` 的 `createPlaceRouter`、`linkPlaceRouter`、`usePlaceHistory`；`viewer/src/main.ts`（只有主視窗 `app.use(router)`，等 `router.isReady()` 才掛上）；`useArchitectureFocus.ts` 的 `useTraceStarts`；`useServeBridge.ts` 的 `receiveFocus`；`viewer/.dependency-cruiser.cjs` 的 `place-only-below`；測試 `viewer/src/place/place.test.ts`、`viewer/src/specs/navigation/usePlaceHistory.test.ts`、`viewer/e2e/history.e2e.ts`、`viewer/e2e/agent.e2e.ts`。拿掉 `viewer/src/filter/focus-history.ts`、`viewer/src/composables/useFocusHistory.ts`、`AgentFocusBar.vue` 的上一步、下一步。

## 9.93 開著的報告在背景跟 origin 比對，可以不管快取重新分析，換了 digua、extractor 或執行環境就不重用

> 只改 digua 本身時，報告照樣重算，但不再重抽快照、不重新 build，見 9.141。

**決定**

- **重新分析**：`POST /api/analysis` 多一個 `force`，帶了就不看快取，照樣抓 branch、重跑 extractor。畫面上有兩個入口：viewer 狀態列的「重新分析」，和起始頁「最近開過的報告」每一列右邊的按鈕。兩邊送的都是伺服器給的 `rerun`（repo、標題、base、head、MR 編號、MR 的 ref、是不是只看架構，加上 `force: true`），畫面不自己湊。所以 `source.json` 多記一份 `request`：這份報告當初比的是哪兩個 branch、哪個 MR；也記 `repository`，讓 `--report` 打開的報告知道要去哪個 repo 比對。沒有 `request` 的舊報告不能從畫面重新分析，要回起始頁重新選一次。狀態列按下去之後顯示跑到哪一步，跑完重新載入頁面；失敗就留一句「重新分析失敗」，原因放在滑鼠提示。
- **換了 digua、extractor 或執行環境就重跑**：`source.json` 多記兩個欄位。`digua_version` 是 `Cargo.toml` 的 `version`，給人看。能不能重用看 `analyzer_fingerprint`，長得像 `0.1.0+<16 位十六進位>.<16 位十六進位>.<16 位十六進位>`，四段是：
  - 版本號。
  - 原始碼雜湊：`crates/cli/build.rs` 編譯時算，把 `crates/cli/src`、`crates/core/src`、兩個 crate 的 `Cargo.toml`、`schemas/`、`Cargo.lock` 每個檔案的路徑和內容依序算進去，結果用 `cargo::rustc-env` 交給程式。這幾個路徑都列在 `cargo::rerun-if-changed`，cargo 會掃整個目錄，裡面任何檔案改了 build script 就重跑。
  - extractor 雜湊：serve 每次要判斷時現算，看起始頁找到的兩個 extractor 檔案的路徑、大小、修改時間；沒找到也算一種狀態。
  - 執行環境雜湊：找到 C# extractor 就跑 `dotnet --version`、`dotnet --list-runtimes`，找到 TypeScript extractor 就跑 `node --version`，把輸出算進去。用的是跑 extractor 的同一支程式（`DIGUA_DOTNET`、`DIGUA_NODE`、PATH、安裝目錄的找法一樣，`DOTNET_ROOT` 也照樣補），在 serve 的工作目錄跑，跟 extractor 看到的 `global.json` 一樣。跑不起來、結束碼不是 0，都記成「沒有這個執行環境」，也是一種狀態。一個 serve 只在第一次要判斷時跑一次，之後沿用（`AnalyzerFingerprint` 裡的 `OnceLock`）。

  指紋跟現在不同、或沒有這個欄位的舊 `source.json`，就算兩個 commit 都一樣也不重用。起始頁把這種報告標「舊版 digua 做的」，viewer 狀態列也這樣寫。
- **跟 origin 比對**：報告開著時，畫面在打開時、視窗拿回焦點時（最多 10 秒一次），以及之後每隔一段時間（照伺服器的間隔，最快 2 秒、最慢一分鐘）送 `POST /api/freshness`。伺服器只在離上次檢查超過 `--freshness-interval` 秒（預設 300，環境變數 `DIGUA_FRESHNESS_INTERVAL`，0 是關掉），而且沒有分析在跑時，才開一條執行緒去比。比法跟分析一樣：`git fetch origin` 報告的 branch（貼連結的 MR 另抓 MR 的 ref），再算一次 head 和 merge-base，跟 `source.json` 記的比。`--report` 打開的報告也一樣比，條件是它的 `source.json` 記了 `repository` 和 `request`。head 不同就說 head 多了幾個 commit（`git rev-list --count 舊..新`）；head 一樣但 merge-base 不同就說 base。貼連結的 MR 寫成 `!12` 或 `#12`，其他照 branch 原本的名字。回傳 `state`（`fresh`、`behind`、`unknown`）、`checking`、`branch`、`new_commits`、`checked_at`、`error`、`failures`、`retry_in_seconds`，加上 `enabled`、`interval_seconds`、`outdated`、`rerun`。`GET /api/freshness` 只讀狀態，不會開始檢查。
- **比對失敗就提早重試**：fetch 或算 commit 失敗時記下連續失敗幾次（`failures`），下一次不等整個間隔：第 1 次失敗後 15 秒、再來 30 秒、60 秒，每次加倍，最多等到 `--freshness-interval`；成功一次就歸零，回到原本的間隔。`retry_in_seconds` 是還要幾秒才會再試（還在比、沒失敗、或關掉檢查時是 `null`），`checked_at` 就是上次失敗的時間。畫面照 `retry_in_seconds` 排下一次輪詢，所以重試真的會發生在那個時間，不用等到下一次一分鐘的輪詢。
- **畫面怎麼講**：有事才出聲。`behind` 用改動的顏色寫「origin/develop 有 3 個新的 commit」，旁邊是「重新分析」；fetch 失敗（離線、要登入）只用灰字寫「不確定 origin 有沒有新的 commit」，git 的訊息、上次在幾點失敗、幾秒後再試放滑鼠提示；沒有新 commit、還沒比過都不出字，只留「重新分析」，滑鼠提示寫上次幾點比過。這些都在獨立的 `FreshnessStatus.vue`，狀態列只多一行。`--report` 打開的報告：`rerun` 一律是 `null`，畫面不出「重新分析」，因為這個模式沒有 `/api/analysis`；`outdated` 一律是 `false`，因為這個模式不找 extractor。`source.json` 沒記 `repository` 或 `request` 的（`digua analyze` 直接做的、舊版起始頁做的）拿到 404，什麼都不顯示。
- **`digua context` 不帶比對結果**：比對結果只在 serve 的記憶體裡，`digua context` 讀的是報告資料夾的檔案。agent 要知道報告舊不舊，自己 `git fetch` 再拿 `git rev-parse` 跟 `view-data.json` 的 head 比就好；要不要重新分析是人決定的事，畫面講給人看就夠了。

**為什麼**　升級 digua 或 extractor 之後，同一個 MR 的兩個 commit 沒變，起始頁就一直打開舊的報告，使用者沒辦法讓它重跑，只能自己去刪快取。反過來，MR 開著的時候 origin 又進了新的 commit，畫面不會講，人可能拿舊報告審完。指紋比對是自動的，涵蓋 release 換版，也涵蓋開發中改了 analyzer 或 extractor 卻沒升版；`force` 補上其他沒辦法自動判斷的情況。

指紋原本只有版本號，開發中改了程式沒升版，舊報告照樣被打開。原始碼雜湊在編譯時算、只讀檔案，不靠 git，從 tarball 編也算得出來；只算跟分析有關的目錄，不算 `crates/cli/assets` 和 viewer，改畫面不會讓每份報告都重跑。extractor 沒有編進執行檔，是執行時另外找的檔案，只看它的原始碼對不上實際跑的那一支：只重編 extractor 沒重編 digua，或用環境變數指到別處，都會漏掉，所以看實際找到的檔案。看大小和修改時間、不讀內容，是因為 TypeScript extractor 打包後約 10MB，起始頁列報告、畫面輪詢 `/api/freshness` 都要判斷一次，每次讀完再算雜湊太浪費。比的是 head 和 merge-base，不是 `origin/<base>` 有沒有動：base 進了別的 commit、merge-base 沒變時，重跑的結果一模一樣，提示只會吵人。

執行環境也算進指紋，是因為 C# extractor 不帶自己的 MSBuild 和 Roslyn（`Microsoft.CodeAnalysis.CSharp` 是 `ExcludeAssets="runtime"`），用的是 .NET SDK 裡的那一份，`dotnet build` 重播也是 SDK 在跑；TypeScript extractor 跑在 Node.js 上。升級它們，同一個 commit 分析出來可能不一樣。只問版本、不讀 SDK 目錄的檔案，是因為版本號和 runtime 清單已經分得出升級，又夠便宜；只在一個 serve 裡跑一次，是因為起始頁列報告、畫面輪詢 `/api/freshness` 每次都要算指紋，每次都開 `dotnet` 太慢。

`--report` 原本不比對，是因為 `source.json` 只記了 branch，沒記 repo 在哪裡；報告放在快取裡的路徑是 repo 名稱加路徑雜湊，倒推不回去。改成 `source.json` 也記 `repository` 之後，`--report` 跟起始頁走同一段比對程式（`FreshnessWatch`），只差在不能重新分析。失敗後提早重試，是因為 VPN 沒開、網路斷一下這種失敗通常幾分鐘內就好，等滿 5 分鐘才再比太久；用加倍而不是固定間隔，是因為要密碼的 SSH 金鑰這種失敗不會自己好，一直快速重試只會白跑 `git fetch`。

比對放在另一條執行緒，是因為 `git fetch` 要連網路，慢的時候好幾秒，9.55 的主執行緒一次只處理一個請求，在那裡跑會卡住所有 API。觸發交給畫面的請求，不在伺服器開計時器：沒人看畫面時不用一直 fetch，視窗拿回焦點時又能馬上比一次。觸發用 `POST` 加 `application/json`，跟 `/api/context` 一樣，別的網站不經 preflight 送不進來；Host 檢查照 9.55。兩條執行緒的 `git fetch` 共用一把鎖（`StartState::fetch_gate`），不然同時寫同一個 ref 時，其中一邊會因為 ref 被鎖住而失敗。換一份報告時，比對的結果靠 `generation` 作廢，舊的那次比完不會蓋掉新報告的狀態。

**代價**　執行環境的版本一個 serve 只問一次：serve 開著的時候升級 .NET SDK 或 Node.js，要重開 serve 才會發現。第一次列報告或分析時要多等這三個指令：驗證的機器上 `dotnet --version` 約 0.12 秒，`dotnet --list-runtimes`、`node --version` 都不到 0.01 秒，之後不再花。要密碼的 SSH 金鑰、沒登入的 HTTPS 這種失敗，重試也不會好，畫面會一直是「不確定」，滑鼠提示寫著 git 的訊息，要使用者自己開 ssh-agent 或登入。`--report` 的比對只跟同一個 serve 裡的 fetch 共用鎖，另一個 serve 剛好同時 fetch 同一個 repo 時，其中一邊會失敗，靠上面的重試補回來。指紋寧可多變：改 `crates/cli/src` 裡跟分析無關的程式（終端機、HTTP）也會讓報告重跑；extractor 內容沒變但重編一次、或複製到別處，修改時間變了也會重跑。這些只是多跑一次分析。build script 讀約 1.6MB 原始碼，跑一次約 5ms，只在列出的路徑有檔案變動時才跑。每 5 分鐘一次 `git fetch` 會多一點網路流量，也會更新 `origin/` 開頭的 remote-tracking ref；這跟按「分析」時本來就會做的事一樣，不碰工作目錄、本機 branch 和設定。`source.json` 多兩個欄位：舊版 digua 讀新的 `source.json` 不受影響（多的欄位會被忽略），新版讀舊的就當成舊版做的、要重跑。

**落點**　`crates/cli/build.rs`，`crates/cli/src/analyzer_fingerprint.rs` 的 `AnalyzerFingerprint::compute`、`compute_runtime_fingerprint`，`runner.rs` 的 `load_runtime_version`，`runner/extractor_runtime.rs` 的 `ExtractorRuntime::list_version_arguments`，`report_source.rs` 的 `DIGUA_VERSION`、`ReportSource::is_reusable`、`is_current_build`、`describe_rerun`，`analysis_job.rs` 的 `find_reusable_source`，`change_request.rs` 的 `ChangeRequest`，`analysis_job.rs` 的 `AnalysisJob`（`force`、`fetch_branches` 的 `fetch_gate`），`freshness_check.rs` 的 `FreshnessCheck::run`，`freshness_watch.rs` 的 `FreshnessWatch::start_due_check`、`describe`，`freshness_status.rs` 的 `FreshnessStatus::is_due`、`compute_wait`、`finish`，`report_session.rs` 的 `ReportSession::route`，`branch_lag.rs`，`start_state.rs` 的 `StartState::open_report`，`start_session.rs` 的 `describe_freshness`、`is_checkable`，`serve_command.rs` 的 `--freshness-interval`，`saved_report.rs` 的 `outdated`、`rerun`；`viewer/src/start/freshness.ts` 的 `parseFreshness`、`describeFreshness`、`computeFreshnessDelay`，`composables/useFreshness.ts`，`components/FreshnessStatus.vue`、`StartRecentReports.vue`；測試 `crates/cli/tests/specs/freshness/`、`crates/cli/tests/specs/run_analysis/analyzer_versions.rs`、`crates/cli/tests/specs/run_analysis/forced_rerun.rs`、`viewer/src/specs/freshness/freshness.test.ts`、`viewer/src/specs/freshness/useFreshness.test.ts`、`viewer/e2e/freshness.e2e.ts`

## 9.94 系統架構只留相依地圖，定位一張卡改成跳到列著它的那一層；網址裡的位置一律寫數字

> 收起或打開側欄之後，狀態列只在 MR 審核把選取的卡重新捲回畫面中間（`StatusBar.vue` 的 `locateReviewView`）。系統架構的定位會跳到相依地圖那一層，分頁版面會把開著的局部圖換掉，所以不做。

> 取代 9.84 的「原本的系統地圖留著切換」「兩張地圖疊著」和 9.92 網址裡寫原樣 id 的作法；9.44、9.34 的系統地圖畫法、11.34 跟著一起拿掉。

**決定**

- **拿掉系統地圖**：系統架構只剩分層的相依地圖（9.81、9.84、9.87–9.90），一路點下去是專案 → namespace 或資料夾 → 類別 → 局部圖。畫布標題列的「相依地圖／系統地圖」切換、「全部展開」「全部收起」、分區地圖本身（資料夾卡、「其他 N 個檔案」、系統地圖上的路線標記和連線）都刪了。MR 審核的畫布不受影響。
- **定位**：選取清單、狀態列的「agent 看得到」、局部圖的路線卡、「找檔案或類別」的搜尋，原本都是切到系統地圖再捲到那張卡；現在一律交給 `locateCanvasCard`：
  - 類別（`class:<key>`）和它的方法（`<key>#<成員>`）：跳到列著那個類別的那一層（單元的 `parent`），網址加 `card`，那張卡加一圈亮藍外框，畫面移到它身上。
  - 資料表：打開資料表結構，聚焦那張表。
  - 外部服務：跳到最上層，標出它所在的外部群組。哪個服務在哪個群組由 core 給（`dependencies.service_groups`），併進「其他」的服務也查得到；viewer 不自己照名稱分組。
  - 相依地圖上沒有的類別（測試、前端根目錄的檔案）定位不了；搜尋到這種類別時改成直接打開局部圖。
  - 換到別一層就拿掉 `card`。定位算一步瀏覽器歷史，上一頁回到定位前的那一層。
- **網址裡只有數字**：`Place` 裡每個指到報告內容的值（相依地圖的層、標出的卡、局部圖的起點、路線、MR 審核的單元、資料表結構聚焦的表）寫進網址時換成數字，例如 `#/architecture/dependencies/25?card=826&start=774.both`。數字是那個 id 在一份清單裡的位置：viewer 從 ViewData 收集同一類的 id（層和卡是相依地圖的單元加外部群組；起點是所有類別、方法、資料表和外部服務的卡；路線是入口清單的路徑 key；單元是 MR 審核的單元 key；表是 schema 和卡片裡的表名），去重之後照字元碼排序（`listNumberedIds`，不用 `localeCompare`，不受語系影響）。agent 聚焦寫 `created_at` 換成的毫秒數。
- **網址記著是哪一份報告編的號**：每個網址最後都帶 `report`，是 7 個字元的記號（`computeReportMark`）：把五份清單的 id 依序算成 32 位元的 FNV-1a 雜湊，再寫成 36 進位，例如 `#/architecture/dependencies/25?card=826&report=0k3x9a2`。打開網址時 `report` 對不上這份報告（重新分析後多了或少了 id、拿到別份報告開、舊網址沒有 `report`），層、卡、起點、路線、MR 審核的單元、資料表結構全部不看，只留模式和 MR 審核的種類：系統架構停在相依地圖最上層，MR 審核回到第一個單元。修正後照 9.92 用 `replace` 寫回，不多一筆歷史。
- **認不得就丟**：不是數字、超出範圍、方向不認得的值一律丟掉，再照 9.92 的規則換成最近的合法位置，用 `replace` 寫回網址。舊網址的 `/architecture/system/…` 和原樣 id（`start=both:class:…`）也這樣處理：落到相依地圖的最上層。

**為什麼**　相依地圖上線之後，系統地圖只剩「定位」這件事撐著：選取清單、筆記、路線卡要找一張類別卡，只有系統地圖有。代價是兩張圖一起排，系統地圖的 ELK 在背景跑（9.84 的代價），定位還會把人從相依地圖切走。相依地圖已經是一棵樹，每個單元都有 `parent`，類別卡要去的那一層是查一次表就知道，不用走圖（`graphRules.test.ts` 照樣擋）；外部服務歸哪個群組要照 core 的分組和「其他」合併規則，viewer 自己算會跟 `digua query deps` 不一致，所以請 core 把對照放進 ViewData。

網址改寫數字，是因為使用者程式裡的名字什麼都有：空白、`/`、`:`、`#`、`?`、中文、泛型的 `List<T>`、很長的 namespace，照原樣放進網址會被切錯，或長到不好複製。數字不用編碼、長度固定。編號放在 viewer、不請 core 加欄位：同一份 ViewData 收到的 id 集合一樣，排序只看字元碼，算出來的號碼就一樣，重新整理、複製網址都回到同一處；core 的陣列順序也是固定的，但靠排序就不用另外保證這件事，ViewData 也不用為了網址多一個欄位。

**代價**

- 數字只在同一份報告裡有意義。重新分析之後只要多一個或少一個 id，舊網址就停在相依地圖最上層，不會照位移後的號碼落到別張卡、別一層；代價是 id 集合一變，以前複製的網址就失去原本的位置，就算那張卡其實還在。畫面不另外提示「網址是別份報告的」，看到的就是最上層。記號只有 32 位元，兩份 id 不同的報告剛好撞到同一個記號的機會約四十億分之一，撞到時會照號碼走。
- 打開報告時要多把所有 id 掃一次算記號，跟排序同一個量級。
- 網址看不出停在哪裡，要打開才知道。
- 打開報告時要把所有類別、方法、資料表排序一次，驗證的 repo 約一萬多個 id，在主執行緒上花幾十毫秒。
- 舊網址（系統地圖、原樣 id）一律回到相依地圖最上層，以前分享出去的連結會失去原本的位置。
- 拿掉系統地圖之後，沒有一張圖能同時看到所有類別；要看一整層的類別只能點進那一層。

**落點**　`viewer/src/place/numbered-ids.ts` 的 `listNumberedIds`、`findIdNumber`、`findNumberedId`、`computeReportMark`，`place.ts` 的 `PlaceNumbers`（`report`）、`ArchitecturePlace.card`，`place-route.ts` 的 `encodePlace`、`decodePlace`（`RETIRED_MAP`、`REPORT_KEY`），`place-rules.ts` 的 `buildPlaceNumbers`；`viewer/src/filter/dependency-spot.ts` 的 `findDependencySpot`；`viewer/src/composables/useCardLocator.ts` 的 `locateCanvasCard`、`focusCanvasCard`，`useDependencyMap.ts` 的 `showDependencyCard`、`locateTick`；`DependencyCanvas.vue` 的 `placeLevelInView`，`DependencyUnitNode.vue`、`DependencyExternalNode.vue` 的 `located`；`ClassSearch.vue`、`CanvasPanel.vue`、`StatusBar.vue`、`MainCanvas.vue` 的 `locateRouteCard`；`crates/core/src/view/architecture/external_group_index.rs` 的 `map_service_cards`，`dependency_map.rs` 的 `service_groups`；`schemas/view-data.schema.json`（拿掉 `architecture.databases`）；測試 `viewer/src/place/place.test.ts`、`usePlaceHistory.test.ts`、`dependency-spot.test.ts`、`crates/core/tests/specs/dependency_map/`、`viewer/e2e/architecture.e2e.ts`、`history.e2e.ts`。刪掉 `viewer/src/layout/architecture-canvas.ts`、`architecture-cards.ts`、`architecture-edges.ts`、`architecture-folders.ts`、`system-cards.ts`、`viewer/src/filter/route-map-marks.ts`，core 的 `SystemLink`（`map.links`）、`FolderNode`（`groups[].root`）、`frontend_services`、`ArchitectureView.databases`（`database_groups.rs`、`DatabaseGroup`、`DatabaseTable`、`DatabaseSources`），viewer 的 `components/TraceStartName.vue`。

## 9.95 同一張表的不同寫法併成一張；Dapper.Contrib 的呼叫和 `[Table]` 類別也算資料表；SQL 多追幾種組法

**決定**

- **表名併成一個寫法（core）**：兩份快照裡出現過的表名（SQL 碰到的、快照的 `schema_tables` 裡的）先整理一次。不分大小寫相同的算同一張，用出現最多次的寫法，次數一樣取字母序最前面的；沒有前綴的名字，如果只有一個帶前綴的寫法跟它同名（`creative` 對 `adexchange.creative`），就併到那個帶前綴的寫法；有兩個以上不同前綴（`billing.orders`、`shop.orders`）時不猜，沒有前綴的那個自己算一張。圖上的表節點、影響追蹤的表、`schema` 的 `sql-only` 表、`table_databases`、`column_access`、`digua query table`、相依地圖都用併過的名字。整理只看快照，不看 schema dump 和 migration，所以分析和 `digua query`（從 ViewData 重建圖時看 `ef-core`、`entity-attribute` 兩種結構）算出來的寫法一樣。SQL 原文不改，畫面上看到的 SQL 還是程式裡寫的樣子。
- **Dapper.Contrib（extractor）**：`Dapper.Contrib.Extensions.SqlMapperExtensions` 的 `Get`、`GetAll`、`Insert`、`Update`、`Delete`、`DeleteAll`（含 `Async`）記成資料庫存取，SQL 照 Contrib 實際送出的樣子組：`Get` 是 `SELECT * FROM 表 WHERE 主鍵 = @主鍵`，`Insert` 列出要寫的欄位，`Update` 是 `SET` 非主鍵欄位、`WHERE` 主鍵，`Delete` 照主鍵刪。表名取 entity 類別上的 `[Table]`，沒有的話照 Contrib 的慣例用型別名加 `s`；`Insert(list)`、`Insert(array)` 取元素型別。
- **類別上的 `[Table]`（extractor）**：不屬於 EF Core 的類別寫了 `[Table("schema.x")]` 時，輸出一張 `source` 是 `entity-attribute` 的表。欄位是有 setter 的 public 屬性，型別規則跟 EF Core 一樣；`[Column]` 改欄位名，`[Key]`、`[ExplicitKey]` 是主鍵（都沒有時名叫 `Id` 的屬性是主鍵），`[Write(false)]`、`[NotMapped]` 和集合、類別型別的屬性不算欄位，`[Computed]` 算欄位但不寫入。EF Core 已經有同名的表時不重複輸出。
- **SQL 還原（extractor）**，在原本的常數、插值、相加、區域變數、沒被賦值過的欄位之外：
  - repo 裡的方法只有一個 `return` 時，跟進去還原回傳值，參數換成呼叫端傳進來的值；還原不出來的參數在插值裡是佔位符。virtual、abstract、可以被覆寫的方法不跟。
  - 字串的擴充方法（第一個參數是 `string`、回傳 `string`）有好幾個 `return`、但每個都以接收者開頭（`return query;`、`$"{query} WHERE ..."`）時，SQL 是接收者的字串，後面有接東西就補一個佔位符。
  - `var (sql, parameters) = 方法()` 取 tuple 裡對應的那一格，方法要只有一個 `return`，而且回傳的是 tuple 寫法。
  - `string.Join` 的每一段都還原得出來時照樣接起來；對 `Select` 的結果做 `Join` 時，lambda 的樣板只取一份。
  - 區域變數在宣告之後只用 `+=` 接字串時，照順序全部接上；被 `=` 重新賦值過就還原不出來（9.96 改成分支裡的 `=` 多一個候選）。
  - 沒被賦值過的欄位改成看整個 repo 的原始檔：public、internal 的欄位也算，`readonly` 欄位在建構子裡被賦值過的不算。
  - SQL 是 `private` 方法的參數時，每個呼叫端各還原一次，記在送出 SQL 的那個方法上，證據是送出 SQL 的那一行。
  - 還原出來的 SQL 有佔位符，而且佔位符以外沒有 `FROM`、`JOIN`、`INTO`、`UPDATE` 時，看不出碰哪張表，照樣記成 `dynamic-sql`。

**為什麼**　驗證的 controlpanelapi 用 Dapper 手寫 SQL，表的清單只能從 SQL 拼出來。9.91 之後還剩三個缺口：`creative`、`layoutstyle`、`pixelid` 三張表各被畫成兩張；`[Table]` 的 DbModel 有 182 個不同表名，欄位資訊都沒用到；20 處 SQL 還原不出來。改完的數字（同一個 commit 重跑，base 和 head 相同）：

| 項目 | 改之前 | 改之後 |
|---|---|---|
| 資料庫存取（`db_access`） | 849 | 882 |
| `dynamic-sql` 斷點 | 20 | 3 |
| `schema` 的表 | 188（全是 `sql-only`） | 191（182 張 `entity-attribute`、9 張 `sql-only`） |
| 有欄位的表 | 182，只有名字沒有型別 | 191，其中 182 張有型別和主鍵 |
| 圖上的表節點 | 188 | 185 |
| 同一張表被分成兩張 | 3 組 | 0 |

表名併在 core 做：要看過整份快照的 SQL，才知道一個沒有前綴的名字有幾個候選，而 SQL 是 core 在解析；放在 core，每種 extractor 也都適用。不改 SQL 原文，是因為 viewer 和 `digua query` 會把 SQL 原樣給人看，改寫會讓人對不回程式。Contrib 的 SQL 照它真正送出的樣子組，`column_access` 和 `sql-only` 欄位才是實際讀寫的欄位，不會出現 EF Core 那種假欄位名。

**代價**

- 只有一個帶前綴的寫法時才併：兩個 schema 都有同名表時，沒有前綴的那個還是自己一張；如果程式其實連到的是預設 schema 裡另一張同名表，會被誤併。
- 擴充方法的「接收者開頭」規則只看 `return` 的寫法：方法裡先把參數改掉（`query = query.Trim()`）再回傳時認不出來，會當成原本的接收者。後面接上的條件看不到，`column_access` 少了那段 `WHERE` 的欄位。
- `Select` 的樣板只取一份，`UNION ALL` 接幾段看不出來。
- `+=` 全部接上代表「所有條件都成立」的那一種 SQL，表一定對，但不是任何一次實際送出的樣子。
- private 方法的參數只往上追一層；呼叫端自己也是拿參數傳進來時還原不出來（9.96 改成最多三層）。
- `[Table]` 的欄位清單是類別的屬性，不是資料庫的實際欄位；類別沒對到的欄位看不到。

**落點**　`crates/core/src/graph/table_aliases.rs` 的 `TableAliases`、`crates/core/src/trace/sql.rs` 的 `collect_table_aliases`、`parse_aliased_accesses`、`parse_aliased_column_usages`、`crates/core/src/trace.rs` 的 `create_code_graphs`、`crates/core/src/query/view_graph_index.rs` 的 `build_view_graph_index`、`crates/core/src/view.rs` 的 `compose_report_extensions`；`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/DapperContribAccess.cs`、`EntityTableAttributes.cs`、`EntityAttributeSchema.cs`、`SqlParameterValues.cs` 的 `ResolveParameter`、`SqlInvocations.cs` 的 `FollowReturn`、`ResolveReceiverPrefix`、`ResolveTupleElement`、`SqlJoinParts.cs`、`SqlLocalValues.cs`、`FieldWrites.cs`、`DbAccessCollector.cs` 的 `IsUsable`；`schemas/snapshot.schema.json` 的 `schema_table.source`；`viewer/src/view-data/details.ts` 的 `SchemaSourceKind`

## 9.96 SQL 還原成一組候選字串：條件運算子、分支賦值、集合、`StringBuilder`、建構子收下的 SQL

**決定**

- **候選字串**：C# extractor 還原 SQL 時改成給一組候選，最多 32 個，超過的截掉。每個候選各記一筆 `db_access`，證據都是送出 SQL 的那一行。快照格式和 core 都不用改，同一行本來就可能有好幾筆（9.95 的 private 方法參數）。有些分支還原得出來、有些不行時，還原得出來的照記，另外再記一個 `dynamic-sql` 斷點。
- **條件運算子和 `switch` 運算式**：每一邊都算。條件是 `true`、`false` 常數，或是呼叫端傳布林常數進來的參數（含預設值，也認 `!`）時，只取那一邊。`throw` 的那一邊不算。
- **區域變數的賦值**：照順序套上去。跟宣告寫在同一層的 `=` 直接換掉前面的值；寫在 `if`、迴圈、`switch` 裡的 `=` 多一個候選；`+=` 接在每個候選後面，跟 9.95 一樣全部接上。`null` 和 `string.Empty` 當成空字串，空白的候選不記。
- **集合**：`List<string>`、`HashSet<string>` 的初始值和每一次 `Add`（不管在不在 `if` 裡）照程式的順序全部放進去，`HashSet` 去掉重複，再經過 `Select`（lambda 的參數代入每個元素）、`OrderBy`、`Distinct`、`ToArray`、`ToList` 交給 `string.Join`。`Dictionary<string, string>` 用初始值和 `Add` 的內容查 `dict[key]`，key 還原不出來時取每一個值。集合傳給別的方法、`Remove`、重新賦值，或有其他沒列到的用法時，還原不出來。`Select` 的來源還原不出來時，跟以前一樣樣板只取一份。
- **`StringBuilder`**：區域變數建構時的字串，加上每一個 `Append`、`AppendLine`、`AppendFormat`（格式字串還原得出來時把 `{0}` 換成引數），照程式裡的位置接起來，連著呼叫（`sb.Append(a).Append(b)`）也算。除了這三種呼叫、`ToString()` 和讀 `Length` 之外還有別的用法（傳給別的方法、`Insert`、`Clear`、改 `Length`）時，還原不出來。
- **建構子收下的 SQL**：`readonly` 欄位和只有 `get` 的自動屬性，值是初始值加上每個建構子裡賦的值；建構子的參數再往每個 `new`、`base(...)`、`this(...)` 的地方追，每個地方各給一個候選。
- **參數往上追**：private 方法和建構子的參數沒有呼叫端代入時，往每個呼叫端追；呼叫端自己也是拿參數傳進來時再往上，最多三層。從某個呼叫端跟進去的方法（9.95 的「只有一個 `return`」）不往上追，參數就是那個呼叫端傳的值。
- 數字和字元常數（`(int)AdType.X`、`AppendFormat` 的 `10`）接在 SQL 中間時照字面寫，不再換成佔位符。

**為什麼**　9.95 之後 controlpanelapi 剩 3 個 `dynamic-sql`：`LayoutStylesFilterInput.BuildSqlWithFilter` 兩處（`SELECT` 由條件運算子挑，`JOIN` 和條件依 filter 加進 `List`、`HashSet`，再查 `Dictionary` 接起來），以及 `SqlAction.Sql`（16 個 `new SqlAction(sql, ...)` 傳進來的 `UPDATE`）。照 TypeScript extractor 的作法（9.25）改成候選字串之後，表都找得到，代價是有些候選是實際不會送出的組合。同一個 commit（5de4c38）重跑，base 和 head 相同：

| 項目 | 改之前 | 改之後 |
|---|---|---|
| `dynamic-sql` 斷點 | 3 | 0 |
| 資料庫存取（`db_access`） | 882 | 950 |
| 帶佔位符的 SQL | 88 | 82 |
| 方法連到表的線 | 1078 | 1099（多 21 條，沒有少） |
| 圖上的表節點 | 185 | 185 |
| `column_access` 用到的表 | 181 | 185 |

多出來的線：`BuildSqlWithFilter` 的兩個呼叫端各連到 `layoutstyle`、`stylegroup`、`creative`、`campaign`、`adtype`、`ui_stylegroup`、`video_layout_style`、`video` 八張表，`SqlAction.ExecuteAsync` 連到 `budgetgroup` 和 `ad_group`，另外 3 條是原本有佔位符、現在補上的 SQL。表節點數沒變，因為這些表都在別的 SQL 裡出現過。分析時間差不多，一次約 40 秒。

**代價**

- 不看 `if` 的條件：`Add`、`Append`、`+=` 全部接上，代表「所有條件都成立」的那一種 SQL。表一定齊，但不是任何一次實際送出的樣子；if 和 else 各加一段時，兩段會接在同一句裡。
- 候選彼此獨立組合：同一個條件決定的兩個變數（`tableName`、`fieldName` 都看 `typeof(T)`）會組出不存在的搭配，controlpanelapi 的一個遷移腳本因此記了 8 筆，實際只會送出其中 2 種。超過 32 個候選時後面的截掉，報告看不出少了什麼。
- 布林參數只認呼叫端直接傳的常數；條件要多算一步（`kind == "archive"`）時兩邊都算。
- 建構子收下的值不分物件：每個 `new` 傳的 SQL 都算在讀欄位的那個方法上（路徑清單會再縮小，9.151）。物件初始設定式（`new X { Sql = ... }`）和 `init` 屬性追不到。
- `Dictionary` 只認區域變數，`static readonly` 的 Dictionary 欄位還原不出來。
- 往上追最多三層，只走 private 方法和建構子；public 方法的參數還是記成 `dynamic-sql`。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/SqlValues.cs`、`SqlFrame.cs`、`SqlConditions.cs`、`SqlTextResolver.cs` 的 `ResolveConditional`、`ResolvePiece`、`SqlLocalValues.cs` 的 `Apply`、`SqlCollections.cs`、`SqlStringBuilders.cs`、`SqlConstructedMembers.cs`、`SqlParameterValues.cs`、`CallerIndex.cs` 的 `ListCallSites`、`DbAccessCollector.cs` 的 `AddAccess`

## 9.97 每個循環算出最少要拿掉哪幾處引用，循環裡的卡片寫出被幾個成員用到、用到幾個

**決定**　core 替每一層的每個循環算一組「拿掉就沒有環」的線，畫面和 agent 都講得出「拿掉這幾處就能解開」：

- **怎麼算**：循環裡的線照引用數加權，找引用數合計最少的一組（minimum-weight feedback arc set）。成員不超過 12 個時用位元 DP 比過所有排法，保證最少；一樣少時，線的條數少的優先（`exact: true`）。超過 12 個改用 Eades、Lin、Smyth 的貪婪排法：沒有出線的成員放最後、沒有入線的放最前，都沒有時挑「出去的引用數減進來的引用數」最大的放前面；每一步往回指的引用數不超過往前指的，所以合計不超過循環裡全部引用的一半。排完再把要拿掉的線從大到小一條條放回去，放回去不會成環的就不拿，剩下的每一條都非拿不可（`exact: false`）。
- **資料**：`DependencyLevel.cycle_breaks` 跟 `cycles` 同樣順序。每個 `CycleBreak` 有引用數合計 `references`、`exact` 和要拿掉的線 `edges`，引用數少的排前面。每條 `BreakEdge` 帶 `sites`：快照裡這些引用的 `evidence`（檔名、行號），加上關係種類和兩端的 symbol id，依檔名和行號排，最多 10 筆；`count` 比筆數多就是沒列完。實作和覆寫的兩端跟相依地圖的線同方向，由實作的一方指向被實作的一方。`ClassReference` 從 head 快照的邊找 `evidence`，`ScopedEdges` 記每條線是哪幾筆引用加起來的，只有要拿掉的線才回頭查位置。`digua query deps` 的回答多一個 `cycle_breaks`。
- **畫面**：相依矩陣裡要拿掉的格子加一圈 2px 問題粉虛線（違反分層的實心格子改用 `on-accent` 色的虛線），螢幕閱讀器多念「解開循環要拿掉這一格」；原生 tooltip 在引用數下面列出每一處的完整路徑、行號、關係和兩端的成員名稱。循環框本身不寫解法，標題照舊只有「循環 N：幾個單元互相用到」。
- **卡片**：循環裡的卡片下排先寫「被 N 個用到 · 用到 M 個」，再寫檔案數或類別數；N、M 是循環裡跟它有線的成員數。畫面在 `selectDependencyLevel` 照 `in_cycle` 的線數一跳的鄰居，不走圖。

**為什麼**　使用者在 IMS 前端的循環上看到 `model` 那張卡沒有任何線：`eform` 用到它 209 次、`insight` 84 次、`components` 47 次，它在循環裡只因為一處實作了 `eform` 的介面。9.90 把循環裡的線放進矩陣之後，卡片看起來像沒人用，要對著矩陣找才知道。卡片上寫出循環裡的進出數，就不會像孤兒；解開循環最省的做法才是使用者要決定的事，算在 core 裡，agent 跟畫面拿到同一個答案，畫面也不用自己走圖（`graphRules.test.ts`）。12 個成員的 DP 是 4096 個狀態，每個狀態算 144 次，一下就完；真實專案最大的循環是 `Ims.Core/Forms` 底下 14 個類別，走貪婪排法。位置直接用快照的 `evidence`，不另外存，兩支 extractor 都已經寫了；IMS 的 33402 條邊裡有 32788 條有位置。

循環框標題下面原本還有一行「拿掉 N 處引用可以解開：model → eform（tasks.ts:66）、…」，框頂因此從 72px 加到 92px，找路時標題的禁區也從 240×28 放大到 560×48。後來拿掉了：要拿掉的格子在矩陣裡已經有虛線框，tooltip 也列了位置，那一行講的是同一件事，卻把每個循環框撐高 20px，線還得繞開右邊那塊常常空著的禁區。框頂和禁區都改回原本的大小。

IMS 前端最上層六個資料夾的循環，算出來要拿掉 105 處引用：`model → eform` 1 處（`frontend/src/eform/productionRecord/model/tasks.ts:66`，`staffSuggestions` 實作 `CodeFieldRules.listSuggestions`）、`components → eform` 2、`platform → eform` 2、`platform → api` 6、`insight → api` 24、`eform → api` 70。也就是讓 `api` 排在最上面、不被其他資料夾用到；反過來讓 `api` 不用別人，要拿掉 397 處。

**代價**

- 最少的是「引用數」，不是「改動量」：一處實作和一處呼叫算一樣重，搬一個介面可能一次解掉好幾處，這裡看不出來。
- 超過 12 個成員不保證最少，只保證不超過一半、每條都拿不掉；畫面和 `exact` 會講。
- 一樣少的解法有好幾組時只給一組，給哪一組看成員的排序。
- 一筆引用只有快照記的那一行：實作記的是接上實作的那一行（TypeScript 是物件字面值指定的位置），不一定在兩端的檔案裡。快照沒記位置的引用不列，`count` 會比 `sites` 多。
- 卡片下排變長，檔案數常被截掉，要停在卡上看。
- 畫面上看不到整組要拿掉多少處，要一格一格停上去看；整組的合計要問 `digua query deps`。

**落點**　`crates/core/src/view/architecture/feedback_arc_set.rs` 的 `FeedbackArcSet`、`find_cheapest_order`、`compute_greedy_order`、`filter_needed_arcs`；`cycle_break.rs` 的 `CycleBreak::new`；`break_edge.rs` 的 `SITE_LIMIT`；`reference_site.rs`；`weighted_arc.rs`；`class_reference.rs` 的 `map_evidence`、`create_site`；`scoped_edges.rs` 的 `list_sites`；`dependency_map_builder.rs` 的 `LevelSources`、`list_cycle_breaks`；`dependency_level.rs` 的 `cycle_breaks`；`crates/core/src/query/dependency_answer.rs`；`schemas/view-data.schema.json` 的 `cycle_break`、`break_edge`、`reference_site`；`viewer/src/filter/dependency-level.ts` 的 `countCycleLinks`、`cycle-break-text.ts` 的 `listCutSiteLines`；`viewer/src/layout/cycle-matrix.ts` 的 `cut`；`viewer/src/composables/useDependencyText.ts` 的 `describeCellTitle`；`viewer/src/components/DependencyCycleMatrix.vue`、`DependencyUnitNode.vue`；`crates/core/tests/feedback_arc_set.rs`、`cycle_breaks.rs`

## 9.98 Windows 和 macOS 也能跑：PTY 換成 `portable-pty`，serve 的鎖檔放在資料夾旁邊

**決定**　`digua` 不再只顧 Linux，Windows 和 macOS 也要能跑 `digua serve` 和終端機面板。

- **PTY**：`pty-process` 換成 `portable-pty`，Unix 照樣是 openpty，Windows 是 ConPTY。`TerminalProcess` 包住 PTY 和程式，`TerminalSession` 不用知道是哪個平台。「程式結束」和「輸出讀完」各由一條執行緒等：等程式的那條在程式結束時關掉 PTY 的主控端，因為 ConPTY 要關掉，讀輸出的那條才讀得到結尾；兩件事都發生了才送 `exited`。Unix 停程式的方式不變（整個 process group 送 SIGHUP，程式本身送 SIGKILL），結束碼和訊號照舊從標準庫的 `ExitStatus` 讀；Windows 用 `TerminateProcess`，沒有訊號。
- **找程式**：在 PATH 上找 `claude`、`dotnet`、`node` 時，Windows 照 `PATHEXT` 補副檔名（`claude.cmd`、`dotnet.exe`），不看執行權限。`claude.exe`、`claude.cmd` 也算 `claude`，一樣加 `--plugin-dir`。
- **預設 shell**：Unix 看 `$SHELL`，沒有就 `/bin/sh`；Windows 看 `%COMSPEC%`，沒有就 `cmd.exe`。
- **使用者資料夾**：有設 `XDG_CONFIG_HOME`、`XDG_CACHE_HOME` 就用；沒設時 Linux 和 macOS 用 `~/.config`、`~/.cache`，Windows 用 `%APPDATA%`、`%LOCALAPPDATA%`。家目錄在 Windows 讀 `USERPROFILE`。
- **serve 登記**：鎖檔從 `serve/<pid>/lock` 搬到 `serve/<pid>.lock`，先建好、鎖住，才建 `<pid>/` 資料夾；不再先建暫存資料夾、再整個改名。`bin/digua` 在 Unix 是 symlink；Windows 是 `bin\digua.exe`，先試硬連結，不行就複製一份。
- **報告資料夾**：`--report` 只轉成絕對路徑，不再 `canonicalize`。
- **測試**：用 shell script 假裝 extractor 或終端機程式的整合測試（`crates/cli/tests/specs/` 裡開頭寫 `#![cfg(unix)]` 的檔）只在 Unix 跑。

**為什麼**　同事有人用 Windows、有人用 Mac，只給 Linux 版就得先裝 WSL。`portable-pty` 是 wezterm 的 PTY 套件，MIT，Unix 和 Windows 用同一組 trait，`TerminalSession` 只要寫一份；9.55 當時選 `pty-process`，是因為那時只編 Linux。

鎖檔搬出資料夾，是因為 Windows 不讓人改名裡面還有開著檔案的資料夾，「暫存資料夾鎖好再改名」那一步在 Windows 會失敗。改成鎖檔先存在、資料夾後建，別的 serve 清理時只要看到資料夾，它的鎖一定已經有人拿著，一樣不會誤刪建到一半的資料夾。

Windows 建 symlink 要開發人員模式或系統管理員權限，硬連結不用，同一個磁碟上也不多佔空間。不用 `.cmd` 轉接，是因為面板裡的 `claude` 在 Windows 用 Git Bash 跑指令，Git Bash 打 `digua` 找得到 `digua.exe`，找不到 `digua.cmd`。

`canonicalize` 在 Windows 回的是 `\\?\C:\…` 這種路徑，在 macOS 會把 `/var` 換成 `/private/var`，`digua context` 印出來的路徑就跟使用者給的不一樣。

**代價**　`portable-pty` 帶進 `nix`、`serial2`、`winapi`、`anyhow` 等相依，`cargo deny` 多幾個重複版本的警告（`bitflags`、`thiserror`）。等程式結束多用一條執行緒。Windows 停程式只停面板直接跑的那一支，它自己再開的子程式要等 ConPTY 關掉、收到關閉事件才結束。快取和執行檔不在同一個磁碟、做不了硬連結時，每次 serve 啟動都複製一份執行檔，約 10 MB。Windows 少跑五個整合測試檔。Windows 和 macOS 的實際行為只在 CI 上跑（9.99）；開發機上只確認過 `cargo clippy --target x86_64-pc-windows-gnu` 和 `--target aarch64-apple-darwin` 沒有警告。

**落點**　`crates/cli/src/terminal_process.rs` 的 `TerminalProcess`（`spawn`、`close_console`、`stop`）、`wait_child`、`send_stop_signals`；`terminal_session.rs` 的 `forward_output`、`record_child_exit`、`record_finished_exit`、`remove_process`；`program_search.rs` 的 `list_program_candidates`、`find_executable_on_path`、`is_executable`；`terminal_command.rs` 的 `is_claude`、`FALLBACK_SHELL`；`serve_command.rs` 的 `SHELL_VARIABLE`、`create_registration`；`user_dirs.rs` 的 `UserDirs::load`、`load_home`；`runner/extractor_runtime.rs` 的 `DOTNET_SYSTEM_FOLDERS`；`serve_record.rs` 的 `ServeRecord::lock_path`；`serve_registration.rs` 的 `ServeRegistration::create`、`place_executable`

## 9.99 release 編五個平台，附點兩下的啟動檔和一行安裝的腳本

**決定**　release 從只有 `digua-linux-x64.tar.gz` 改成五個平台各一個壓縮檔（第 7 章的表），加上 `SHA256SUMS` 和 `VERSION`。

- **怎麼編**：建置矩陣只寫在 `.github/workflows/package.yml` 一份，`release.yml` 和 `ci.yml` 都呼叫它。每個平台在自己的 GitHub runner 上原生編；只有 macOS Intel 是在 Apple Silicon 的 `macos-latest` 上加 `--target x86_64-apple-darwin` 編，因為 Apple 的工具鏈兩種架構都能連結。Linux 兩種都編 musl。編完先跑一次 `digua --version` 確認能動（macOS Intel 那份跳過）。
- **extractor 只編一次**：C# extractor 用 `dotnet publish` 編成依賴 framework 的可攜 DLL，TypeScript extractor 打包成一個 `.cjs`，兩個都在 Linux 上編好，傳給五個平台的打包步驟。
- **壓縮檔**：Windows 用 zip，其他用 tar.gz；沒有外層資料夾，裡面是 `digua`（或 `digua.exe`）、`extractor/`，加上那個平台點兩下的啟動檔。`digua.command`、`digua.desktop` 在 tar 裡是 755。
- **啟動檔**：都只做一件事：切到自己所在的資料夾，設 `DIGUA_LAUNCHER=1`，跑 `digua serve`。`digua.bat` 在 `digua` 出錯結束時 `pause`，讓錯誤留在畫面上；`digua.desktop` 用 `%k` 找到自己所在的資料夾。`DIGUA_LAUNCHER` 讓 `digua serve` 第一行先印「關掉這個視窗就會停止 digua」（9.100）。
- **安裝腳本**：`install.sh`（macOS、Linux）和 `install.ps1`（Windows）放在 repo 根目錄，從 `raw.githubusercontent.com` 的 main 讀。兩支都先下載壓縮檔和 `SHA256SUMS`、比對雜湊，才解到安裝資料夾旁邊的暫存資料夾，再整個換掉舊的，換失敗就搬回原本的。`install.sh` 在 `~/.local/bin` 放一個 symlink，PATH 上沒有時印出要加的那一行；`install.ps1` 把安裝資料夾加進使用者的 PATH。下載的網址可以用 `DIGUA_RELEASE_URL` 換掉。
- **CI**：`ci.yml` 多三個 job：呼叫 `package.yml` 把五個平台都編一次（不上傳）；在 `windows-latest`、`macos-latest` 跑 `cargo clippy -D warnings` 和 `cargo test --workspace`；在 Ubuntu 和 macOS 用 `file://` 的假 release 跑 `packaging/tests/test-install.sh`。

**為什麼**　同事的電腦 Windows、macOS、Linux 都有，原本要自己下載、解開、設 PATH，還要知道開瀏覽器。一行指令裝好、之後點兩下就開，是最少步驟的作法；不做桌面 app，因為畫面本來就在瀏覽器裡，再包一層只是多一套要維護的東西。

C# extractor 選依賴 framework，不選 self-contained：分析 C# 專案時，extractor 本來就要用本機的 .NET SDK build 被分析的專案、從 SDK 載入 Roslyn，用得到它的人一定已經裝了 .NET SDK。self-contained 要每個平台各編一份、每份多帶幾十 MB 的 runtime，換來的只是「沒裝 SDK 也啟動得了，但一 build 就失敗」。依賴 framework 的 DLL 不分平台，五個壓縮檔共用一份。

編在各平台自己的 runner 上，不在 Linux 上交叉編譯：macOS 要 Apple 的 SDK 才連結得起來，Windows 的 msvc 連結器也只在 Windows 上有；原生編的同時還能跑一次執行檔。矩陣只寫一份，CI 和 release 編出來的才會是同一個東西，壞掉時 PR 就看得到，不會等到發版才發現。

先比對 `SHA256SUMS` 才換掉舊的，是為了下載到一半或被改過的檔案不會蓋掉能用的版本。`VERSION` 另外放一個檔，`digua self-update --check` 不用下載整個壓縮檔就知道有沒有新版（9.102）。

**代價**　每次 push 和 PR 都要多跑五個平台的 release build，加上 Windows、macOS 的測試，CI 時間和 runner 用量都變多。macOS 版沒有簽章也沒有公證：從瀏覽器下載的壓縮檔會被 Gatekeeper 擋，要先 `xattr -dr com.apple.quarantine <資料夾>`；用 `install.sh` 下載的不會帶隔離標記。Windows 的 SmartScreen 也可能對沒簽章的 `digua.exe` 跳警告。`digua.desktop` 搬到選單資料夾後 `%k` 就指不到安裝資料夾，所以 `install.sh` 印的加入選單指令會把 `Exec` 改成絕對路徑。`install.ps1` 只在 Linux 的 PowerShell 7 上用假的 release 跑過，Windows PowerShell 5.1 的實際行為、五個平台的 runner、啟動檔點兩下的行為都要等 CI 和真的電腦才看得到。release-please 的 `version` 輸出也是第一次用。

**落點**　`.github/workflows/package.yml`（`extractors`、`build` 兩個 job）、`release.yml` 的 `package`、`publish`、`ci.yml` 的 `rust-platforms`、`package`、`install-script`；`packaging/launchers/digua.bat`、`digua.command`、`digua.desktop`，`packaging/.gitattributes`；`install.sh`、`install.ps1`；`packaging/tests/test-install.sh`；`README.md`、`README.zh-TW.md` 的「安裝」「啟動」「檢查與更新」

## 9.100 `digua serve` 自己打開瀏覽器，從啟動檔開的視窗先說關掉就停

**決定**　`digua serve` 開好 port、印出網址之後，直接叫系統打開瀏覽器：macOS 用 `open`，Windows 用 `cmd /c start`，其他用 `xdg-open`。以下情況不開：給了 `--no-open`；環境變數 `DIGUA_NO_OPEN` 有值；`CI` 有值；stdout 不是終端機（被別的程式接走、跑在背景）；Linux 這類要圖形環境的系統，`DISPLAY` 和 `WAYLAND_DISPLAY` 都沒有。port 開不起來時在打開之前就結束了，不會開一個連不上的頁面。打開失敗只在 stderr 印一行，請人自己打開網址，serve 照樣跑。

環境變數 `DIGUA_LAUNCHER` 有值時（點兩下的啟動檔會設，9.99），第一行先印「digua 正在執行，關掉這個視窗就會停止 digua。」，第二行才是網址；語言照終端機的 locale（9.78）。

**為什麼**　點兩下的人看到的是一個印著網址的黑視窗，不知道要自己開瀏覽器，也不知道這個視窗不能關。網址照舊印出來，是因為測試、`playwright` 和其他程式讀第一行網址；啟動檔才多印提示，不影響它們。stdout 不是終端機就不開，是因為那通常是別的程式在跑 `digua serve`，跳出瀏覽器只會干擾；CI 同理。Linux 沒有圖形環境時（SSH 進去的機器），`xdg-open` 可能在同一個終端機裡開文字瀏覽器，把 serve 的畫面蓋掉，所以先看有沒有 display。用系統內建的程式，不加套件：三個平台都有現成的指令，套件做的也是同一件事。

**代價**　WSL 裡沒有 WSLg 時沒有 `DISPLAY`，不會自動開，要自己點網址；有 WSLg 時 `xdg-open` 打開的是 Linux 那邊的瀏覽器（有裝的話），不是 Windows 的。不想要瀏覽器的人每次都要加 `--no-open` 或設 `DIGUA_NO_OPEN`。打開瀏覽器的那一步沒有自動測試，只測了「什麼時候開」的判斷；Windows 和 macOS 的實際行為要在真的電腦上看。

**落點**　`crates/cli/src/browser_launch.rs` 的 `BrowserLaunch`（`is_wanted`、`open`）、`list_opener`；`serve_command.rs` 的 `ServeCommand::run`、`open_browser`、`show_launcher_notice`、`LAUNCHER_VARIABLE`、`NEEDS_DISPLAY`；`crates/cli/tests/specs/open_report/icon_launch.rs` 的 `a_launcher_window_first_says_that_closing_it_stops_digua`

## 9.101 `digua doctor` 只列出這台電腦有什麼；缺了要用的東西，由分析一開始就停下來說

**決定**　`digua doctor` 列七樣東西，每樣第一行寫「名字：找到的版本或路徑」，找不到就寫「找不到」；第二行寫它拿來做什麼；找不到的再多一行怎麼裝。它不判斷過或不過，沒有「必要」「選用」的標記，也沒有最後一行總結；只要 doctor 自己跑得完，結束碼就是 0。`gh`、`glab` 不是分析 git repo 的必要條件，不列入 doctor，改由未來真的要列遠端 MR 或貼連結時再就近提示。

| 項目 | 怎麼找 | 「拿來做什麼」寫什麼 |
|---|---|---|
| git | 跑 `git --version` | 讀 repo、匯出每個版本 |
| .NET SDK | 用 9.70 的順序找到 dotnet，跑 `dotnet --list-sdks`，列最新的一版；只有 runtime、沒有 SDK 時算找不到 | 分析 C# 專案要用（8.0.100 以上） |
| Node.js | 用 9.70 的順序找到 node，跑 `node --version` | 分析 TypeScript、JavaScript 專案要用（20.0.0 以上） |
| 快取資料夾 | 建得出來、寫得進暫存檔 | 報告存在這裡 |
| port | `127.0.0.1` 上的 `--port`（預設 5310）綁得起來 | `digua serve` 在這裡開起始頁 |
| C#、TypeScript extractor | `ExtractorPaths::locate` 找到的檔案真的存在 | 讀哪一種專案、靠什麼執行 |

版本比門檻舊時照樣列出找到的版本，門檻寫在「拿來做什麼」那一行，自己對。怎麼裝照平台給：Windows 寫 `winget` 指令，macOS 寫 `brew` 指令，Linux 給官方安裝頁或套件管理員的指令；dotnet、node 另外提醒可以設 `DIGUA_DOTNET`、`DIGUA_NODE`。文字照終端機的 locale（9.78），中文的「名字：結果」用全形冒號。

起始頁打開時打 `GET /api/doctor`，拿同一份清單（不查 port，因為 serve 自己正占著）。環境狀態整合進左側 rail 底部的單一「分析環境」區塊，平常只列 `git`、`C#`、`TypeScript` 三行精簡版本狀態；點右上角「詳情」（有缺件時顯示「缺少 N 項」）才打開原生 `<dialog>` 彈窗，依「必要環境／語言支援」分組列出各項版本與路徑，只對缺少的項目展開用途說明與安裝指令。主工作區最上方不再另外擺一條 doctor。說明文字由伺服器照這次請求的語言（9.77 的 cookie）寫好，畫面換語言時重新要一次。

真的缺東西時，由分析本身擋下來。`run_analyze` 解析完 base 和 head 之後、匯出任何版本之前，先用 `git ls-tree` 列出兩個版本追蹤的檔案，判斷這個 repo 用到哪一種執行程式：有 `.csproj`（不算 `bin`、`obj`、`node_modules` 底下的）就要 .NET SDK；有 `package.json`、`tsconfig.json` 或 `jsconfig.json`（不算點開頭的資料夾和 `node_modules`、`dist`、`build`、`out`、`coverage`、`bin`、`obj`、`target` 底下的）就要 Node.js，規則跟兩個 extractor 自己找專案的規則對齊。接著對每個給了的 extractor：

- 執行程式找得到：照常跑。
- 找不到，而這個 repo 用得到：馬上失敗，訊息寫缺哪一個、為什麼要用、怎麼裝，例如：

  ```
  .NET SDK was not found, and this repo needs it: it has C# projects (src/Shop/Shop.csproj).
  Install .NET SDK: https://learn.microsoft.com/dotnet/core/install/linux; installed somewhere else, set DIGUA_DOTNET to the dotnet program.
  ```

  中文是「找不到 .NET SDK，這個 repo 需要它：裡面有 C# 專案（src/Shop/Shop.csproj）。」，下一行是「安裝 .NET SDK：…」。兩個都缺就兩段都列。
- 找不到，而這個 repo 用不到：那個 extractor 直接略過。
- 每個 extractor 都因為找不到執行程式而略過：還是失敗，每個缺的寫用途和怎麼裝。

找不到是因為 `DIGUA_DOTNET`、`DIGUA_NODE` 指到不存在的檔案（9.70）時，上面兩種訊息在怎麼裝的那一行後面再多一行，例如「DIGUA_DOTNET 設成 /opt/dotnet/dotnet，但那裡沒有這個檔案。」。

`digua analyze` 把訊息印在 stderr，結束碼 1；起始頁的分析在同一個地方失敗，訊息原樣顯示在失敗區塊。怎麼裝的那一行和 `digua doctor` 是同一個函式（`SetupItem::describe_hint`）寫的，兩邊一字不差。

**為什麼**　原本的 doctor 會說「缺少 4 項必要的東西」、結束碼 1，可是什麼算必要要看分析哪一種 repo：只做 TypeScript 的人永遠被 .NET SDK 判不及格，沒用 GitLab 的人每次都看到 glab 缺著。判斷「缺了會不會怎樣」最準的時機是真的要分析某個 repo 的時候，那時候知道 repo 裡有什麼。原本在那個時候反而只有一句「dotnet could not start, so …dll cannot run: No such file or directory」，而且是匯出完整個版本之後才出現。所以 doctor 退回「列出來」，判斷搬到分析開頭；起始頁的清單也跟著不再用紅框催人，收成一行，要看再展開。用 `git ls-tree` 而不是看工作目錄，是因為要分析的是指定的版本，而且它只列追蹤的檔案，不會掃到 `node_modules`；兩個版本都列，是因為只有 base 有的專案也要抽。repo 用不到的執行程式缺著就略過，原本起始頁一律把兩個找得到的 extractor 都交出去，只做 TypeScript 的人沒裝 .NET SDK 也會失敗。

**代價**　判斷用到哪一種執行程式的規則在 Rust（`runtime_need.rs`）和兩個 extractor 各有一份，extractor 改了找專案的規則要一起改。只看檔名：全是測試專案的 C# repo、或 `package.json` 只是拿來裝工具的 repo，也會被當成需要對應的執行程式。只擋「找不到」：版本太舊、dotnet 只有 runtime 沒有 SDK，還是要等 extractor 跑起來才會失敗。`DIGUA_DOTNET`、`DIGUA_NODE` 只檢查檔案在不在，不檢查能不能執行。doctor 不再用結束碼表示缺東西，原本拿結束碼判斷的腳本要改成看分析本身。版本門檻（8.0.100、20.0.0）寫在 `setup_item.rs`，跟第 2 章、`extractors/csharp/global.json` 是各自的一份，要一起改。每開一次起始頁、每換一次語言，伺服器都跑一輪 `git`、`dotnet`、`node`，要幾百毫秒；結果不快取。

**落點**　`crates/cli/src/doctor_command.rs` 的 `DoctorCommand`、`render_setup_report`；`setup_probe.rs` 的 `SetupProbe`（`run`、`inspect`）、`find_newest_sdk`、`describe_sdk`、`describe_program`；`setup_item.rs` 的 `SetupItem`（`describe_purpose`、`describe_hint`）、`MINIMUM_DOTNET_SDK`、`MINIMUM_NODE`；`setup_check.rs` 的 `SetupCheck`；`runtime_need.rs` 的 `RuntimeNeed`（`find`、`describe_missing`）、`select_extractors`、`add_broken_setting`；`analyze_arguments.rs` 的 `select_runnable_extractors`；`git.rs` 的 `list_tracked_paths`；`version_number.rs` 的 `VersionNumber`；`host_platform.rs` 的 `HostPlatform`；`start_session.rs` 的 `describe_setup`；`crates/cli/tests/specs/environment/setup_list.rs` 的 `the_start_page_lists_what_was_found_without_the_port_it_already_holds`，`crates/cli/tests/specs/run_analysis/unneeded_languages.rs` 的 `a_repo_without_csharp_projects_is_analyzed_when_dotnet_is_missing`，`crates/cli/tests/specs/run_analysis/missing_runtimes.rs` 的 `a_csharp_repo_fails_before_extracting_and_says_how_to_install_dotnet`；`crates/cli/tests/specs/run_analysis/missing_runtimes.rs` 的 `analyze_stops_before_extracting_when_a_csharp_repo_has_no_dotnet`；`viewer/src/start/setup-checks.ts` 的 `parseSetupChecks`、`extractShortVersion`、`splitFoundDetail`、`countMissingChecks`、`groupSetupChecks`、`buildEnvironmentRows`，`viewer/src/composables/useSetupChecks.ts`，`viewer/src/components/StartRuntimeStatus.vue`，`viewer/src/components/StartSetupPanel.vue`

## 9.102 `digua self-update` 換成最新版：先比對 SHA-256，舊檔改名留著，失敗就換回去

**決定**　新增 `digua self-update`：

1. 照這台電腦的系統和架構挑壓縮檔名（第 7 章的表），沒有對應的平台就失敗。網址預設是 GitHub release 的 `latest/download`，可以用 `DIGUA_RELEASE_URL` 換掉（測試用 `file://`）。
2. 下載 `VERSION`，跟編進執行檔的版本比；不比較新就說已經是最新版。`--check` 只說有沒有新版，什麼都不換。
3. 安裝資料夾是這支執行檔（解開 symlink 之後）所在的資料夾，旁邊要有 `extractor/`；沒有就不動，叫人用安裝腳本裝，避免把 `target/debug` 這類開發用的資料夾換掉。
4. 在安裝資料夾裡開一個 `.digua-update-` 開頭的暫存資料夾，下載壓縮檔和 `SHA256SUMS`，比對 SHA-256，用系統的 `tar -xf` 解開（Windows 10 以後內建的 `tar` 也解得開 zip），確認裡面有 `digua`（Windows 是 `digua.exe`），Unix 補上執行權限。
5. 解開的每一項逐一換進安裝資料夾：同名的舊檔或舊資料夾先改名成 `<名字>.old-digua`，再把新的搬進來；任何一步失敗，搬進來的刪掉、改名的換回去。全部換好才刪 `.old-digua`；刪不掉的（Windows 上正在跑的 `digua.exe`）留著，下次 `self-update` 開始時清。
6. 印「digua 舊版 → 新版（安裝資料夾）」，提醒重新開 `digua serve`。

下載交給 `curl`，SHA-256 用 `sha2`。

**為什麼**　同事裝好之後，最容易一直停在舊版；重跑安裝腳本也行，但要記得那一行。`self-update` 跟安裝腳本做的是同一件事、同一組檔案（9.99），驗證的規則也一樣：先比對雜湊，沒問題才換。

全部檔案都在同一個資料夾裡改名，同一個檔案系統上的改名是原子的；Windows 不准刪除或覆蓋正在執行的 `digua.exe`，但准改名，所以「舊的改名、新的搬進來」在三個平台都能用，正在跑的那支 `digua` 不受影響，下次啟動才是新版。暫存資料夾開在安裝資料夾裡，就是為了讓最後一步是改名、不是跨磁碟複製。

下載用系統的 `curl`，不用 Rust 的 HTTP 套件：HTTPS 要 TLS，常見的 `rustls` 帶著要 C 編譯器的 `ring`，違反第 2 章「相依套件不能帶 C 程式碼」；Windows 10 以後、macOS、大多數 Linux 都內建 `curl`，安裝腳本本來也要它。解壓縮也用系統的 `tar`，理由一樣，還省掉 zip 的套件。`sha2` 是 RustCrypto 的純 Rust 套件，跟 `tungstenite` 用的 `sha1` 同一套。

**代價**　沒有 `curl` 或 `tar` 的機器更新不了（錯誤訊息會說是哪一個）。不檢查簽章，只信 GitHub release 上的 `SHA256SUMS`：release 本身被換掉就擋不住。逐項替換在兩項之間被中斷（例如斷電），會留下一半新一半舊，要重跑一次或重新安裝。壓縮檔裡沒有、安裝資料夾裡有的舊檔案不會刪。Windows 上別的 `digua` 正開著 `extractor/` 裡的檔案時，改名會失敗，整次換回去，訊息叫人關掉 digua 再試。實際的 GitHub 網址、Windows 的改名和 zip 解壓都還沒在真的環境跑過；整合測試只在 Unix 上用 `file://` 的假 release 跑。

**落點**　`crates/cli/src/self_update_command.rs` 的 `SelfUpdateCommand`、`locate_install_folder`、`load_latest_version`、`replace_install`、`extract_archive`、`ensure_executable_inside`；`release_asset.rs` 的 `ReleaseAsset`（`locate`、`fetch`）、`find_archive_name`；`checksum_list.rs` 的 `ChecksumList`（`ensure_matches`）、`compute_sha256`；`install_swap.rs` 的 `InstallSwap`（`apply`、`remove_leftovers`）；`crates/cli/tests/specs/self_update/`

## 9.103 展開之後外面的單元收成兩條和卡上的標籤，單元多的一層預設畫成矩陣，順序由 core 排

> 單元改照真的資料夾分之後（9.105），超過 15 個單元的層從 45% 降到 25%，但檔案平鋪的大層還在，矩陣和門檻都留著。下面 `guideRoller` 的 94 個檔案現在分在 6 個資料夾卡裡。

> 卡上的小標籤改成卡片下緣的純文字名字，長條和卡片的順序改成照連到幾張卡排，長條的項目改成點一下標出卡片、旁邊一顆箭頭打開，見 9.106。

**決定**　最上層照舊（9.87–9.90）。點進任何一層之後改成這樣：

- **外面不畫成線**：一端在這一層外面的線（外面的單元、資料庫、外部服務，跨區的也一樣）不畫成線，外面的東西也不畫成卡。上面一條「用到這一層的」、下面一條「這一層用到的」列出它們，每一項後面的數字是連到這一層的幾個單元，停在上面看引用數合計。每張卡下面多兩排小標籤，向上箭頭是外面用到它的、向下箭頭是它用到的外面單元，停在標籤上看那條線的引用數。停在長條的一項上，它連到的卡和那些卡上的同名標籤變亮；停在卡上，長條裡跟它有關的項目變亮；Tab 移過去也一樣。只有兩端都在這一層的線照舊畫。
- **單元多的一層畫成矩陣**：一層超過 15 個單元（`MATRIX_UNIT_THRESHOLD`）時預設畫成相依矩陣，路徑面板上有「圖／矩陣」切換，每一層各自記。列是用到的一方、欄是被用到的一方；外面用到這一層的接在列的最後，這一層用到的外面單元、資料庫接在欄的最後，用虛線隔開、用字母編號。格子寫引用數；循環裡的格子用問題粉、解開循環要拿掉的再加虛線框、違反分層用實心粉。點列頭、欄號跟點卡片一樣往下一層或開局部圖，點格子在右下角看兩端、各種引用和要拿掉的引用位置。格子可以用 Tab 進去、方向鍵在有線的格子之間移動。表頭黏在上面和左邊，整張表在畫布裡捲動，所以 550 個單元的一層也能用。
- **順序由 core 給**：每一層的 `RankedUnit.order` 是矩陣裡的位置：先分區，再照 `rank` 由上往下，同一個循環排在一起；循環裡拿掉 9.97 算出的 `cycle_breaks` 的線，照剩下的線排成用到的在前面。所以一般的線都落在對角線右上方，落在左下方的（`DependencyEdge.upward`）剛好就是解開循環要拿掉的那幾條。畫面只照 `order` 排，循環矩陣（9.90）和循環裡的卡片也改照這個順序擺，粉色虛線框的格子都在對角線左下方。`graphRules.test.ts` 多一條：相依地圖的上下順序只能讀 core 給的 `rank`、`order`，畫面不能自己排。
- **矩陣的名字**：一層裡一半以上的名字用同一段開頭（不分大小寫，切在駝峰、`.`、`/`、`_`、`-` 的邊界上，至少 3 個字、至少 3 個名字）時，列頭拿掉這段，寫在說明列「共同前綴：guideRoller」；拿掉後剩不到 3 個字的留整個名字。副檔名用淡色小一號字放在後面。列頭寬度照最長的名字算，有上限，超過的在單字邊界折成兩行（`BreakableText` 的 `<wbr>`），不從字中間切。欄頭只寫編號。停在格子、列頭、欄號上時，表上面的說明列寫出完整的名字和引用數（「第 3 列 NewPage.tsx 用到第 G 欄 lib：1 處引用」），`title` 也留著。循環矩陣一樣。說明列裡跟著滑鼠換的這一段後來拿掉了，見 9.104。
- **網址**：畫法寫在 `matrix`（`1` 是矩陣、`0` 是圖），只有跟那一層的預設不同時才寫；換一層就回到那一層的預設。切換算一步瀏覽器歷史。

**為什麼**　使用者說第一層很好用，已經拿它修了真的專案的相依；但點進去就看不懂。IMS 前端的 `eform` 底下有 6 個資料夾，這一層 61 條線裡 52 條連到外面九個單元（上面的 `api`、`components`、`insight`、`model`、`platform`，下面的 `hooks`、`i18n`、`lib`、`Ims.Api`），每張卡各自拉一條線到每個外面的單元，整張圖是一團麵。改成標籤之後這一層只畫 9 條線，外面的關係一樣都看得到：每張卡寫著它碰到哪些外面的單元，長條寫著每個外面的單元碰到幾張卡。使用者不接受把線藏起來（9.89），所以不是收起來，而是換一種畫法，數字停一下就有。

`eform/guideRoller` 有 94 個檔案、301 條線，不管怎麼排都畫不成看得懂的圖。矩陣一格就是一條線，誰用到誰、用了幾次一眼看得到，數量也不會讓版面爆掉。門檻取 15：卡片一列最多 6 張，15 張已經是每一層折兩三行，線開始在折行之間穿來穿去；畫布在 100% 縮放時也差不多只放得下三列卡片。IMS 報告點得進去的 87 層裡，48 層不超過 15 個單元，照舊畫成圖；另外 39 層從 17 到 550 個單元，都是 `guideRoller` 這種大資料夾，畫成圖本來就看不懂。

順序交給 core，是因為「上層在前、一般的線在對角線一側」要靠 `rank`，循環裡怎麼排又要跟 9.97 的解法一致，畫面自己排會跟 `digua query deps` 對不上，也會變成在畫面走圖。拿掉解開循環的線再排，左下方的格子就正好是「要拿掉的那幾條」，矩陣自己就把建議畫出來了；IMS 報告裡 42 條 `upward` 的線跟 42 條 `cycle_breaks` 的線一模一樣。

列頭原本截斷、停上去才看全名，使用者覺得醜：`guideRoller` 底下大部分檔名都是 `guideRoller…`、`GuideRoller…` 開頭，截斷後只剩一樣的前綴。拿掉共同前綴之後剩下的才是分得出來的部分；寫在說明列，就不會誤會成檔名本來就這樣。

**代價**

- 外面的單元在展開的一層裡不再是卡，看不到它的分層標籤和檔案數，要回上一層看；外面單元到外面單元的關係這一層本來就沒有。
- 一層裡的卡一樣高，標籤多的那張決定高度，標籤少的卡下面會空一塊。標籤寬度是估的（跟 `card-width.ts` 同一套），字型差很多時可能多折一行或少折一行。
- 浮在左上角的路徑面板可能蓋住上面那條長條的開頭，要拖一下畫布。
- 從矩陣切回圖，單元很多的一層一樣慢（`guideRoller` 要幾秒），也一樣難看；切換留著是讓人自己選。
- 外面的欄、列用字母編號，跟裡面的數字分開；字母在列和欄各自編，`A` 列和 `A` 欄不是同一個單元。
- 共同前綴只認開頭；`useGuideRoller…`、`createGuideRoller…` 這種中間才有的不拿掉。一半以上才拿，所以少數名字共用的開頭還是會重複出現。
- `order` 是新欄位，舊報告沒有時畫面照 `units` 的順序排，循環裡的格子不一定在左下方。

**落點**　`crates/core/src/view/architecture/level_order.rs` 的 `LevelOrder`（`new`、`mark_units`、`mark_upward`、`sort_cycle_members`）；`ranked_unit.rs` 的 `order`；`dependency_edge.rs` 的 `upward`；`dependency_map_builder.rs` 的 `build_level`；`schemas/view-data.schema.json`；`crates/core/tests/specs/cycles/unit_order.rs`、`crates/core/tests/specs/cycles/cycle_grouping.rs`；`viewer/src/filter/dependency-boundary.ts` 的 `splitDependencyBoundary`，`dependency-level.ts` 的 `MATRIX_UNIT_THRESHOLD`、`selectDefaultLayout`；`viewer/src/layout/bounded-canvas.ts` 的 `splitBoundedLevel`、`placeBoundedNodes`，`boundary-layout.ts` 的 `measureStripHeight`，`dependency-matrix.ts` 的 `buildDependencyMatrix`、`findNextCell`、`formatOutsideLabel`，`matrix-names.ts` 的 `findCommonPrefix`、`shortenMatrixName`、`placeMatrixNames`，`cycle-matrix.ts` 的 `measureMatrixSize`，`dependency-canvas.ts` 的 `sortSegment`；`viewer/src/place/place.ts` 的 `ArchitecturePlace.layout`、`selectScopeLayout`，`place-route.ts` 的 `LAYOUT_KEY`，`place-rules.ts` 的 `denseScopes`；`viewer/src/components/DependencyCanvas.vue`、`DependencyTrail.vue`、`DependencyBoundaryStrip.vue`、`DependencyMatrixView.vue`、`DependencyMatrixDetail.vue`、`MatrixRowName.vue`、`DependencyCycleMatrix.vue`；`viewer/src/composables/useDependencyText.ts`；`viewer/src/test/graphRules.test.ts`；測試 `viewer/src/layout/dependency-matrix.test.ts`、`matrix-names.test.ts`、`viewer/src/place/place.test.ts`、`viewer/e2e/architecture.e2e.ts`

## 9.104 跟同一層其他單元沒有線的單元收在分區旁邊；矩陣上面不再跟著滑鼠寫全名

**決定**

- **`isolated` 改成「同一層裡沒有線連到別的單元」**：core 算 `RankedUnit.isolated` 時只看兩端都是這一層單元的線。只連到這一層外面的單元、資料庫、外部服務，或完全沒有線，都算 `isolated`。原本的「沒有任何線碰到」是它的一部分，所以不另開欄位，沿用同一個名字；`digua query deps` 的 `isolated` 也跟著變。
- **畫面收在分區旁邊的一格**：每一層的圖（最上層也一樣）上，`isolated` 的卡不排進上下層，排版和線的走法都不算它們，改放在分區框裡的一格虛線框，框上寫「跟這一層其他單元沒有直接相連」，停在框名上有說明。後端放右邊、前端放左邊，跟循環矩陣一樣放在離另一區遠的那側；一欄最多疊 6 張，多的往旁邊再開一欄，照 core 的 `order` 排。卡片照常能點、照常有外面標籤，停在長條上照常變亮。一層全部都是 `isolated` 時沒有東西可以靠，照一般的排法排，不另外收一格。卡片不再退成 `surface` 底，也不再寫「這一層沒有線」，框名已經講了。矩陣照 `order` 排，不受影響。
- **畫面不自己算**：哪些單元沒有相連只讀 core 的 `isolated`。`graphRules.test.ts` 多一條：`isolated` 只能照抄 core 給的值，不能從線算。
- **矩陣上面的說明列**：一層的相依矩陣和循環矩陣上面，停在格子、列頭、欄號時跟著換的完整名字拿掉了，只留「列用到欄」和「共同前綴：…」。列和欄照樣變亮，`title`、格子的 `aria-label`、點格子開的引用細節都留著。循環矩陣的說明列從三行高縮成兩行高。

**為什麼**　IMS 後端 `Ims.Core` 這一層，`Auth`、`FormTypes`、`Health`、`Staff` 只被 `Ims.Api`、`Ims.Infrastructure`、`Ims.Service` 用到，跟這一層其他 10 個 namespace 一條線都沒有，卻跟有線的卡排在同一列，線只好繞過它們，看起來像它們也在上下層的關係裡。舊的 `isolated` 只認「完全沒有線」；展開之後連到外面的線變成卡上的標籤（9.103），這些卡在畫面上已經沒有線，core 卻沒有這樣標。改由 core 判斷，`digua query deps` 和畫面才講同一件事。舊的意思只是新意思的特例，分成兩個欄位只會讓人搞不清楚該看哪個。放在旁邊而不是最下面，是因為最下面那一列正好是線最後進去的地方。IMS 報告畫成圖的 49 層（最上層加 48 層展開的）裡，38 層有 `isolated` 的單元，其中 21 層還有其他相連的單元，會多出旁邊那一格。

說明列跟著滑鼠換字，使用者覺得一直跳、很干擾。停在格子上本來就有 `title`，列和欄也會變亮，看得出是哪兩個。

**代價**

- 最上層一個單元如果只連到資料庫或外部服務，也會收進旁邊那一格，它到外部群組的線從那一格拉下去，比原本長。IMS 報告目前沒有這種單元。
- 舊報告的 `isolated` 還是舊的意思，只連到外面單元的卡照樣排在上下層裡。
- 只有一區的層（展開之後都是）也照「前端放左邊」：前端的層那一格在左邊。
- 不跟著滑鼠寫全名之後，列頭被縮短的名字（拿掉共同前綴、折兩行）要停一下等 `title` 才看得到全名。

**落點**　`crates/core/src/view/architecture/dependency_map_builder.rs` 的 `mark_isolated`、`is_level_link`；`ranked_unit.rs` 的 `isolated`；`crates/core/src/query/level_unit_answer.rs`；`schemas/view-data.schema.json`；`docs/agent-guide.md`；`crates/core/tests/specs/dependency_map/isolated_units.rs` 的 `unit_linked_only_to_units_outside_its_level_is_isolated`、`unit_linked_only_to_a_database_on_the_top_level_is_isolated`；`viewer/src/layout/dependency-canvas.ts` 的 `placeColumnLines`、`placeRankedLines`、`placeShelf`、`addShelf`，`dependency-edges.ts` 的 `FRAME_KINDS`，`cycle-matrix.ts` 的 `MATRIX_CAPTION`；`viewer/src/components/DependencyCanvas.vue`、`DependencyFrameNode.vue`、`DependencyUnitNode.vue`、`DependencyCycleMatrix.vue`、`DependencyMatrixView.vue`；`viewer/src/test/graphRules.test.ts`；測試 `viewer/src/specs/cycles/dependency-canvas.test.ts`、`viewer/src/specs/dependency-map/dependency-canvas.test.ts`、`viewer/e2e/architecture.e2e.ts`

## 9.105 相依地圖照真的資料夾一路往下分，循環藏在哪一層由 core 標在卡上；extension 區塊算在包住它的 static class

> 取代 9.81「單元分三層」那一條（第一層照舊）；9.103 的「單元多的一層畫成矩陣」留著，門檻不變。

**決定**

- **照真的資料夾分，多深都可以**：最上層照舊（C# 專案、前端 `src` 底下第一層資料夾或套件）。往下每一層列出這個資料夾直接底下的子資料夾，以及直接放在這個資料夾裡的類別（前端是檔案），一直到最深的檔案為止。前端照檔案路徑；後端照型別宣告所在檔案、相對專案資料夾的路徑，不看 namespace。找不到檔案位置的型別（source generator 產生的、舊快照裡沒有成員的）才退回照 namespace 一段一段分，那種單元的 `kind` 是 `namespace`。同一個 id 只要有一個型別是照資料夾分進來的，就算 `folder`。
- **只有一個子資料夾的一串併成一步**：一個資料夾裡沒有直接放的類別、只有一個子資料夾時，跟子資料夾併成一張卡，名稱寫 `Schema/Fields`，id 照樣是完整路徑（`backend:Ims.Core/Forms/Schema/Fields`），所以網址裡的數字（9.94）和 `report` 記號照舊從 id 編。專案或套件底下、前端 `src` 底下的第一層資料夾不併，宣告的分層（9.81）照名字對，併了就對不到。
- **C# extractor 交出每個型別宣告的位置**：快照多一個 `type_declarations`，每個具名型別一筆（class、record、struct、interface、enum、delegate，巢狀型別也算）：`id` 是 `cs:組件名:T:型別`、`kind`、`name`、`location`。partial 型別取路徑排最前面的那一份。core 用它決定卡片的 `path`，沒有成員的 record、介面也有位置；IMS 後端 1,536 個型別裡只有 HotChocolate 產生的 1 個 class 找不到位置；top-level 的 `Program` 沒有型別宣告，照 `Main` 的位置分。
- **extension 區塊不露出編譯器的名字**：C# 14 的 `extension(FieldDefinition) { … }` 在 Roslyn 裡是沒有名字的型別，documentation id 寫成 `<G>$B2AB…`。extractor 把成員的 symbol 名稱寫成 `AbnormalJudge.extension(FieldDefinition).AsksRule`，接收型別照原始碼的寫法；core 把 `<G>$…` 這一段拿掉，成員算在包住它的 static class 卡上，成員名是 `extension(FieldDefinition).AsksRule`。相依地圖、搜尋、局部圖（`CardIdentity`、`format_member_name`）、`digua query` 都用這個名字；symbol id 不改，跨版本照樣對得起來。extension 區塊本身不另外寫一筆型別宣告。
- **卡上寫裝了什麼**：非類別的單元多一個 `kinds`，數底下各種類別卡的張數。C# 照型別宣告；前端檔案有元件算 `component`，沒有元件但有 `use` 加大寫字母開頭的函式算 `hook`，再來是 GraphQL 文件 `operation`、其他函式 `function`；認不出的不算。畫面在展開的一層裡，資料夾卡的檔案數下面寫一行「10 component · 8 hook · 1 function」，名稱後面加 `/`。最上層的卡不變。
- **循環藏在哪由 core 標**：非類別的單元多一個 `nested_cycles`：展開它之後，它那一層和底下每一層合計有幾個循環。core 建好每一層之後，把每一層的循環數加到那一層的單元和它所有的祖先上。展開的一層裡，有這個數字的卡上排多一個問題粉的「內部有循環 N」。同一層兄弟之間的循環照 9.90、9.97 畫成循環框和矩陣，跟最上層一樣。`graphRules.test.ts` 多一條：畫面不能把各層的 `cycles` 加起來，只能讀 `nested_cycles`。
- **矩陣留著**：照資料夾分之後大部分的層都變小了，但檔案平鋪在同一個資料夾的大層還在，所以 `MATRIX_UNIT_THRESHOLD`（15）和「圖／矩陣」切換照舊。

**為什麼**　使用者點進 `eform/guideRoller` 看到 94 個檔案攤成一層，問「這一層裡有沒有循環、循環在哪」。檔案其實分在 6 個資料夾裡（`sections` 37、`model` 21、`pages` 19、`paper` 9、`formService` 6、`hooks` 2），資料夾之間只有 11 條線、沒有循環；舊的三層把這個結構丟掉了，只好用矩陣硬看 94×94。後端也一樣：`Ims.Core/Forms` 是一個 namespace，硬碟上卻分成 `FormInstanceAggregate`、`Schema`、`Flow`、`Actions` 這些資料夾，照資料夾分之後這一層是 12 張卡，`FormInstanceAggregate`、`Flow`、`Schema` 三個資料夾互相用到：`FormInstanceAggregate → Schema` 113 筆引用，反方向 `Schema → FormInstanceAggregate` 只有 9 筆、`Flow → FormInstanceAggregate` 9 筆，是 9.97 建議拿掉的那兩格。資料夾是寫程式的人自己畫的邊界，照它分，一層的大小自然跟人腦裡的範圍差不多。

照檔案位置而不是 namespace，是因為 C# 專案常常一個 namespace 底下分好幾個資料夾，namespace 只剩一層，看不出結構。舊快照裡卡片的 `path` 取第一個成員的位置，146 個 `Forms` 型別裡 37 個沒有成員（只有屬性的 record、介面、extension 區塊），找不到位置，所以要 extractor 交出型別宣告。單一子資料夾併成一步，是因為 `a` 裡只有 `b` 時，點進 `a` 只看到一張 `b` 卡，多點一下什麼也沒學到。

循環數交給 core，是因為從上一層要知道「底下有沒有循環」就得把整棵樹每一層都算過；畫面自己做等於在畫面走圖，`digua query deps` 也會跟畫面對不上。agent 也一樣，從最上層沿著有 `nested_cycles` 的單元往下查就找得到循環，不用每層都展開。

IMS 報告展開的層數從 87 層變成 366 層；超過 15 個單元的從 39 層（45%，最大 550）變成 91 層（25%，最大 221 的 `components/common`）。分布：

| 單元數 | 之前 | 之後 |
|---|---|---|
| 1–6 | 34 | 210 |
| 7–15 | 14 | 65 |
| 16–30 | 8 | 50 |
| 31–60 | 9 | 26 |
| 61 以上 | 22 | 15 |

大層還在（`insight/productionRecord/sections` 145 個檔案、`eform/productionRecord/paper` 120 個），所以矩陣留著。

**代價**

- 層數變多，深的資料夾要多點幾下才到檔案；單一子資料夾的併法只省掉「只有一個資料夾」的那幾層。
- 第一層資料夾不併：`src/solo/inner/` 這種會多一層只有一張卡的。
- 後端照檔案位置之後，namespace 跟資料夾對不上的專案，卡片名字跟 `using` 寫的不一樣。退回照 namespace 分的型別跟照資料夾分的型別可能落在同名的不同單元。
- `type_declarations` 讓 C# 快照變大（IMS 約 1,500 筆）；舊快照沒有這個欄位時照成員位置，沒有成員的型別退回 namespace。
- 種類是看宣告和名字猜的：前端一個檔案同時有元件和 hook 只算 `component`；`use` 開頭但不是 hook 的函式也算 `hook`。舊快照的 C# 型別沒有種類，那一行就不寫。
- extension 區塊的成員併進 static class 卡之後，同一張卡上分不出哪幾個成員屬於哪個 extension 區塊，只能看成員名前面的 `extension(…)`。舊 extractor 的快照裡 symbol 名稱是 `.AsksRule`，成員名退回只寫 `AsksRule`。
- 「內部有循環」只出現在展開的一層；最上層的卡不變，要點進去才看到。

**落點**　`crates/core/src/view/architecture/unit_tree.rs` 的 `UnitTree`（`place_class`、`list_folder_steps`、`list_backend_folders`、`find_file_folders`、`split_inner_namespace`、`add_nested_cycles`、`count_class`），`folder_index.rs` 的 `FolderIndex`（`is_pass_through`），`dependency_unit.rs` 的 `kinds`、`nested_cycles`，`dependency_map_builder.rs` 的 `count_nested_cycles`，`class_kind.rs` 的 `ClassKind`，`system_class.rs` 的 `kind`，`system_graph.rs` 的 `declarations_by_class_key`、`map_declarations`，`system_map_builder.rs` 的 `create_class_draft`、`classify_file_symbol`、`select_file_kind`，`member_placement.rs` 的 `locate_csharp_member`；`crates/core/src/view/extension_block.rs` 的 `strip_extension_block`、`remove_extension_segments`、`find_extension_member`，`card_identity.rs` 的 `resolve_csharp_card`，`member_names.rs`；`crates/core/src/schema/type_declaration.rs`、`type_declaration_kind.rs`，`snapshot.rs` 的 `type_declarations`，`merge.rs`；`crates/core/src/query/dependency_lookup.rs`；`schemas/snapshot.schema.json`、`schemas/view-data.schema.json`；`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/TypeDeclarations.cs`（`CollectDeclaration`、`DescribeOwner`），`CompilationWalker.cs`，`Snapshot/TypeDeclarationEntry.cs`、`TypeDeclarationKind.cs`、`SnapshotBuilder.cs` 的 `AddTypeDeclaration`；`fixtures/csharp/call-graph/Shop/Pricing/Extensions/PriceRuleExtensions.cs`；`viewer/src/filter/unit-facts.ts`（`describeKindSummary`、`formatUnitName`、`hasUnitFacts`），`viewer/src/layout/bounded-canvas.ts` 的 `UNIT_FACTS_LINE`，`viewer/src/components/DependencyUnitNode.vue`、`DependencyCanvas.vue`、`dependency-node.css`；`viewer/src/test/graphRules.test.ts`；`docs/agent-guide.md`；測試 `crates/core/tests/specs/dependency_map/backend_folders.rs`、`crates/core/tests/specs/dependency_map/frontend_folders.rs`、`crates/core/tests/specs/dependency_map/extension_owners.rs`、`crates/core/tests/specs/cycles/nested_cycles.rs`、`extractors/csharp/tests/Digua.Extractor.CSharp.Tests/Specs/DependencyMap/DeclarationPlaces.cs`、`extractors/csharp/tests/Digua.Extractor.CSharp.Tests/Specs/DependencyMap/ExtensionTypes.cs`、`viewer/src/filter/unit-facts.test.ts`、`viewer/e2e/architecture.e2e.ts`

## 9.106 卡上外面的名字改成純文字，照長條的順序排，放不下的收成「還有 N 個」

**決定**　點進去的一層（9.103）：

- **純文字，順序固定**：每張卡下排後面隔一條細線，寫「↑ Api　Service　Infrastructure」（外面用到它的）和「↓ …」（它用到的外面單元），不再是一個個有框的標籤。名字一律寫出來，不寫「除了 X 都有」。名字的順序整層固定，跟長條一樣：先照連到這一層幾張卡由多到少，一樣多再照名字（不分大小寫）。所以同一組外面單元在每張卡上排出一樣的樣子，看得出哪幾張卡不一樣。長條原本先分區再照名字、資料庫和外部服務排最後，現在也改成這個順序；矩陣外面的列和欄跟著長條，字母編號也跟著換。
- **共同開頭只寫一次**：外面的名字一半以上用同一段開頭時，沿用矩陣的規則（9.103 的 `findCommonPrefix`、`shortenMatrixName`）在卡上拿掉，第一條長條的說明寫「卡上的名字省略開頭的 Ims.」。拿掉後剩不到 3 個字的留全名，不會整個名字都拿掉。長條本身寫全名。
- **放不下的收起來**：一個方向最多兩行，放不下時寫到放得下的地方，後面接一顆按鈕「還有 3 個」。點下去（或 Enter、空白鍵）這張卡往下長出全部名字，最後多一行「收起」。只有那張卡變，疊在下面的東西上面，整層不重排，線也不動。一層的卡高照收起來的樣子算，所以一張名字特別多的卡不會讓每張卡都變高。卡片多了資料夾的種類行（9.105）時，名字從種類行下面開始。名字不截斷，真的比一行還長就在字裡折行。
- **不靠滑鼠停**：長條的項目分成兩顆按鈕：名字那顆點一下標出它連到的卡和卡上的同名名字，再點一次取消；右邊的箭頭打開那個單元或資料表結構。停在上面或 Tab 移過去照樣會暫時標出。數字的意思直接寫在長條標題後面，不放在 `title`。違反分層的名字照舊用問題粉。

**為什麼**　使用者看了 9.103 的標籤，覺得框太多、每張卡都一樣吵，而且同一組單元在不同卡上的位置會跳，看不出哪張卡不一樣。IMS 的 `Ims.Core` 這一層，14 張卡幾乎都寫「Api、Service、Infrastructure」，固定順序之後一眼就看到 `GuideRoller`、`HomeList` 少了 `Infrastructure`，`Postback` 多了 `MesRedo`。`eform` 這一層用到外面八個單元，一張卡最多要寫四行，原本每張卡都跟著被撐高；每個方向收到兩行、要看再一張一張展開之後，卡高回到差不多一般的樣子。開頭的 `Ims.` 在每張卡重複出現，佔掉快一半的寬度，拿掉之後同樣的寬度放得下更多名字。平板沒辦法停滑鼠，所以要看的東西都要點得到；按鈕寫「還有 3 個」而不是「… +3」，一看就知道能點、點了會怎樣。

**代價**

- 名字寬度原本是估的，擠得下的名字也被收進「還有 N 個」；9.107 改成用瀏覽器實際量。
- 展開的卡會蓋住下面的線和卡，看完要收起來；換一層時全部收回去。
- 每個名字的引用數原本只有 `title` 和螢幕閱讀器念得到；9.107 改成點名字在引用細節看。
- 長條的項目從一顆按鈕變成兩顆，點名字不再直接打開，要點旁邊的箭頭。
- 共同開頭是整層一起算的，只有少數名字用的開頭不會拿掉。

**落點**　`viewer/src/filter/dependency-boundary.ts` 的 `splitDependencyBoundary`、`BoundaryLink`；`viewer/src/layout/outside-names.ts` 的 `placeOutsideNames`、`wrapLines`、`describeBoundaryName`、`formatOutsideKey`、`OUTSIDE_NAMES`；`boundary-layout.ts` 的 `measureStripHeight`、`isBoundaryOpenable`；`bounded-canvas.ts` 的 `splitBoundedLevel`、`placeBoundedNodes`；`viewer/src/components/DependencyCardNames.vue`、`DependencyUnitNode.vue`、`DependencyBoundaryStrip.vue`、`DependencyCanvas.vue`、`dependency-node.css`；`DESIGN.md` 的 Dependency map；測試 `viewer/src/layout/outside-names.test.ts`、`dependency-matrix.test.ts`、`viewer/e2e/architecture.e2e.ts`

## 9.107 字不截斷、不加刪節號；只有滑鼠停才看得到的東西，點一下或鍵盤移過去也要看得到

**決定**　整個 viewer 和起始頁照兩條規則改，兩條都寫進 `designRules.test.ts`（9.85 的清單），沒有個別檔案的例外：

- **字不截斷**：不用 `text-overflow: ellipsis`、`line-clamp`，也不用 `overflow: hidden` 加 `nowrap` 把字切掉。字放不下時照這個順序處理：
  - **拿掉重複的**：局部圖的框名原本是「eform/productionRecord › frontend/src/eform/productionRecord/pages/recordPage」，專案名寫了兩次，後面又被切成「frontend/src/eform/prod…」。現在只寫專案名加專案底下的位置「eform/productionRecord › pages/recordPage」，後端的 namespace 也拿掉專案名（`Shop.Core › Orders`）。卡上的資料夾跟框名一樣時不再寫一次。
  - **給它需要的寬度**：局部圖的框把標題整行的寬度當最小寬度交給 ELK。矩陣列頭超過上限時先折成兩行，兩行還放不下就再放寬，不再切掉第三行。循環矩陣的說明列照行數加高。
  - **折行，整層一起加高**：相依地圖的卡名、檔案數那行、種類那行放不下就在駝峰、`.`、`/`、空白處折行；`unit-card-text.ts` 估出一層裡最多要幾行，整層的卡一起加高，外面名字的起點也跟著往下。外部服務群組寫出每個服務的名字，卡片跟著加高。路徑面板、狀態列、終端機標題列、選取清單、檔案樹、路由清單、起始頁的專案路徑和 MR branch 都改成折行。終端機標題列另外寫出工作目錄，原本只在 `title`。
  - **太長的清單用寫明數量的按鈕**：資料庫群組寫前兩張表和「還有 42 張，點開看全部」，整張卡就是打開資料表結構的按鈕。卡片上「碰到 N 張表」原本只列三張加「等」，現在一行三張全部列出。
- **不只靠滑鼠停**：
  - 相依地圖的線、循環矩陣的格子、卡上外面的名字點一下，右下角的引用細節（`DependencyEdgeDetail.vue`）寫出原本只在 `title` 的引用數和各種引用。線可以 Tab 過去按 Enter。長條的名字被點住時，長條標題後面的說明換成這一項的引用數。
  - 原本只寫在 `title` 的說明搬進圖例：「內部有循環 N」、循環裡的「被 N 個用到 · 用到 M 個」、「第 N 層」、旁邊那一格為什麼不排進上下層、「沒畫」算哪些、點線和格子看細節、矩陣的排法。（相依地圖這幾條說明在 2026-12-15 拿掉：圖例太長，使用者說不需要，相依地圖的圖例只留色塊和短標籤。）
  - 錯誤和診斷細節（跟 origin 比對失敗的原因、重新分析失敗、讀不懂 `focus.json`、終端機的錯誤、起始頁執行環境的路徑）用 `DetailToggle.vue`：字下面一條虛線，點一下在旁邊展開全文。
  - 選取清單的方向（下游、上游、全部、隱藏）在按鈕下面寫目前方向的說明。
  - 有 hover 處理的元素補上 click 或 focus：選取清單和長條項目改用 `@focusin`、`@focusout`；Vue Flow 的卡片補 `@node-click`；類別搜尋的結果改成點了才打開。
- **名字寬度用量的**：`card-width.ts` 多一個 `provideTextMeasurer`，`main.ts` 開頁時裝上用 canvas `measureText` 量的版本（字型照 `--font-ui`、`--font-code`）。卡上外面的名字（9.106）用 `measureRenderedWidth`，其他地方照舊用估的；測試環境沒有 canvas，退回估的。
- **路徑面板不浮在圖上**：相依地圖的路徑面板改成固定放在畫布上方，不再蓋住上面那條長條的第一項，矩陣和圖都一樣。（9.108 再往上搬到整個畫布區的最上面。）

**為什麼**　使用者在局部圖看到「project eform/productionRecord › frontend/src/eform/prod…」，看不出是哪裡；`FormInstanceAggreg…`、「3 inte…」也一樣。被切掉的通常是最有用的那一段（路徑的最後、名字的結尾），而且多半是因為前面寫了重複的東西。另一半的問題是平板：沒辦法停滑鼠，`title` 和 hover 才出現的說明、引用數在平板上等於不存在。這兩條都擋得住，所以交給測試，改畫面的人不用記。

**代價**

- 名字長的一層，每張卡都跟著變高，畫面比較鬆。
- 局部圖的框會被長標題撐寬。
- 引用細節同時只開一個，點別的線或名字就換掉內容。
- 相依地圖少了浮著的路徑面板，畫布的高度少了面板那一截。
- 線變成可以 Tab 的按鈕，Tab 鍵要多按幾下才到後面的東西。
- 規則用正規表示式掃，寫法太特別（例如把截斷包在共用 class、用 JavaScript 算寬度再切字）時抓不到。`title` 有沒有帶著別處看不到的資訊也擋不住，只能靠 review。

**落點**　`viewer/src/test/designRules.test.ts` 的 `listTruncatedText`、`listEllipsisStrings`、`listListEllipsisTranslations`、`listHoverOnlyTags`、`listHoverOnlyReveals`；`viewer/src/layout/focus-canvas.ts` 的 `describeFrameLabel`、`describeCardLocation`；`elk-graph.ts` 的 `measureGroupHeadingWidth`；`card-width.ts` 的 `countWrappedLines`、`provideTextMeasurer`、`measureRenderedWidth`；`unit-card-text.ts`；`matrix-names.ts` 的 `placeMatrixNames`；`cycle-matrix.ts` 的 `captionHeight`；`table-edges.ts` 的 `describeTableSummary`；`bounded-canvas.ts`、`dependency-canvas.ts`、`outside-names.ts`；`viewer/src/text-measurer.ts`、`main.ts`；`viewer/src/components/DetailToggle.vue`、`DependencyEdgeDetail.vue`、`DependencyEdge.vue`、`DependencyCanvas.vue`、`DependencyTrail.vue`、`DependencyUnitNode.vue`、`DependencyExternalNode.vue`、`DependencyCardNames.vue`、`DependencyBoundaryStrip.vue`、`DependencyCycleMatrix.vue`、`DependencyMatrixView.vue`、`CanvasLegend.vue`、`PickItem.vue`、`StatusBar.vue`、`TerminalPanel.vue`、`FreshnessStatus.vue`；`DESIGN.md` 的 Dependency map、Do's and Don'ts；測試 `viewer/src/layout/unit-card-text.test.ts`、`focus-canvas.test.ts`、`elk-graph.test.ts`、`matrix-names.test.ts`、`table-edges.test.ts`

## 9.108 畫面上只有一條麵包屑：相依地圖的路徑橫跨整個畫布區，局部圖改寫「起點在哪一層」，檔案路徑用 `/`

**決定**

- **路徑面板搬到畫布區最上面**：`DependencyTrail` 從 `DependencyCanvas` 搬到 `MainCanvas`，放在並排的相依地圖和局部圖上面，橫跨整個寬度；樣式從浮著的小框改成一條橫條（`surface` 底、下緣 1px 線）。內容照舊：相依地圖 › 專案 › 資料夾，圖／矩陣切換，循環數、違反數、沒畫的、分層設定。
- **局部圖不接在麵包屑後面**：局部圖標題列多一個 `FocusOrigins`，每個起點一行「名字：在 位置」。位置由 `listFocusOrigins` 算：用 9.94 的 `findDependencySpot` 找出起點列在哪一層，再用路徑面板同一個 `listTrail` 寫出從最上層到那一層的每一段。點位置呼叫 `locateCanvasCard`，跟選取清單的「定位」一樣；分頁模式先切回地圖分頁。勾選路線和 agent 聚焦的局部圖不列。
- **檔案路徑不像麵包屑**：詳情面板的 `PathCrumbs` 把「›」圖示換成 `/` 字元，讀起來就是一個檔案路徑。
- **返回交給瀏覽器**：畫面上不另做上一頁、下一頁按鈕。往上一層點麵包屑，退回剛剛的狀態用瀏覽器（9.94 每換一層推一筆歷史）。

**為什麼**　使用者點一張卡打開局部圖之後，問畫面有沒有自己的麵包屑，只能靠瀏覽器上一頁。麵包屑其實有，但放在左半邊的相依地圖裡，並排時那一半只剩三、四百 px，「相依地圖」「› composables」「圖／矩陣」「沒有 .digua/architecture.yml…」全部直排疊在一起，看不出是一條路徑。右半邊的局部圖只有「Focus: useLogMarks.ts」和關閉鈕，看不出是從哪一層哪張卡點進來的。另外詳情面板的檔案路徑也用「›」，跟可以點的麵包屑長得一樣，點了卻沒反應。

ui-ux-pro-max 的導覽準則：三層以上的階層要用麵包屑標出位置（`breadcrumb-web`），目前所在要看得出來（`nav-state-active`），不同性質的導覽要分開（`nav-hierarchy`），返回要可以預期（`back-behavior`）。照這幾條，只有相依地圖的層是真正的階層，所以只有它用麵包屑；局部圖是並排開的另一個面板，起點可以好幾個，也可能是路線或 agent 給的焦點，接在麵包屑後面會讓人以為它是更深的一層，所以改寫成「在哪一層」。上一頁按鈕不做，因為它跟瀏覽器的按鈕重複，也一樣看不出自己在哪裡。

**代價**

- 路徑面板放在相依地圖和局部圖上面，分頁模式切到局部圖分頁時也看得到；它講的是左邊地圖的位置，不是局部圖。
- 畫布區上面多一條固定的橫條，相依地圖和局部圖的高度都少了這一截。
- 局部圖的起點多時一個起點一行，標題列會變高。
- 起點列在哪一層用 `parent` 查表，跟路徑面板一樣不走圖；地圖上沒列的起點（測試類別）只寫沒有列。

**落點**　`viewer/src/components/MainCanvas.vue`、`DependencyTrail.vue`、`DependencyCanvas.vue`、`FocusPane.vue` 的 `showOrigins`、`FocusOrigins.vue` 的 `showOriginOnMap`、`PathCrumbs.vue`；`viewer/src/filter/focus-origins.ts` 的 `listFocusOrigins`、`dependency-level.ts` 的 `listTrail`；`DESIGN.md` 的 Navigation、Dependency map

## 9.109 相依地圖的四個錯線：同名型別分專案、巢狀型別併進外層、填進介面的函式算填的人用到、經過包裝函式的請求從包裝函式出發

**決定**

- **沒有 namespace 的型別補組件名**：C# 卡片 key 原本是 `cs:<namespace>.<型別>`，不分專案。現在型別路徑裡沒有 `.` 的（top-level statements 產生的 `Program` 就是這種），key 寫成 `cs:<組件名>.<型別>`，例如 `cs:Ims.Api.Program`、`cs:MesRedo.Program`；有 namespace 的照舊。MR 頁的卡（`CardIdentity`）、系統地圖和相依地圖的卡（`MemberPlacement`）、型別宣告的位置（`map_declarations`）都用同一個 `compute_csharp_class_key`。
- **巢狀型別併進最外層的型別**：架構圖（系統地圖、相依地圖）用快照的 `type_declarations` 建 `TypeIndex`：型別路徑的前一段本身是同一個組件宣告過的型別，就是巢狀型別。巢狀型別的成員放到最外層型別的卡上，成員名前面加巢狀型別名（`MarkOnDispose.Dispose`），巢狀型別不再自己是一個單元；它跟外層之間的呼叫變成同一張卡裡的事，不算線，也就不會成為循環。MR 頁的卡沒有改。
- **填進介面的函式，算填的那個檔案用到它**：前端 `implements` 邊的位置（`evidence`）是物件字面值指定的那一行。這一行不在實作函式自己的檔案裡時，相依地圖不再記「實作的檔案 → 介面」，改記「寫這一行的檔案 → 實作的檔案」，種類是 `references`。C# 的實作寫在類別自己的檔案裡，照舊。快照裡的邊不變，往下追實作照樣走得到。
- **經過包裝函式的請求從包裝函式出發**：快照的 `outbound_requests` 多一個選填的 `via`，寫實際送出請求的函式。TypeScript extractor 三種情況會寫：呼叫 9.25 認得的包裝函式（`apiFetch('/auth/me')` 的 `via` 是 `apiFetch`）；GraphQL 文件直接寫在呼叫的參數裡（`` gql(`query …`) `` 的 `via` 是 `gql`）；GraphQL 文件常數被當成參數傳給一個函式（`gql(PATROL_BOOKS_QUERY, …)`，文件常數的請求 `via` 是 `gql`，同一個文件傳給好幾個函式時取第一個）。請求本身寫在 `fetch` 呼叫裡的不寫 `via`。core 接請求時把 `via` 記在 `LinkedRequests.senders_by_edge`（key 是請求邊的兩端），相依地圖算引用時，有 `via` 的請求改由 `via` 所在的單元連到後端。影響圖、路線、MR 頁照舊由寫請求的地方算，才追得到是哪個頁面打的。

**為什麼**　使用者看 IMS develop 的相依地圖，問為什麼還有循環、為什麼 `Ims.Api` 連到 `MesRedo`、為什麼 `eform` 和 `platform` 直接連到 `Ims.Api`。逐一對照原始碼，6 個循環有 3 個是真的，另外 3 個和這幾條線都是 digua 算錯：

- `Ims.Api` 和 `.claude/skills/mes-record-redo` 的 `MesRedo` 各有一個 top-level statements 的 `Program`，兩個都叫 `cs:Program`，被併成一張放在 `Ims.Api` 底下，`MesRedo` 的 `Program` 呼叫自己的 `ConsoleRecorder`、`ConsoleSink`，就變成 `Ims.Api` 用到 `MesRedo`。
- `OperationLogListener.MarkOnDispose`、`ProcessStepsDisplay.StepProgress` 是巢狀類別，跟外層互相呼叫，被畫成兩個單元之間的循環。巢狀類別本來就是外層的一部分，9.44 當初把它當成 namespace 的一段，是因為 symbol id 分不出兩者；`type_declarations`（9.105）出來之後就分得出來了。
- `mock/electric/electricDemoBackend.ts` 第 63 行把 eform 的 `listChangedElectricCellKeys` 填進 mock 自己的 `MemoryFormDefinition.changedKeys`。eform 的正式程式沒有 import mock，可是這筆實作被算成 eform 用到 mock，多出 `eform ↔ mock` 的循環。
- `platform/session/fetchSession.ts` 用 `api/client.ts` 的 `apiFetch`，eform 的 GraphQL 文件交給 `api/graphql/client.ts` 的 `gql` 送。請求記在寫網址、寫文件的地方（9.25），相依地圖照這個畫，看起來像 eform、platform 繞過 api 層直接打後端。分層要看的是誰真的送出請求，所以相依地圖改照 `via`；追影響要知道是哪個頁面打的，所以影響圖照舊。

**代價**

- 只有沒有 namespace 的型別補組件名。兩個專案各有一個同 namespace、同名的型別時，還是會併成一張；沒有 namespace 的巢狀型別（`Program.Inner`）在 MR 頁也一樣。
- 之前存下來的 `focus.json` 如果指到 `cs:Program` 這種 key，對不到新的卡。
- 巢狀型別只在架構圖上併進外層，MR 頁的巢狀類別照舊自己一張卡，兩邊的卡對不起來時，從 MR 頁定位到架構圖會找不到。
- 判斷巢狀型別要靠 `type_declarations`，舊版 C# extractor 做的快照沒有這份資料，巢狀型別還是自己一個單元。
- `via` 只認三種寫法。GraphQL 文件先存進變數、物件，再傳給送出的函式，或經過兩層函式才送出時，`via` 是第一個接到文件的函式，不一定是真正送出的那一層。舊快照沒有 `via`，相依地圖照舊由寫請求的地方出發。
- 填進介面的那一行只看檔案，不看那個檔案有沒有被畫成單元；寫在專案根目錄、測試這類不畫的檔案時，這筆引用就不畫了。

**落點**　`crates/core/src/view/card_identity.rs` 的 `compute_csharp_class_key`、`split_csharp_id`；`crates/core/src/view/architecture/type_index.rs` 的 `TypeIndex`（`new`、`find_outermost`）；`member_placement.rs` 的 `MemberPlacement::locate`、`describe_nested_member`；`system_graph.rs` 的 `map_declarations`；`member_changes.rs`、`crates/core/src/view/unplaced_db_sets.rs`；`class_reference.rs` 的 `find_source`、`find_foreign_writer`、`create_plugged_reference`；`crates/core/src/link.rs` 的 `push_request_edge`，`link/linked_requests.rs` 的 `senders_by_edge`；`crates/core/src/schema/outbound_request.rs` 的 `via`，`schemas/snapshot.schema.json`；`extractors/typescript/src/collectors/request-senders.ts` 的 `findForwarderId`、`findLiteralSender`、`recordDocumentSenders`，`request-origin.ts` 的 `RequestOrigin`、`describeSender`，`snapshot/snapshot-builder.ts` 的 `addRequestSender`；`crates/core/tests/specs/dependency_map/nested_types.rs`、`crates/core/tests/specs/dependency_map/same_named_classes.rs`、`crates/core/tests/specs/dependency_map/injected_functions.rs`、`crates/core/tests/specs/dependency_map/request_wrappers.rs`，`extractors/typescript/test/specs/dependency-map/request-senders.test.ts`

## 9.110 相依地圖從同一張卡出去的線合成一條，維持原本線寬

**決定**

- **共用出口**：找路時每條線多帶一個出口 key（`exit:<卡>|<邊>`）。同一個出口第一條要轉彎的線找好之後，它的起點就固定下來，後面同一個出口的線都從這一點出去；直直連到正下方那張卡的線（只有一段）不決定出口，免得出口落在下面那張卡的入口通道上。
- **出口那一段一起走**：同一個出口的線走過、第一個轉彎之前的格線段記在出口的 trunk 裡，後面的線走這些段比照 9.89 的入口只算四分之一長度，所以會先沿同一段往外走，轉彎之後才各走各的。只記第一個轉彎之前的段，是因為整條都打折時，後面的線會一路跟著前面那條走到很遠，中間的通道擠成一大束。
- **錯開時一段一段看是哪一組**：9.88 的錯開原本一條線整條算同一組（終點的入口）。現在一段一段分：從起點開始、還跟同一個出口的另一條線疊在一起的段（最後一段除外）算出口那一組，其餘照舊算入口那一組（`classifySegments`）。同一組的段一起移動、不互相錯開，畫出來就是一條。
- **不另蓋粗線**：疊在一起的線段維持 1.5px 原本線寬（加亮時 2.5px 並提高 `zIndex` 蓋在淡化的線上），不額外疊一層直線粗段，避免在 12px 圓角轉彎處或箭頭前出現突出的粗線頭。

**為什麼**　使用者在 IMS develop 的 `Ims.Core` 那一層看到 `MesSync/` 底下並排拉出好幾條線，希望合併出口不要變成一排平行細線。最初嘗試疊畫粗線（2.5px–4.5px 直線段），但粗線沒有圓角且直接壓到箭頭上，在圖上很突兀，因此保留出口合併與分段錯開，拿掉加粗疊層。

**代價**

- 同一個出口的線都從同一點出去，原本照另一端位置沿邊分開的出口（9.88）沒有了，往左和往右的線會先一起往下再分開。
- 出口那一段一起走，可能讓某條線多轉一個彎才回到自己的方向。
- 多條線重疊時視覺上只看得到一條線，要 hover 或點擊卡片才看得出它連到哪些目標。

**落點**　`viewer/src/layout/dependency-edges.ts` 的 `routeEdge`、`rememberEnds`、`markCrowd`、`mergeTrunks`、`showDependencyEdges`；`viewer/src/layout/trunk-runs.ts` 的 `classifySegments`；`gutter-spread.ts` 的 `splitSharedLanes`（每一段一組）；`viewer/src/components/DependencyCanvas.vue` 的 `describeEdgeLayer`；`viewer/src/specs/cycles/dependency-edges.test.ts`、`viewer/src/specs/dependency-map/dependency-edges.test.ts`、`dependency-canvas.test.ts`；DESIGN.md 的 Dependency map

## 9.111 相依地圖點擊卡片固定亮起連線，由卡片按鈕進入下一層或局部圖

**決定**　相依地圖的單元卡與外部群組卡改為「hover 暫時亮起、點擊固定亮起（再點一次或點畫布空白處取消）」，跟 9.104 邊界長條（`DependencyBoundaryStrip`）的操作一致；進入下一層、打開局部圖或看資料表結構改由卡片右側的獨立按鈕觸發。

**為什麼**　原本整張卡點下去就直接跳進下一層，想停在這一層對照某張卡的上下游連線時，滑鼠一移開亮起就消失、沒辦法邊看邊移到別處點細節。把選取亮起和進入下一層拆成兩個動作，看圖和鑽進下一層不會互相打架。

**代價**

- 進入下一層時要點卡片右側的按鈕，多了一點瞄準成本。
- 卡片右側多了 26×26px 按鈕，標題可用寬度略減（`unit-card-text.ts` 的 `GO_ICON` 同步加大，長標題會早一點折行）。

**落點**　`viewer/src/components/DependencyCanvas.vue` 的 `pinnedId`、`activeId`、`togglePinned`、`removePinned`；`viewer/src/components/DependencyUnitNode.vue`、`DependencyExternalNode.vue`、`DependencyCardNames.vue`、`dependency-node.css`；`viewer/src/layout/unit-card-text.ts` 的 `GO_ICON`；`viewer/e2e/architecture.e2e.ts`、`history.e2e.ts`；DESIGN.md 的 Dependency map

## 9.112 超過 15 個單元的大層預設改用「探索」視圖（循環置頂帶 ＋ 左側分層清單 ＋ 右側三欄聚焦圖）

> 門檻改成 25 個以上，自動切換時畫面上方寫出原因，見 9.126。

**決定**　展開的一層超過 `MATRIX_UNIT_THRESHOLD`（15）個單元時，預設版面從 `matrix` 改為 `explorer`（網址查詢參數 `matrix=2`，保留 `matrix=0` 圖、`matrix=1` 矩陣相容）；路徑面板提供「圖／探索／矩陣」三段切換。探索視圖分三塊：有循環時最上方固定展開循環摘要與建議切斷邊；左側依 core 的 `rank` 與 `isolated` 分層列清單並支援搜尋與條件篩選；右側一次只畫單一焦點單元的直接上游與下游（三欄卡片加 SVG 貝茲曲線箭頭），點任一內部相鄰卡、左側項目或循環成員時同步寫入網址 `card` 參數，直接交由瀏覽器上一頁／下一頁切換焦點（符合 9.94）。

**為什麼**　在 37 個類別（如 `Ims.Service/MesSync`）到 221 個檔案的大資料夾裡，直接畫全圖會線條打結，原本預設的 N×N 矩陣又超過九成空白且要對照欄號查名字，閱讀負擔太高。把結構總覽交給左側分層清單、循環異常固定置頂、右側只畫單一焦點的直接上下游，既避免全圖混亂、又保證循環相依不會漏看，也不必查編號表；矩陣仍保留在切換器裡供需要全域鳥瞰時使用。

**代價**

- 看不到「這一層所有單元之間同時的兩兩關係」，要切到「矩陣」才看得到整張 N×N 鳥瞰。
- 右側連線用 `ResizeObserver` 量卡片位置畫 SVG 貝茲曲線，只在聚焦單一單元時維持低節點數才夠乾淨。

**落點**　`viewer/src/filter/dependency-level.ts` 的 `DependencyLayout`、`selectDefaultLayout`；`viewer/src/place/place-route.ts` 的 `LAYOUT_NUMBERS`；`viewer/src/layout/dependency-explorer.ts` 的 `buildDependencyExplorer`、`filterExplorerLayers`、`buildExplorerFocus`；`viewer/src/components/DependencyExplorerView.vue`、`DependencyExplorerCycles.vue`、`DependencyExplorerSidebar.vue`、`DependencyExplorerStage.vue`、`DependencyExplorerRelation.vue`；`viewer/src/components/DependencyCanvas.vue`、`DependencyTrail.vue`、`CanvasLegend.vue`；`viewer/src/filter/legend-entries.ts`；`viewer/src/specs/dependency-map/dependency-explorer.test.ts`；DESIGN.md 的 Dependency map

## 9.113 系統架構維持單一左側欄，動態主分頁跟著目前畫布切換，檔案樹依視圖定位

**決定**　拿掉探索視圖與局部圖裡各自獨立的第二條左欄，整個系統架構畫面只保留最左側一條 `ActivityRail` 加 `LeftPanel`。`ActivityRail` 維持四顆分頁：動態主分頁（看相依地圖時是「本層導覽」`DependencyExplorerSidebar`，在圖／探索／矩陣三種版面都能快速定位卡片；看局部圖時是「局部圖已選」`CanvasPanel`；並排同時開著地圖和局部圖時在面板頂端提供兩顆切換鈕）、路徑（`EntryCatalog`）、檔案（`FileTree`）、筆記（`NotesPanel`，後來拿掉，見 9.56）。檔案樹在相依地圖下點擊檔案直接跳到該檔案所在那一層並聚焦卡片，資料夾右側附箭頭按鈕直接進入對應層（由 `findFolderDependencyScope` 依底層類別共同祖先算出）；在局部圖分頁下點擊檔案則加進局部圖並把畫面移到該張卡（即使已選取也會捲到它）。

**為什麼**　如果探索視圖和局部圖各自在畫布裡再長一條 260～300px 左欄，畫面會同時出現兩條左欄，把右側三欄聚焦圖與呼叫流擠到超出視窗，也讓兩條左欄職責重疊。原本檔案樹在系統架構下點了只會默默加進局部圖、重覆點甚至完全沒反應，讓想從專案資料夾切入看相依地圖的人無所適從。把所有導覽收斂回單一左側欄，右邊主畫布就能拿滿寬度畫圖。

**代價**

- 在並排模式同時開著相依地圖和局部圖時，「本層導覽」和「局部圖已選」共用同一個主分頁，要在面板頂端切一下才看得到另一邊。
- 進入探索版面時若原本停在「路徑」或主分頁會自動切到「本層導覽」（停在「檔案」則維持原樣，避免中斷瀏覽）。

**落點**　`viewer/src/composables/useLayoutPrefs.ts` 的 `CanvasPanelView`、`canvasPanelView`；`viewer/src/composables/useDependencyMap.ts` 的 `dependencyExplorer`、`findFolderScope`；`viewer/src/composables/useReviewState.ts` 的 `showFocus`、`isFocusTabActive`、`isSplitFocus`、`activeCanvasView`；`viewer/src/components/ActivityRail.vue`、`LeftPanel.vue`、`DependencyExplorerView.vue`、`DependencyExplorerSidebar.vue`、`FocusPane.vue`、`MainCanvas.vue`、`CanvasPanel.vue`、`FileFolder.vue`；`viewer/src/composables/useFileFocus.ts` 的 `openFocusFile`、`openFolderLevel`；`viewer/src/filter/dependency-spot.ts` 的 `findFolderDependencyScope`；`viewer/src/specs/search/dependency-spot.test.ts`；DESIGN.md 的 Dependency map

## 9.114 「防線與測試」的循環相依每一列可以展開，列出兩個方向的檔案和行號

> 檢核頁的列改成表格，「看引用位置」照舊，見 9.154。

**決定**　「防線與測試」面板「循環相依」底下的每一列多一顆「看引用位置」，按下去在那一列下面展開跟相依地圖點循環框一樣的明細：循環裡每條線一個區塊（`A → B`、引用數、是否在循環上），區塊裡是 `DependencySiteList` 列出的檔案路徑和行號，可以展開看程式碼。循環只有三條線以內時，區塊預設全部展開；更多時先收起來，用「全部展開」打開。明細照那一列自己所在的那一層找線（`selectDetailLevel` 依 `scope` 找 `levels`），不看畫面目前停在哪一層。地圖側欄原本那段「互相依賴明細」抽成 `DependencyCycleLegs`，兩邊共用。

同時修掉同一處引用列兩次的問題：符號層的 `renders` 線原本被當成 `references`，類別層記的卻是 `calls`（第 8 章：`renders` 算 `calls`），兩邊種類對不上，「已經列過」的比對就失效。現在 `renders` 一律當 `calls`。

**為什麼**　使用者在面板上看到「parts → MissingList.tsx／位於 dialogs 的循環相依」，一邊是資料夾、一邊是檔案，看不出 `parts` 裡是哪幾個檔案在用 `MissingList`，只好來問。實際是 `parts/CompleteMissingArea.tsx`、`parts/ConfirmMissingArea.tsx` render `MissingList`，`MissingList.tsx` 第 15 行又 render `parts/AllFilledNotice.tsx`。這些位置 `buildDependencyDetails` 本來就算得出來，只是要先「在地圖定位」再點循環框才看得到；直接在列上展開，少跳一次頁面。重複列的問題也得一起修：`parts → MissingList.tsx` 只有兩處引用，被列成四筆，剛好達到 `DependencySiteList` 分組的門檻（4 筆），整段摺成四個群組，點開前還是看不到行號。

**代價**

- 行號有兩種來源：core 建議拿掉的線用快照的 `evidence`，是引用那一行；其他線用呼叫端成員的宣告位置（`start_line`），是那個函式或元件開始的那一行，不一定是引用那一行。這跟地圖側欄一樣。
- 循環的標題照舊用 ` → ` 串起成員名字，看起來像有方向，其實只是成員清單。

**落點**　`viewer/src/components/ChecksFindingRow.vue`、`ChecksCycleSites.vue`、`DependencyCycleLegs.vue`、`ChecksDetailPanel.vue`、`DependencyEdgeDetails.vue`、`checks-pane.css`；`viewer/src/view-data/dependency-edge-details.ts` 的 `selectDetailLevel`、`DependencyCycleEdgeDetail`；`dependency-edge-sites.ts` 的 `toSystemUseKind`；`viewer/src/specs/cycles/dependency-edge-details.test.ts`；`viewer/src/i18n/*/guards.ts` 的 `detail.showSites`、`detail.hideSites`

## 9.115 左側欄的「畫布」按鈕固定一個圖示，面板內容跟著主畫面的分頁

> 資料庫和檢核後來在圖示列各有自己的一格，見 9.149。畫布按鈕固定圖示和名稱這點照舊。

> 改掉 9.113「動態主分頁」的圖示部分；面板內容怎麼跟著畫面切換照舊。

**決定**　`ActivityRail` 的畫布按鈕只有一種樣子：圖示固定是畫布、名稱固定是「畫布」，系統架構放第一顆，審 MR 放最後一顆。按鈕不再跟著畫面換成「本層導覽」「局部圖已選」「資料庫」的圖示。按下去打開的面板照舊跟著主畫面上方的分頁：看相依地圖是本層導覽，看局部圖是已選清單，看資料庫是資料表清單；面板標題寫出現在是哪一種。

**為什麼**　使用者看到左側欄同一個位置的圖示一下是相依地圖、一下是資料庫，以為是不同的東西在跳。試過拆成五顆固定按鈕（本層導覽、局部圖已選、資料庫、路徑、檔案），但主畫面上方已經有「相依地圖／局部圖／資料庫」一排分頁，左側欄再各放一顆，同一件事有兩個入口。切換畫面交給上方分頁，左側欄只負責「打開跟目前畫面有關的清單」，一顆就夠。

**代價**

- 只看左側欄的圖示，看不出面板裡現在是哪一種清單，要看面板標題或上方分頁。

**落點**　`viewer/src/components/ActivityRail.vue` 的 `railItems`

## 9.116 最上面那一列寫出報告比的是哪個 branch

**決定**　起始頁模式下，`/api/session` 的 `report` 多兩個欄位 `base`、`head`，是這份報告的 `ChangeRequest` 裡的 branch（例如 `origin/develop`）。`OpenedReport` 多帶一個 `change`：剛分析完的從 `AnalysisJob::change` 來，從「最近開過的報告」重新打開的從 `source.json` 的 `request` 來。畫面拿掉開頭的 `origin/`，最上面那一列在系統架構寫「系統架構 develop 6d64e26」，commit 編號變小變淡；審 MR 寫「develop → feature/login」，兩端的 commit 編號放在滑鼠停留的提示裡。

**為什麼**　使用者看著「系統架構 6d64e26」，不知道自己在哪個 branch。branch 名稱一直都存在 `source.json` 的 `request` 裡，只是沒傳到畫面上。

**代價**

- `digua serve --report` 和單獨開 `report.html` 沒有 session，最上面那一列照舊只寫 commit 編號。
- 舊版 digua 做的報告，`source.json` 沒有 `request` 時也一樣只寫 commit 編號。

**落點**　`crates/cli/src/opened_report.rs` 的 `OpenedReport::change`；`analysis_job.rs` 的 `finish_job`；`saved_report.rs` 的 `SavedReport::change`、`into_opened`；`start_session.rs` 的 `describe_session`；`crates/cli/tests/specs/recent_reports/reopened_reports.rs`；`viewer/src/start/start-page.ts` 的 `parseServeSession`、`ServeSession`；`viewer/src/main.ts`、`App.vue`、`components/TopBar.vue`、`top-bar.css`

## 9.117 循環寫成檔案接檔案的路徑，每個成員都帶資料夾

**決定**　檢核頁的循環相依每一列、地圖上點循環框打開的側欄，都多一段同樣的說明（`buildCycleRoute` 算、`CycleRouteSummary` 畫）：

- **誰跟誰**：「dialogs/parts/ 和 dialogs/MissingList.tsx 互相用到」。成員一律從這一層的資料夾寫起，資料夾後面加 `/`。成員是直接放在這一層的檔案時，多一句「dialogs/MissingList.tsx 直接放在 dialogs/ 底下，跟 dialogs/parts/ 並列」，講清楚它為什麼跟資料夾並列。成員是寫在同一個檔案裡的兩個類別時，檔名後面加類別名稱：`Api/Result.cs (Result)`、`Api/Result.cs (Result<T>)`，不然兩邊看起來一樣。
- **怎麼繞一圈**：在這一層的單元之間找環（`findShortestLoop`），每一步從那條線的引用裡挑一處，寫成檔案接檔案：`dialogs/parts/CompleteMissingArea.tsx → dialogs/MissingList.tsx → dialogs/parts/AllFilledNotice.tsx`。挑引用時優先接上一步到達的那個檔案，環從哪個成員起頭也都試過，取斷開最少的寫法。每個成員至少有一條經過它的環；三個以上的成員會有好幾條，各自一段。滑鼠停在檔名上看完整路徑和行號。
- 「位於」寫完整的資料夾路徑（`components/eform/dialogs/`），不只寫最後一段。

**為什麼**　使用者看「parts → MissingList.tsx」看不懂：一邊是資料夾、一邊是檔案，也不知道 `MissingList.tsx` 在哪個資料夾。試過把直接放的檔案收成一組「本層檔案」，讓循環只比資料夾（當時的 9.117）。在 IMS 上，循環從 2 個變成 9 個，多出來的都是 `parts/` 回頭用上層資料夾的 hook 或元件，這是合理的寫法；「本層檔案」也不是寫程式的人畫的邊界，所以撤回。原本的算法抓得準：每個循環都是某個檔案夾在同一個資料夾的兩個檔案中間，只是畫面沒寫出是哪幾個檔案、在哪裡。把路徑寫成檔案接檔案、每個都帶資料夾之後，使用者說看得懂。一度在後面加了「拿掉哪一處引用就能解開，例如把某個檔案搬進或搬出資料夾」的建議，使用者說不需要，整段拿掉；要拿掉哪一處，9.97 的矩陣虛線框和 `digua query deps` 的 `cycle_breaks` 照舊看得到。

**代價**

- 每一步只挑一處引用，同一條線的其他引用要展開「看引用位置」才看得到。
- 不在建議拿掉的線上的引用，行號是呼叫端成員開始的那一行（9.114 的代價），所以路徑只寫檔名，不寫行號；行號在「看引用位置」裡。
- 檢核頁每一列都在畫面上算一次，循環很多時會慢一點；IMS 目前 2 個循環。

**落點**　`viewer/src/view-data/cycle-route.ts` 的 `buildCycleRoute`、`listCoveringLoops`、`traceShortestLines`；`dependency-edge-sites.ts` 的 `listBreakSites`（帶出兩端的類別）；`viewer/src/components/CycleRouteSummary.vue`、`ChecksFindingRow.vue`、`DependencyEdgeDetails.vue`；`viewer/src/i18n/*/details.ts` 的 `dependency.cycleRoute`；`viewer/src/specs/cycles/cycle-route.test.ts`

## 9.118 `git archive` 的輸出在 digua 裡解開，不呼叫系統的 `tar`

> 補 9.14：抽檔照舊用 `git archive`，只換掉解開的那一步。

**決定**　`export_tree` 把 `git archive --format=tar` 的輸出直接交給 `tar` crate 的 `Archive::unpack` 解到暫存目錄，不再另外起一個 `tar -x`。檔名照 tar 裡寫的位元組（git 寫的是 UTF-8）建檔，不看系統語系。解完之後把 `git archive` 剩下的輸出讀到底才關管線：`tar` 看到結尾記號就停，git 後面還有補白要寫，提早關掉會讓它被 SIGPIPE 中斷，整次分析就變成失敗（電腦忙的時候才偶爾發生）。

**為什麼**　使用者在 Windows 用 release 版分析一個 repo，`docs/` 底下有中文檔名，分析失敗在「Invalid empty pathname」「tar: Error exit delayed from previous errors」。Windows 內建的 `tar.exe` 是 bsdtar，它用系統語系的字碼頁（繁中 Windows 是 CP950）解讀檔名，UTF-8 的中文被拆成亂碼，有的變成空路徑。在 WSL、Linux、macOS 上用的是 GNU tar 或照 UTF-8 處理的 bsdtar，所以開發時沒碰到。在程式裡解開之後，各平台的行為一樣，也少一個要求使用者裝好的外部程式。

**代價**

- 多一個相依套件 `tar`（連帶 `filetime`、`xattr`），授權都在 `deny.toml` 允許的範圍內。
- 中文檔名的測試在 Linux 上本來就會過，要靠 CI 的 `windows-latest` 才擋得到這個錯。
- `self-update` 解 `.tar.gz` 時仍然呼叫系統的 `tar`；Windows 的 release 是 zip，不經過那段。

**落點**　`crates/cli/src/git.rs` 的 `export_tree`、`extract_archive`，測試 `chinese_file_names_tests`、`archive_ending_tests`；`crates/cli/Cargo.toml` 的 `tar`；`crates/cli/tests/specs/run_analysis/missing_runtimes.rs`、`crates/cli/tests/specs/fixtures/start_page_fixture.rs` 的受限 PATH 不再放 `tar`

## 9.119 選 branch 的欄位用自己畫的下拉選單，不用瀏覽器的 `<datalist>`

**決定**　起始頁三個選 branch 的欄位（系統架構的「要看哪個 branch」、審 MR 的兩端、貼 MR 連結之後的目標 branch）改用 `BranchPicker`：輸入框加一個貼在它正下方的清單（`role="combobox"`／`listbox`），點欄位或打字就打開；打字只留下名字裡有這段字的 branch，不分大小寫；欄位裡已經是一個完整的 branch 時列出全部，方便換。上下鍵移動、Enter 選、Esc 關，點選項時用 `mousedown.prevent` 不讓輸入框先失焦。清單最多約八行高，超過就捲動，名字長就折行，不截斷。

**為什麼**　使用者說下拉選單的位置不對。原本用 `<input list>` 加 `<datalist>`，清單是瀏覽器自己畫的，位置、寬度、樣式都管不到；Windows 的 Chrome、Edge 在螢幕縮放不是 100% 時常常畫偏。自己畫之後，清單一定貼在欄位下面，樣式也跟其他面板一樣。

**代價**

- 鍵盤操作、讀屏的屬性要自己維護，瀏覽器內建的行為（例如手機上的原生選單）沒有了。
- 用鍵盤移動時，清單不會自動把選到的那一項捲進畫面。

**落點**　`viewer/src/components/BranchPicker.vue`；`viewer/src/start/branch-matches.ts` 的 `listMatchingBranches`；`StartArchitecturePanel.vue`、`StartReviewPanel.vue`、`StartLinkTarget.vue`、`StartProjectWorkspace.vue`；`viewer/src/specs/pick-changes/branch-matches.test.ts`、`viewer/e2e/start.e2e.ts`

## 9.120 檢核頁的檢查項目放在上方一排卡片，不再是第二條左欄

> 檢查項目改放進最左邊的側欄，finding 依層分組，見 9.124。

**決定**　「檢核」畫面原本左邊有一條 320px 的檢查項目清單，右邊是明細；上方另有一排統計格（嚴重、注意、未覆蓋、過關、類別測試覆蓋）。改成上方一排卡片，每張是一個檢查項目（狀態點、名稱、狀態徽章、一句摘要，`role="tab"`），寬度不夠就折成兩排；同一排最右邊留「類別測試覆蓋」那一格。嚴重、注意、未覆蓋、過關四格拿掉，因為它們數的就是這四張卡各在哪個狀態。明細改成佔滿下面整個寬度。

**為什麼**　使用者說打開檢核時，畫面最左邊的側欄（`LeftPanel`）和檢核自己的左欄並排，變成兩條左欄。照 ui-ux-pro-max 的 `nav-hierarchy`（主要和次要導覽要分清楚）、`avoid-mixed-patterns`（同一層不要同時用側欄和分頁），檢查項目只有四個，是檢核畫面裡的次要導覽，放成上方的分頁卡片就好，不必再佔一條直欄。

**代價**

- 卡片的摘要比較長時，四張卡會折成兩排，上方佔的高度變多。
- 少了狀態統計格，要看四張卡的狀態點才知道各有幾個嚴重、注意。

**落點**　`viewer/src/components/ChecksPane.vue`、`checks-pane.css` 的 `.check-tabs`、`.check-tab`；`ChecksFindingRow.vue` 的 `.finding-row.stacked`；`viewer/src/i18n/*/guards.ts` 拿掉 `summary.block`、`warn`、`uncovered`、`pass`

## 9.121 extractor 也讀測試，core 一讀進來就把測試分出去，只拿來算測試覆蓋

> 報告資料夾改存含測試的完整快照，見 9.141。

> 透過 GraphQL 字串或畫出頁面間接測到的類別也算有測試，見 9.125。

> 取代 9.21 起「測試檔不分析、C# 略過測試專案」的做法。

**決定**

- **TypeScript extractor**：測試檔（檔名有 `.test.`、`.spec.`，或放在 `__tests__`、`__mocks__`、`test`、`tests`、`spec`、`specs`、`e2e`、`testing` 資料夾裡）照樣讀進 Program、照樣有符號，另外多一個代表整個檔案的符號 `ts:<路徑>:(file)`，從整個檔案收集引用，`describe`、`it` 裡的匿名函式用到的東西都算在它身上。測試檔只收引用，不收路由、HTTP／GraphQL 請求、SDK 呼叫、介面實作，也不拿來找 API 轉送函式。
- **C# extractor**：不再跳過有 `Microsoft.NET.Test.Sdk` 或 `IsTestProject` 的專案，測試專案跟一般專案一樣 build、一樣輸出符號和線。
- **core**：`strip_tests` 拿掉快照裡的測試，包括測試的符號、型別宣告、測試專案，以及一端是測試的線、請求、外部呼叫、資料表存取、追不到的引用。判斷依據是路徑（`is_test_location`）或 C# 組件名稱（`is_test_project_name`）。符號清單裡沒有、只出現在線上的 id（例如外部介面實作到測試裡假物件的 getter）也看 id 判斷。`collect_test_classes` 從完整快照建一張程式圖，只取從測試出發的線，算出每個測試類別用到哪些類別。
- **CLI**：抽完兩個版本就呼叫 `split_tests`：追蹤、審 MR、系統地圖、相依地圖、外部服務、資料表都用拿掉測試的快照；測試類別經 `ReportInputs::test_classes` 交給 `build_test_coverage`，跟地圖裡原本認得的測試類別合在一起算。報告資料夾存的也是拿掉測試的快照。相依地圖的 `skipped_test_classes` 加上分出去的測試類別數。

**為什麼**　使用者看到 IMS「類別測試覆蓋 140 / 4641（3%）」「77 個關鍵類別無測試」，問是不是真的都沒測。IMS 其實有 775 個前端測試檔和兩個 C# 測試專案（639 個檔），但兩支 extractor 照原本的決定都不讀測試，報告只認到前端 `src/test/` 底下 36 個測試輔助檔，覆蓋率是假的。改完之後，IMS 認到 1458 個測試類別，有測試的類別是 1620 / 4652（35%），關鍵類別沒測試的剩 62 個；圖、相依地圖、入口清單裡都沒有測試。測試不直接放進快照讓後面的計算自己略過，是因為審 MR 往上追會追到一堆呼叫它的測試，測試裡的 `<Route>`、假的 `fetch`、整合測試的 SQL 也會變成頁面、外部服務和資料表；在一個地方分出去，後面的程式都不用管測試。

**代價**

- 分析變慢：C# 要多 build 測試專案，TypeScript 要多讀測試檔，core 為了覆蓋率多建一張含測試的程式圖。IMS 架構分析整體約 440 秒；沒有量改之前的時間。
- 測試專案 build 不過時，那個專案照 extractor 的規則標成 `skipped`，它的測試就不算覆蓋，畫面不會特別提醒。
- 測試檔 import 了但沒真的用到的東西，也會被算成有測試；一個測試檔測了哪些，以「它引用到的」為準，不是以真的執行到的為準。
- 認測試靠路徑和專案名稱；放在一般資料夾、不叫 `*.test.*` 的測試，或不照 `.Tests` 命名的 C# 測試專案，會被當成正式程式。
- 舊版 digua 做的報告，測試覆蓋照舊是假的，要重新分析才會更新。

**落點**　`extractors/typescript/src/collectors/source-context.ts` 的 `isTestFile`、`TEST_DIRECTORY_NAMES`；`source-walker.ts` 的 `walkTestFile`、`addDeclaredSymbol`、`TEST_FILE_SYMBOL`；`extractors/typescript/test/specs/calls/symbols.test.ts`、`extractors/typescript/test/specs/pages/symbols.test.ts`、`extractors/typescript/test/specs/request-links/symbols.test.ts`、`extractors/typescript/test/specs/test-coverage/symbols.test.ts`；`extractors/csharp/src/Digua.Extractor.CSharp/Reader/ProjectDiscovery.cs` 的 `FindProjects`；`fixtures/csharp/call-graph/Shop.Tests`；`extractors/csharp/tests/Digua.Extractor.CSharp.Tests/Specs/TestCoverage/TestProjects.cs`；`crates/core/src/view/architecture/test_split.rs` 的 `strip_tests`、`collect_test_classes`、`is_test_reference`；`test_coverage_builder.rs` 的 `build_test_coverage`；`architecture_builder.rs` 的 `build_architecture_view`；`view_builder.rs` 的 `build_architecture`；`report_inputs.rs`、`report_extensions.rs` 的 `test_classes`；`crates/cli/src/analyze_arguments.rs` 的 `split_tests`；`crates/core/tests/specs/test_coverage/hidden_tests.rs`、`crates/core/tests/specs/test_coverage/rendered_components.rs`

## 9.122 專案概況寫架構報告的 branch、commit 和 commit 日期，不寫「多久以前做的」

> 補 9.72 起始頁工作台裡的「專案概況」。

**決定**　專案概況標題旁邊原本寫「{時間}的架構」（例如「昨天的架構」），時間是報告做好的時間。改成直接寫這份架構報告的 head branch、短 commit 和那個 commit 的日期，例如「develop 3ef91e9 · 2026-12-11」。`POST /api/reports` 列出的每份報告多三個欄位：`head_branch`（`source.json` 的 `request.head`，畫面拿掉開頭的 `origin/`）、`head_sha`、`committed_at`（列清單時對 repo 跑 `git log -1 --format=%ct <head_sha>` 讀 commit 時間）。拿不到的部分就不寫：舊報告沒記 `request` 就沒有 branch，commit 已經不在 repo 裡（被 gc 掉、repo 搬走）就沒有日期。最近開過的報告那一欄照舊寫多久以前打開過。

**為什麼**　使用者拿兩份同一個 repo 的報告比，以為 digua 把循環相依算多了：一份 2 個、一份 23 個。其實是後一份分析的 commit 比較舊（12/08，前一份是 12/11），IMS 在這中間拆掉了一批循環。「昨天的架構」只說報告是什麼時候做的，看不出分析的是哪一版程式。架構報告的內容跟著 commit 走，要寫的是 commit 和它的日期。

**代價**

- 列最近開過的報告時，每份報告多跑一次 `git log`，最多 8 次。
- commit 日期用的是 committer date，rebase 或 cherry-pick 過的 commit 會是改寫那天，不是第一次寫的那天。

**落點**　`crates/cli/src/git.rs` 的 `find_commit_time`、`run_git_present`；`saved_report.rs` 的 `SavedReport` 的 `head_branch`、`head_sha`、`committed_at` 與 `describe_report`；`viewer/src/start/saved-reports.ts` 的 `parseSavedReports`、`describeReportVersion`；`start-page.ts` 的 `stripRemote`；`components/StartProjectOverview.vue`

## 9.123 共同開頭不拿掉，改成淡色留在名字前面

> 補 9.103 的「矩陣的名字」：共同前綴照舊算，只改顯示方式。

**決定**　`shortenMatrixName` 多回一段 `head`，是拿掉的那段開頭（含後面的分隔符號）；`head`、`body`、`suffix` 接起來就是原本的名字。`MatrixRowName` 把 `head` 用跟副檔名一樣的淡色寫在 `body` 前面，不再整段拿掉。相依地圖的側欄、循環清單、關係清單都用這個元件。

**為什麼**　IMS 的 `Ims.Service/Report` 裡，側欄把 `ReportCatalogService` 寫成 `CatalogService`。「共同前綴：Report」只寫在中間畫布上方，側欄看不到，使用者拿側欄的名字去對程式找不到這個類別。淡色開頭讓名字跟程式對得起來，掃過去時要看的那段還是比較顯眼。

**代價**　名字變長，側欄和清單比較容易換行。

**落點**　`viewer/src/layout/matrix-names.ts` 的 `MatrixName.head`、`shortenMatrixName`；`components/MatrixRowName.vue`；`viewer/src/layout/matrix-names.test.ts`

## 9.124 檢核的項目放進最左邊的側欄，finding 依所在的層分組

> 檢核頁改成四項、不分類，循環不再依層分組，見 9.154。

> 畫面上的狀態字被 9.138 取代：只標「注意」，其他不標。檢查項目內部照舊分嚴重、注意、未覆蓋、過關，用來排順序。

> 取代 9.120 的上方卡片。

**決定**

- **檢查項目放在最左邊的側欄**：打開檢核時，最左邊的側欄（`LeftPanel`）換成 `ChecksSidebar`，跟相依地圖時放「本層導覽」一樣。項目照類別分組（相依、測試覆蓋、框架與規範），組內照嚴重、注意、未覆蓋排；每列寫狀態點、名稱、狀態文字、finding 數。過關的不分類別，收成一列「N 項過關」，點開才列出來；目前選的是過關項目時自動展開。類別測試覆蓋的數字放在側欄最下面。打開檢核時側欄如果收著，會自動打開。
- **finding 依層分組**：`groupFindings` 照 `scope` 分組，組名是層的完整路徑（拿掉 `backend:`、`frontend:` 這類區名）。最上層一組，沒有層的（測試覆蓋的類別）一組；只有一組時不畫組標題。循環依 `cycle_breaks` 的 `references`（拆幾條引用就斷）由少到多排，組照組裡最少的那個排，所以最好修的在最前面；每個循環寫「拆 N 條引用就斷」。組標題捲動時固定在上方，可以收合；finding 超過 50 筆時只展開第一組，搜尋時全部展開。搜尋框只要有 finding 就出現。
- **明細上方一行摘要**：分成兩組以上時寫「23 個循環，分在 23 層；拆 1 條引用就斷的有 6 個」，其他檢查寫「N 筆，分在 M 層」。
- 選了哪個項目、哪幾組展開，放在共用的 state（`selectedCheckId`、`openFindingGroups`），切到別的分頁再回來還在。

**為什麼**　使用者問檢查項目和 finding 越來越多時怎麼排。照 ui-ux-pro-max：上方卡片到七、八項就折成三排，擠掉明細的高度；`nav-hierarchy` 要主要、次要導覽分清楚，`avoid-mixed-patterns` 不要同一層又有側欄又有分頁。9.120 當初拿掉檢核自己的左欄，是因為跟最左邊的側欄並排成兩條；直接用最左邊那條，就還是一條左欄，項目再多也是往下長。finding 平鋪時，23 個循環散在 23 層看不出結構；分組加上「拆幾條就斷」的排序，打開就知道先修哪個（`progressive-disclosure`、`chip-collection-reflow` 的「收起來但可以點開，不藏」）。

**代價**

- 檢核的位置（選了哪項、展開哪幾組）還沒寫進網址，重新整理或貼連結會回到預設，見 11.47。
- finding 很多時沒有虛擬捲動，改成只展開第一組；一組裡面有上百筆時還是會一次畫出來。
- 打開檢核會把使用者收起來的側欄打開。

**落點**　`viewer/src/filter/check-nav.ts` 的 `buildCheckNav`；`filter/finding-groups.ts` 的 `groupFindings`、`countFindings`；`filter/architecture-guards.ts` 的 `GuardFinding.breakReferences`、`listCycleFindings`；`composables/useReviewState.ts` 的 `useGuardsState`（`selectedCheckId`、`openFindingGroups`、`selectCheck`、`markFindingGroupOpen`、`openScreen`）；`components/ChecksSidebar.vue`、`ChecksFindingGroups.vue`、`ChecksDetailPanel.vue`、`ChecksPane.vue`、`ChecksFindingRow.vue`、`LeftPanel.vue`、`checks-pane.css`；`viewer/e2e/architecture.e2e.ts`

## 9.125 測試透過 GraphQL 字串或畫出頁面間接測到的類別，也算有測試

> 補 9.121：測試覆蓋原本只認測試直接引用到的類別。

**決定**

- **C# 測試裡的 GraphQL 字串記成請求**：C# extractor 新增 `GraphqlTestRequestCollector`，只看測試專案（組件名最後一段是 `test`、`tests`、`spec`、`specs`、`e2e`，或以 `Tests`、`Test` 結尾，跟 core 的 `is_test_project_name` 同一條規則）。每個字串常值和插值字串都試著當成 GraphQL 讀：讀不成時包上一層 `{ }` 再讀一次（測試常只寫 selection，交給輔助函式包大括號）；插值的洞先換成空字串，讀不成再換成 `null`。至少要有一個根欄位帶參數或子欄位才算，`"hello world"` 這種字不算。讀到的請求跟前端 GraphQL 請求一樣寫進快照的 `outbound_requests`（`root_fields`、含 fragment 展開的 `nested_fields`），從用到這個字串的方法送出；字串寫在欄位常數裡時，從同一個型別裡讀這個常數的方法送出。core 的 `link_requests` 照前端的方式把它們接到後端的 resolver 和 `*Node`，測試類別因此「用到」這些後端類別。GraphQL 用 extractor 裡自己寫的小 parser 解析（`GraphqlTokens`、`GraphqlParser`、`GraphqlDocumentReader`），只解析找欄位需要的結構，不另外加 NuGet 套件。
- **測試用到的類別直接畫出的類別，也算有測試**：core 新增 `collect_rendered_classes`，從含測試的完整快照讀 `renders` 邊，算出每個類別畫出（含延遲載入）哪些類別，跟測試類別一起交給 `build_test_coverage`。測試直接用到一個正式類別時，這個類別直接畫出的正式類別也算被這支測試涵蓋，只往下一層，不再往下追。
- **延遲載入挑具名 export 也接得上**：TS extractor 遇到 `import('./x.tsx').then((m) => m.Page)` 或解構時，照路由那邊同一套規則（抽到 `import-picks.ts` 的 `findPickedExports`）接到挑的那個 export，沒挑時才接 `default`。原本一般的 `import()` 只接 `default`，IMS 的 `routes.tsx` 到各頁面之間因此沒有線。

**為什麼**　IMS 的報告說 62 個關鍵類別沒有測試，其中 46 個是後端的 GraphQL 入口、13 個是前端的頁面，但它們其實有測：後端的整合測試送 GraphQL 字串給伺服器（例如 `ReportSummaryGraphQLTests`），前端的測試 import `routes.tsx`、用 `createMemoryRouter` 打開網址。兩種都沒有直接寫到類別名稱，所以只認直接引用的覆蓋率把它們算成沒測，使用者看到「一堆都沒測」。同一個 commit（`3ef91e997`）改完之後，類別測試覆蓋從 1604 / 4638（35%）變成 1997 / 4638（43%），多出來的 393 個裡 43 個是後端、350 個是前端；關鍵類別沒測試從 62 個剩 6 個，剩下的是 `CheckSheetPrintQueries`、`ReportMetricGroupNode`、`FormInstanceMesUpdatedAtNode` 三個沒有 GraphQL 測試碰到的入口，兩個 `Program`，和 `ReportSyncQueueRows`。

**代價**

- 算得比較寬：測試打開路由表裡的一個網址，路由表延遲載入的每一頁都算有測，不管測試有沒有打開那一頁；測試畫出一個元件，它直接畫出的元件也都算有測。跟 9.121「以引用到的為準」是同一種近似。
- 只往下一層：頁面底下再畫出的元件，要有自己的測試或被測試直接用到才算。一開始順著 `renders` 一路往下追，IMS 的 `overviewPage.test.tsx` 一支測試就讓 722 個前端類別（全部 3241 個）算有測，因為它用到的 `SystemsPage` 和路由表往下幾乎畫到整個前端；只追一層就夠把路由表延遲載入的頁面接上。
- 只認寫在 C# 字串裡的 GraphQL。放在 `.graphql` 檔、資源檔，或用 `StringBuilder` 拼出來的查詢讀不到；整段是參數傳進來的（例如輔助函式裡的 `$"{{ {selection} }}"`）不算，要等呼叫它的地方寫出字串才算。
- 正式程式裡的 GraphQL 字串不讀，後端呼叫別的 GraphQL 服務照舊不會變成請求。
- 測試專案的判斷規則在 Rust（`is_test_project_name`）和 C#（`GraphqlTestRequestCollector.IsTestProjectName`）各寫一份，改一邊要記得改另一邊。
- 自己寫的 GraphQL parser 只檢查語法夠不夠找欄位；參數值和變數定義只跳過不驗證，少數不合法的字串可能被當成 GraphQL。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/GraphqlTestRequestCollector.cs`、`GraphqlDocumentReader.cs`、`GraphqlParser.cs`、`GraphqlTokens.cs`、`GraphqlToken.cs`、`GraphqlTokenKind.cs`、`GraphqlSelection.cs`、`GraphqlSelectionKind.cs`、`GraphqlDefinition.cs`、`GraphqlOperationTarget.cs`、`CollectorSet.cs`；`Snapshot/OutboundRequestEntry.cs`、`SnapshotBuilder.cs` 的 `AddOutboundRequest`、`SnapshotDocument.cs`；`fixtures/csharp/call-graph/Shop.Tests/CatalogGraphqlTests.cs`；`extractors/csharp/tests/Digua.Extractor.CSharp.Tests/Specs/TestCoverage/GraphqlTestRequests.cs`、`extractors/csharp/tests/Digua.Extractor.CSharp.Tests/Specs/TestCoverage/ProductionGraphql.cs`；`extractors/typescript/src/collectors/import-picks.ts` 的 `findPickedExports`、`reference-collector.ts` 的 `recordImportedExports`、`lazy-routes.ts`；`extractors/typescript/test/specs/pages/routes.test.ts`；`crates/core/src/view/architecture/rendered_classes.rs` 的 `collect_rendered_classes`；`test_coverage_builder.rs` 的 `build_test_coverage`、`add_rendered_classes`；`architecture_builder.rs` 的 `build_architecture_view`；`report_inputs.rs`、`report_extensions.rs` 的 `rendered_classes`；`crates/cli/src/analyze_arguments.rs` 的 `split_tests`；`crates/core/tests/specs/test_coverage/rendered_children.rs`、`rendered_classes.rs`

## 9.126 25 個單元以上才自動切到探索，切換時畫面上方寫出原因

> 補 9.112：門檻從「超過 15 個」改成「25 個以上」，並且不再無聲切換。

**決定**　`EXPLORER_UNIT_THRESHOLD`（原本的 `MATRIX_UNIT_THRESHOLD`）從 15 改成 25，比較改成「大於等於」：展開的一層有 25 個以上單元才預設用探索，24 個以下照樣畫成圖。自動切到探索時（網址沒有寫 `matrix`，這一層的預設又是探索，`isDefaultExplorer`），探索畫面最上方多一條說明列：「這一層有 38 個單元，25 個以上預設用探索。」旁邊一顆「改看整張圖」直接切回圖。說明列一直留著，不會自己消失，用 `role="status"`、`aria-live="polite"` 讓螢幕閱讀器念出來但不搶焦點。自己按「探索」切過去的（網址寫了 `matrix=2`）不顯示。「圖｜探索」切換鈕上不另外標「自動」。

**為什麼**　使用者覺得超過 15 個就切到探索太早，而且切換時畫面沒有任何說明，像是偷偷換掉。照 ui-ux-pro-max：toast 要在 3 到 5 秒後自己消失（`toast-dismiss`），看卡片的時候很容易錯過；每次問要不要切換會被習慣性按掉。改成照 `undo-support` 的做法：先照預設切換，同時留一個一鍵改回的按鈕，說明寫在切換發生的那一層畫面上。

**代價**

- 從圖切回探索時，網址回到預設（不寫 `matrix`），說明列會再出現一次。
- 24 個單元的層畫成圖時卡片很多，線比以前容易擠。

**落點**　`viewer/src/filter/dependency-level.ts` 的 `EXPLORER_UNIT_THRESHOLD`、`selectDefaultLayout`；`viewer/src/place/place.ts` 的 `isDefaultExplorer`；`viewer/src/components/DependencyExplorerView.vue`、`dependency-explorer.css` 的 `.explorer-auto-note`；`viewer/src/i18n/*/dependency.ts` 的 `explorer.autoNote`、`explorer.showGraph`；`viewer/src/specs/cycles/dependency-level.test.ts`、`viewer/src/specs/dependency-map/dependency-level.test.ts`、`viewer/src/place/place.test.ts`、`viewer/e2e/architecture.e2e.ts`

## 9.127 拿掉 `.digua/architecture.yml`，邊界防線改成照 dependency-cruiser 規則逐一判斷每個 import

> 地圖上的「邊界防線」改叫「相依規則」，檢核頁的明細見 9.154。

> 畫面上的狀態字被 9.138 取代：只標「注意」，其他不標。檢查項目內部照舊分嚴重、注意、未覆蓋、過關，用來排順序。

> 取代 9.81 的宣告分層；「邊界防線」原本靠名字比對，改成看規則真的檢查了哪些 import。

> 後端專案之間的線改由 `ProjectReference` 檢查，見 9.128；下面「後端的線一律算沒有守住」只剩同一個專案裡的線。

> ArchUnitNET、NetArchTest 照標準寫法、參數是常數的規則讀得出方向了，見 9.129；下面「ArchUnitNET、NetArchTest 讀不出方向」只剩不照標準寫法的。

**決定**

- **拿掉 `.digua/architecture.yml`**：cli 不再讀它，core 的 `DeclaredLayers`、`ArchitectureConfig`、`ArchitectureConfigFile`、`ArchitectureConfigCoverage`、單元上的 `layer`、`coverage.architecture_config`、`schemas/architecture-config.schema.json` 一起拿掉。畫面上「第 N 層」的標籤也拿掉。
- **TypeScript extractor 讀 dependency-cruiser 規則**：每個前端專案從它的資料夾往上找 `.dependency-cruiser.cjs`、`.js`、`.json`，在 Node 的 `vm` 裡執行（不給 `require`、`process`、檔案和網路，限時 1 秒），讀出 `forbidden`。條件只有 `path`、`pathNot` 的規則才拿來判斷；有 `circular`、`dependencyTypes` 這類條件、`severity: 'off'`，或 regex 寫錯的列在 `skipped_rules`。設定檔要 `require` 別的檔、執行出錯時整份標 `unreadable`。
- **逐一判斷每個 import**：對每個正式程式檔（不含測試）的 `import`、`export … from`、`import()`、`require`，用設定檔所在資料夾的相對路徑套 JS 的 regex（所以 lookahead、`$1` 照 dependency-cruiser 的意思）。一條規則「檢查」A → B 的意思是 A 落在 `from` 裡、B 落在 `to.path` 裡；B 又不在 `to.pathNot` 裡就是違反。結果照設定檔、規則分組寫進快照的 `boundary_configs`。
- **core 彙整到線上**：`BoundaryIndex` 把檢查結果整理成「一對類別被哪幾條規則檢查、違反哪幾條」。相依地圖每條線查它底下所有類別對：每一對都有規則檢查時，`rules` 寫上這些規則；有一對違反時 `violation` 為真、`violated_rules` 寫上是哪幾條。`DependencyMap` 多 `boundary_rules`（線上的數字指向它）和 `boundary_configs`。
- **畫面**：「邊界防線」綠的線就是 `rules` 有值的線，停在線上寫出是哪幾條規則；線的明細列出規則名稱、說明、設定檔，和被違反的規則。檢核頁「分層與相依邊界」：有違反是嚴重，有設定檔讀不出來是注意，讀到規則沒有違反是過關，只有讀不出方向的來源（ArchUnitNET、NetArchTest、xtask）是未覆蓋並寫明讀不出管哪些線。違反的項目寫出違反哪條規則。
- **認架構測試改成看完整的字**：cli 和 viewer 都把檔名切成字（駝峰、`.`、`-`、`_`），有 `arch`、`architecture`、`layers`、`boundaries`、`dependency`、`dependencies` 這類完整的字，或 `graph rules`、`code rules`、`design rules` 才算，不再用子字串；拿掉 `guard`。單數的 `layer`、`boundary` 要在檔名開頭（`LayerTests.cs`），或接在 `module`、`project`、`import` 後面（`ModuleBoundaryTests.cs`）才算：IMS 的 `MesCloseBoundaryTests.cs`、`ErrorBoundary.test.tsx`、`useFloatingLayer.test.tsx` 都不是架構測試，原本卻被列進去。一個測試檔最多列 200 條規則，原本 16 條會漏。

**為什麼**　使用者問 IMS 的邊界防線是不是真的每條線都有擋。原本只要線的任一端（含上層資料夾）的名字出現在任何一份規則來源的「涵蓋範圍」裡就算守住，不看方向；ArchUnitNET 的涵蓋範圍是測試專案參考了哪些專案，dependency-cruiser 的是設定檔提到哪些頂層資料夾，兩端都有宣告分層時又直接算守住。結果 IMS 的 16183 條線有 16181 條是綠的。另外 `Search` 裡有 `arch`、輸入驗證的 `InputGuardTests` 有 `guard`，一堆搜尋和驗證測試被當成架構測試。使用者決定廢掉 digua 自己的 `architecture.yml`，只認專案真的寫了的規則；IMS 的 dependency-cruiser 設定用常數和 `forbid()`、`layer()` 這類函式組出規則，只看文字讀不出方向，使用者選了在 `vm` 裡執行、不給 `require`。

**代價**

- 只讀得出 dependency-cruiser。ArchUnitNET、NetArchTest 的規則寫成程式（IMS 是自己的 `CodeDependencies.ListDependencies(...)` 和 regex），讀不出管哪個方向，後端的線一律算沒有守住，只在檢核頁列出來源。
- 透過 `index.ts` 這類集中出口 import 時，dependency-cruiser 看到的是 A → `index.ts`，類別之間的引用卻接到真正的檔案，這一對在檢查結果裡找不到，整條線算沒有守住。只會少算，不會多算。
- 一條線底下只要有一對沒被檢查，整條線就不算守住。digua 的線包含不是 import 的引用（例如呼叫傳進來的物件上的方法，型別定義在別的資料夾），dependency-cruiser 只看 import，這種引用永遠不會被檢查：IMS 的 `components → model` 有 61 對 import 都被 `layer-components` 檢查，只因為 `useSignerSuggestions.ts` 呼叫了 `model/fieldRules.ts` 的型別上的方法、卻沒有 import 它，整條線算沒有守住。
- 改完之後，IMS（`3ef91e997`）讀到 65 條規則、略過 3 條（`no-circular` 和兩條 `reachable`），16218 條線裡有 10292 條是綠的，全部在前端；後端 0 條；沒有違反（IMS 在 CI 跑 dependency-cruiser）。改之前是 16181 條。
- `vm` 不是完整的安全沙箱，設定檔還是被執行了，跟 C# extractor 跑 `dotnet build` 一樣只對信任的 repo 跑（第 8 章）。設定檔 `require` 別的檔就整份讀不出來。
- 舊的報告裡沒有 `boundary_rules`，要重新分析，邊界防線才會有線是綠的。

**落點**　`extractors/typescript/src/collectors/boundary-config.ts` 的 `findBoundaryConfigPath`、`readBoundaryConfig`；`boundary-checks.ts` 的 `listFileImports`、`checkRule`；`source-walker.ts` 的 `collectBoundaryChecks`；`snapshot/snapshot-model.ts` 的 `BoundaryConfigEntry`；`extractors/typescript/test/specs/boundary-rules/boundary-rules.test.ts`；`schemas/snapshot.schema.json` 的 `boundary_configs`；`crates/core/src/schema/boundary_config.rs`、`boundary_rule.rs`、`boundary_check.rs`、`boundary_config_status.rs`；`crates/core/src/view/architecture/boundary_index.rs` 的 `BoundaryIndex`、`boundary_verdict.rs`、`boundary_rule_summary.rs`、`boundary_config_summary.rs`；`dependency_map_builder.rs` 的 `mark_boundary_edges`；`scoped_edges.rs` 的 `list_class_pairs`；`dependency_edge.rs` 的 `rules`、`violated_rules`；`dependency_map.rs` 的 `boundary_rules`、`boundary_configs`；`crates/core/src/query/dependency_answer.rs`；`schemas/view-data.schema.json`；`crates/core/tests/specs/boundary_rules/guarded_lines.rs`、`crates/core/tests/specs/boundary_rules/violated_lines.rs`、`view_schema.rs`；`crates/cli/src/guard_sources.rs` 的 `is_architecture_test_name`；`crates/cli/tests/specs/queries/map_levels.rs`；`viewer/src/filter/edge-guards.ts`、`architecture-guards.ts` 的 `readBoundaryState`、`resolveBoundaryStatus`、`describeBoundarySummary`；`viewer/src/view-data/class-uses.ts` 的 `isArchitectureTestName`；`viewer/src/components/DependencyCanvas.vue`、`DependencyEdgeDetails.vue`、`DependencyTrail.vue`

## 9.128 後端專案之間的線，算被 `ProjectReference` 檢查

**決定**

- **C# extractor 交出每個專案參考了哪些專案**：快照的 `projects` 每一筆多一個 `references`，列出這個專案編譯時參考到的 repo 內專案（組件名稱）。資料取自 Roslyn 的 `CompilationReference`，也就是重播 `dotnet build` 時 csc 實際拿到的參考，傳遞參考、`DisableTransitiveProjectReferences` 都已經照 MSBuild 算好；NuGet 套件和框架不列。沒有參考的專案不寫這個欄位。
- **每個有參考的專案算一條邊界規則**：工具是 `ProjectReference`，設定檔是那個 `.csproj`，名稱是 `ProjectReference`，說明寫 `Ims.Api → Ims.Core, Ims.Service`。檢核頁的設定檔清單也多一筆，狀態是讀得出來。
- **怎麼算「檢查」**：一對類別分屬兩個專案，而且目標專案在起點專案的參考清單裡，這一對就算被起點專案那條規則檢查。同一個專案裡的兩個類別一律不算，就算清單裡出現自己也一樣。這種規則不會有違反：程式能編譯，就一定照參考的方向。
- **類別屬於哪個專案**：`dependency_map_builder.rs` 用系統地圖每個成員的位置（`MemberPlacement` 的 `project_index`）對出類別的組件名稱，交給 `BoundaryIndex`。

**為什麼**　9.127 之後 IMS 後端的線一條綠的都沒有，使用者問後端的邊界是不是都沒有測試在擋。專案之間其實一直有編譯器在擋：沒參考就用不到，兩個專案也不能互相參考，所以反方向一定編譯不過。這跟 dependency-cruiser 的規則一樣是「真的會擋下來的東西」，使用者決定直接當成邊界規則，跟 dependency-cruiser 用同一種綠色。從 Roslyn 拿參考而不是解析 `.csproj`，是因為傳遞參考、條件式的 `ItemGroup`、`Directory.Build.props` 都要照 MSBuild 的規則算，csc 拿到的那份就是算完的結果。

**代價**

- `ProjectReference` 是「允許清單」，不是「禁止清單」：有人在 `.csproj` 多加一行參考，原本不該有的方向就合法了，digua 照樣標綠。它保證的是不會反過來、專案之間沒有循環，不保證方向是設計上要的。
- 同一個專案裡資料夾之間的線，編譯器管不到，照舊要靠 dependency-cruiser 或讀得出方向的架構測試。
- 改完之後，IMS（`967b4031a`）讀到 4 條 `ProjectReference` 規則；後端 580 條線裡有 290 條是綠的，全部是專案之間的線，剩下 290 條全是同一個專案裡資料夾之間的線。
- 舊的報告沒有 `references`，要重新分析；extractor 改版會讓起始頁自動重跑（9.93）。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Reader/BuildReplayReader.cs` 的 `ListReferencedProjects`，`Reader/ProjectResult.cs`，`Snapshot/ProjectEntry.cs`，`ExtractionRun.cs` 的 `AddProjects`；`extractors/csharp/tests/Digua.Extractor.CSharp.Tests/ProjectReferenceTests.cs`；`schemas/snapshot.schema.json` 的 `project.references`；`crates/core/src/schema/project_entry.rs`；`crates/core/src/view/architecture/boundary_index.rs` 的 `BoundaryIndex::new`、`add_project_references`、`find_reference_covering`；`dependency_map_builder.rs` 的 `map_class_assemblies`；`crates/core/tests/specs/boundary_rules/project_references.rs`；`viewer/src/i18n/*/guards.ts` 的 `checks.boundaries.description`

## 9.129 測試裡用 ArchUnitNET、NetArchTest 標準寫法寫的規則，換成 namespace 判斷每一對類別

**決定**

- **只讀兩套工具本身的 fluent 寫法**：C# extractor 的 `ArchitectureRuleCollector` 找出每一串最後一步是 ArchUnitNET 或 NetArchTest 方法的呼叫（看方法所在的 namespace 開頭是 `ArchUnitNET` 或 `NetArchTest`），攤開成一步一步，再照工具各自的讀法拆出「哪些 namespace」和「不能用／只能用哪些 namespace」：
  - ArchUnitNET：`Types()`（或 `Classes()` 等）→ `That()` → `ResideInNamespace`、`ResideInNamespaceOrBelow`、`ResideInNamespaceMatching`，用 `And()`、`Or()` 接 → `Should().NotDependOnAny(…)`、`NotDependOnAnyTypesThat()…`、`ShouldNot().DependOnAny(…)` 算「不能用」，`OnlyDependOn(…)`、`OnlyDependOnTypesThat()…` 算「只能用」。`NotDependOnAny` 的參數可以是寫在別處的欄位或區域變數（`Types().That()….As("Forms")`），`Because(…)` 的文字當說明。
  - NetArchTest：`Types.InAssembly(…)` → `That()` → `ResideInNamespace`、`ResideInNamespaceMatching` → `ShouldNot().HaveDependencyOn(Any)(…)`、`Should().NotHaveDependencyOn(Any)(…)` 算「不能用」，`Should().OnlyHaveDependenciesOn(…)` 算「只能用」。
- **比對照工具自己的意思**（2026-12-15 在 ArchUnitNET 0.13.5、NetArchTest 1.3.2 實測）：ArchUnitNET 的 `ResideInNamespace` 要完全相同，`OrBelow` 是相同或在底下（照段落切）；NetArchTest 的 `ResideInNamespace` 是字串開頭相同、不看段落，`HaveDependencyOn` 是相同或在底下；兩套的 `Matching` 都是 regex 對到一段就算。extractor 用 .NET 的 regex 把規則換成 repo 裡實際有的 namespace 清單，快照的規則多一個 `namespaces`（`mode` 是 `forbid` 或 `only`，加上 `from`、`to`），core 不用再跑 regex。
- **參數只追語言層的常數**（`ConstantText`）：字串常數、`const`、插值、相加、只指定一次的區域變數、`static readonly` 欄位、`[GeneratedRegex(...)]` 方法或 `new Regex(...)` 欄位的 `.ToString()`，以及 xUnit `[InlineData]`、NUnit `[TestCase]`、MSTest `[DataRow]` 帶進來的參數，每一組資料列各算一條規則，名稱後面加上參數，例如 `EngineRules.Forms_DoNotUseEachOther(Orders, Returns)`。參數不往呼叫端追。
- **讀不出來的照樣列出來**：條件不只 namespace（例如 `HaveNameEndingWith`）、參數不是常數、沒有 `That()`、一條規則接了好幾個條件，或用了其他相依條件，寫進 `skipped_rules`，格式是「規則名稱: 原因」。不是相依規則的串接（命名規則之類）不列。
- **core 怎麼判斷**：`BoundaryIndex` 用每張類別卡的組件和 namespace（`ClassOrigin`，取自系統地圖上成員的位置）。一對類別的起點 namespace 在規則的 `from` 裡時：「不能用」的規則在終點 namespace 落在 `to` 裡時才算檢查，同時算違反；「只能用」的規則一律算檢查，終點不在 `to` 裡就算違反。跟 dependency-cruiser、`ProjectReference` 一樣，一條線底下每一對都有規則檢查才算守住。

**為什麼**　使用者在後端 namespace 之間用 ArchUnitNET 擋邊界，9.127 之後這些規則讀不出方向，後端資料夾之間的線一律算沒有守住。使用者要求讀法換到任何專案都要讀得到，所以不支援 IMS 自己包的 `CodeDependencies.ListDependencies(...)`，只讀兩套工具本身的寫法，IMS 會改寫成標準寫法。參數不往呼叫端追，是因為包裝函式被呼叫好幾次時，各次的參數會被併在一起，例如 `Forbid("A", "B")`、`Forbid("C", "D")` 會變成「A、C 不能用 B、D」，規則就錯了；常數、`[GeneratedRegex]`、資料列都是語言或測試框架本身的寫法，換到哪個專案意思都一樣。換成 namespace 清單的工作放在 extractor，是因為 regex 要照 .NET 的語法跑，core 用 Rust 的 regex 會跟 ArchUnitNET 的結果對不上。

**代價**

- 規則只看 namespace。用型別名稱、繼承、attribute 挑型別的規則都讀不出來，只列在略過的清單裡。
- 違反是 digua 用自己的邊算的：ArchUnitNET 看的是 IL 裡所有的相依，digua 的邊只有呼叫、引用一個值、實作、覆寫這幾種，欄位或參數的型別、`typeof` 這類只出現在宣告裡的相依不算，所以 digua 標出的違反只會比真的跑測試少。「只能用」的規則照字面算：連同一個 namespace 裡的類別互相用到也算違反，跟 ArchUnitNET 一樣。
- `NetArchTest` 的 `HaveDependencyOn` 寫的是型別全名時，對不到任何 namespace，這條規則什麼都不檢查。
- 規則要寫在有被分析的測試專案裡；測試專案 build 失敗時它的規則讀不到，跟其他 C# 程式一樣標在 `projects` 的略過原因裡。
- IMS（`967b4031a`）的後端規則都包在 `CodeDependencies` 裡，改寫成標準寫法之前，後端 namespace 之間的線照舊沒有守住。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/ArchitectureRuleCollector.cs`、`ArchUnitNetRules.cs`、`NetArchTestRules.cs`、`PredicateReader.cs`、`ConstantText.cs`、`DataRows.cs`、`FluentChain.cs`、`FluentStep.cs`、`NamespaceMatcher.cs`、`NamespaceMatchKind.cs`、`NamespaceSelection.cs`、`RuleReading.cs`、`RuleReadResult.cs`；`Snapshot/BoundaryConfigEntry.cs`、`BoundaryRuleEntry.cs`、`NamespaceRuleEntry.cs`；`fixtures/csharp/architecture-rules/`；`extractors/csharp/tests/Digua.Extractor.CSharp.Tests/Specs/BoundaryRules/ArchUnitRules.cs`、`extractors/csharp/tests/Digua.Extractor.CSharp.Tests/Specs/BoundaryRules/NetArchTestRules.cs`、`extractors/csharp/tests/Digua.Extractor.CSharp.Tests/Specs/BoundaryRules/UnreadableRules.cs`；`schemas/snapshot.schema.json` 的 `namespace_rule`；`crates/core/src/schema/namespace_rule.rs`、`namespace_rule_mode.rs`；`crates/core/src/view/architecture/boundary_index.rs` 的 `judge_namespaces`、`class_origin.rs`，`dependency_map_builder.rs` 的 `map_class_origins`；`crates/core/tests/specs/boundary_rules/forbidden_namespaces.rs`、`crates/core/tests/specs/boundary_rules/allowed_namespaces.rs`；`crates/cli/tests/specs/boundary_rules/forbidden_namespaces.rs`；`viewer/src/i18n/*/guards.ts`

## 9.130 檢核頁列出專案 lint 設定裡的複雜度規則，門檻由各專案設定

> 檢核頁的「程式複雜度」併進「程式碼規則」，見 9.154。讀設定檔的方式不變。

> 畫面上的狀態字被 9.138 取代：只標「注意」，其他不標。檢查項目內部照舊分嚴重、注意、未覆蓋、過關，用來排順序。

**決定**

- **只讀標準工具的標準設定格式**（`complexity_scan.rs` 的 `load_complexity_rules`）：
  - oxlint 的 `.oxlintrc.json`（檔名以它結尾的都算）、ESLint 的 `.eslintrc.json`、`.eslintrc`：照 JSON 讀，先拿掉註解和結尾多的逗號。`rules` 是整份設定都套用的規則，`overrides` 每一塊帶自己的 `files`。
  - ESLint 的 `eslint.config.*`、`.eslintrc.*`（JS）：不執行，只找規則名稱後面的字面值（有沒有加引號都認），值是常數或變數就略過。規則所在的那一塊有寫 `files` 就照它算範圍（`lint_script_scope.rs`）；`files` 用變數寫的，範圍列出變數名稱；`**/*.ts`、`src/**/*.{ts,tsx}` 這種只看副檔名的算整份設定。
  - C# 的 `.editorconfig`、`.globalconfig`：讀 `dotnet_diagnostic.<規則>.severity`，`[*.cs]`、`[*]` 這類整個專案的區段算整份設定，其他區段的 glob 寫進 `files`。CA1502 的門檻取 repo 裡任何一份 `CodeMetricsConfig.txt`（`CA1502: 10` 或 `CA1502(Method): 10`）。
- **認哪些規則**（`lint_complexity.rs` 的 `LINT_RULES`、`dotnet_complexity.rs` 的 `DOTNET_RULES`）：JS 是 `complexity`、`sonarjs/cognitive-complexity`、`max-depth`、`max-statements`、`max-lines-per-function`、`max-lines`、`max-params`（oxlint 的 `eslint/` 前綴拿掉）；C# 是 CA1502、Sonar 的 S1541、S3776、S134、S138、S104、S107。每條規則記下量的是什麼（圈複雜度、認知複雜度、巢狀深度、陳述式數、函式行數、檔案行數、參數數量）。
- **門檻和嚴重度照設定**：設定寫了門檻就用它；沒寫就用工具的預設值，並標 `default_threshold`。嚴重度 `error`／`deny`／2 算擋下，`warn`／`warning`／1 算警告，其他算關掉。整份設定都關掉的規則不列；只在某些路徑關掉的列成 `off`，畫面寫成「在哪些路徑關掉」。
- **ViewData**：`coverage.complexity_rules`（`ComplexityRule`：區域、工具、設定檔、規則、量什麼、嚴重度、門檻、是不是預設、套用路徑）。lint 設定歸前端，`.editorconfig` 歸後端。
- **檢核頁「程式複雜度」**（`viewer/src/filter/complexity-guards.ts` 的 `buildComplexityCheck`）：放在「框架與規範」分類。有程式的每一區（前端看有沒有前端專案，後端看有沒有 C# 專案）都有沒關掉的規則算過關；有規則但某一區沒有算注意；一條都沒有，或只有關掉的，算沒有覆蓋。有程式卻沒有規則的那一區，在來源清單最前面列一塊「後端：沒有設定」（「沒有設定」用注意的橘色），底下直接寫為什麼標成注意、可以設哪些規則（`buildMissingGroup`、`GuardSourceGroup.missingHint`），不用回頭對摘要才知道原因。來源照前端、後端分組，每份設定檔一張表（`complexity-sheet.ts` 的 `buildComplexitySheets`、`ChecksComplexityCard.vue`、`ChecksComplexityLimits.vue`）：一個指標一列，照檔案行數、函式行數、陳述式數、巢狀深度、參數數量、認知複雜度、圈複雜度排；左邊是指標名（下面小字寫規則名），右邊是帶單位的上限（「300 行」「3 層」），工具預設的門檻後面註明。同一條規則在某些路徑另設的上限，縮排放在同一列底下，寫「只套用在 …」。每條規則的嚴重度都一樣時，只在設定檔名旁邊寫一次（「每條規則超過都會擋下」），不一樣才每列各寫；擋下用中性的框，不用紅色，因為有擋是好事。關掉的規則照路徑合併，左欄一行一個路徑，右欄寫不檢查哪些指標，有檢查的指標全部關掉時寫「全部指標」。原本每條規則寫成一句「認知複雜度（sonarjs/cognitive-complexity）上限 15，超過就擋下，只套用在 …」，同一組測試路徑重複出現六次，使用者覺得難讀。原本「框架與規範防呆」裡的 `sonarjs/cognitive-complexity`、`max-depth`、`max-lines` 移到這一項。
- **repo 只走訪一次**：原本 `guard_sources.rs` 自己走訪 repo，改成 `repo_file.rs` 的 `RepoFile::list` 列一次，防線來源和複雜度規則都從這份清單讀。
- **讀設定檔的共用部分往下移**（9.143 加了第二種讀同樣設定檔的檢核）：認檔名放 `lint_config_file.rs` 的 `LintConfigFile::find`；拿掉 JSON 註解和多的逗號、`rules` 和 `overrides` 拆成一塊塊、嚴重度、JS 設定的字面值放 `lint_config_text.rs`；`.editorconfig` 的區段和 `dotnet_diagnostic.<規則>.severity` 放 `editorconfig_text.rs` 的 `list_diagnostic_settings`。讀法沒有變。

**為什麼**　使用者問複雜度要不要列入檢核、門檻是誰規定的。門檻沒有通用標準，各工具預設就不同（ESLint 的 `complexity` 是 20、CA1502 是 25），所以照 9.127、9.129 的原則：只認專案自己用標準工具設定的規則，digua 不自己訂門檻，也不自己算複雜度去判斷超標。讀法只看標準格式，換到任何專案都一樣讀得到（使用者明確要求）。不自己算複雜度，是因為各工具算法有差異（Sonar 和 oxlint 的認知複雜度實作就不同），digua 算出來的數字會跟專案自己的 lint 對不上；CI 用 lint 擋著的話 main 上本來就不會超標，digua 能補的是「哪裡沒擋、門檻多少、哪些路徑被關掉」。

**代價**

- ESLint 的 JS 設定只讀字面值：門檻寫成常數、從別的檔案 import、用函式組出規則的都讀不到。`files` 寫在外層、規則放在另一個變數裡再展開的，讀不出範圍，算整份設定。
- 只認上面列的規則名稱。`max-nested-callbacks`、`vue/max-template-depth`、CA1505（可維護性指數）這類沒有列入；`vue/max-template-depth` 照舊在「框架與規範防呆」。
- Sonar 的 S 規則要裝 SonarAnalyzer 才有作用，digua 只看 `.editorconfig` 有沒有設嚴重度，不檢查套件有沒有裝；Sonar 的門檻寫在 `SonarLint.xml` 時讀不到，一律算工具預設。`AnalysisMode`、`dotnet_analyzer_diagnostic.category-*` 這種一次開整類的設定也不算。
- 嚴重度只看設定檔：`warn` 的規則在 CI 有沒有被 `--deny-warnings`、`TreatWarningsAsErrors` 當成錯誤擋下，digua 不判斷，照設定寫「超過只警告」。
- `.editorconfig` 是一層層往下套用的，digua 不算哪一份套用到哪個專案，只照設定檔路徑列出來。
- 舊的報告沒有 `complexity_rules`，要重新分析才看得到。

**落點**　`crates/cli/src/complexity_scan.rs` 的 `load_complexity_rules`；`lint_complexity.rs` 的 `parse_lint_json`、`parse_lint_script`、`LINT_RULES`；`lint_config_file.rs` 的 `LintConfigFile`；`lint_config_text.rs` 的 `list_rule_blocks`、`parse_severity`、`find_script_values`；`lint_script_scope.rs` 的 `find_script_files`；`editorconfig_text.rs` 的 `list_diagnostic_settings`；`dotnet_complexity.rs` 的 `parse_editorconfig`、`parse_code_metrics`、`DOTNET_RULES`；`repo_file.rs` 的 `RepoFile`；`guard_sources.rs` 的 `load_guard_sources`；`guard_rules.rs` 的 `FRAMEWORK_ESLINT_RULES`；`analyze_arguments.rs` 的 `compose_extensions`；`crates/core/src/view/architecture/complexity_rule.rs`、`complexity_metric.rs`、`rule_severity.rs`；`crates/core/src/view/coverage.rs` 的 `complexity_rules`；`crates/core/tests/view_schema.rs`；`schemas/view-data.schema.json` 的 `complexity_rule`；`viewer/src/filter/complexity-guards.ts`、`complexity-sheet.ts`、`architecture-guards.ts` 的 `buildGuardChecks`；`viewer/src/components/ChecksComplexityCard.vue`、`ChecksComplexityLimits.vue`、`checks-complexity.css`；`viewer/src/i18n/*/guards.ts` 的 `complexity`

## 9.131 「找檔案或類別」也比對單字開頭、成員和路徑

**決定**　畫布標題列的搜尋（`viewer/src/filter/class-search.ts` 的 `findClasses`）原本只拿類別名或檔名做不分大小寫的連續子字串比對，改成：

- **比對方式**（`search-match.ts` 的 `isSearchMatch`）：字串裡直接有就算；拿掉空白、`_`、`-`、`.`、`/` 之後有也算；不然把名字照駝峰、底線、數字切成單字，查詢字能依序拆成幾個單字的開頭就算，中間可以跳過單字，每段至少兩個字（`localstorage` 對到 `localUnsavedStorage.ts`，`storage` 不會對到 `STORE_ANSWERS`）。查詢有空白時每個字都要對到，順序不拘。
- **找哪裡**：先找名字，名字對不到再找成員（`members`），再找路徑。排序是名字開頭相符、名字裡有、名字單字開頭、成員、路徑，同一級短的名字在前。成員對到的結果多一行寫出是哪個成員。
- 結果上限從 8 筆改成 20 筆，清單本來就可以捲動。

**為什麼**　使用者想找 localStorage 相關的程式，打 `localstorage` 什麼都找不到：相關的檔案叫 `localUnsavedStorage.ts`，類別裡的成員叫 `FormLocalUnsavedStorage`，連續子字串都對不到，而成員和路徑原本根本不比對。

**代價**

- 單字開頭的比對比較寬，可能多出不相干的結果；排在名字直接相符的後面，影響不大。
- 搜尋只看報告裡有的名字、成員和路徑。程式裡直接呼叫 `window.localStorage` 這種瀏覽器 API，extractor 沒有記下來，搜尋找不到；要找得到得先讓 TypeScript extractor 記錄全域 API 的使用。
- 每打一個字都要走過所有類別的成員，4838 個類別、16500 個成員的報告，一次大約 20 到 80 ms。

**落點**　`viewer/src/filter/search-match.ts` 的 `isSearchMatch`；`class-search.ts` 的 `findClasses`、`ClassHit.member`；`viewer/src/components/ClassSearch.vue`；`viewer/src/i18n/*/canvas.ts` 的 `search`；測試 `viewer/src/specs/search/class-search.test.ts`

## 9.132 側欄「畫布」改名「導覽」，打開檢核切到這一格；檢核說明變短，支援的語言和工具收進可折疊的清單

> 「支援哪些語言和工具」改叫「digua 讀得懂哪些設定檔」，移到最下面，見 9.154。

> 打開檢核切到「導覽」這點被 9.149 取代：檢核在圖示列有自己的一格。

**決定**

- **改名**：左邊圖示列的「畫布」分頁改叫「導覽」（`shell.tabs.canvas`，英文 Navigator）。這一格的內容跟著主畫面換：相依地圖是本層導覽、局部圖是已選的卡、資料庫是表格清單、檢核是檢核項目，「畫布」說不出它是什麼。
- **打開檢核切到導覽**：`useGuardsState` 的 `openScreen` 跟打開資料庫一樣，把 `leftTab` 切到 `canvas` 並展開側欄；`LeftPanel.vue` 只在 `canvas` 這一格顯示檢核清單。原本不管停在哪一格都蓋成檢核清單，圖示列亮的是「路徑」，側欄卻是檢核，對不起來。
- **說明變短**：「分層與相依邊界」「程式複雜度」「框架與程式碼規範防呆」的說明只寫這一項檢查什麼、怎麼判斷；哪個語言讀哪些工具、讀得到和讀不到的，移到說明底下可折疊的「支援哪些語言和工具」（`ChecksSupport.vue`，`<details>`，預設收起），照 TypeScript／JavaScript、C# 分開列（`guards.support`）。原本一段說明塞了七八個工具名和例外，使用者說太長。

**代價**　支援清單是寫死在 `ChecksSupport.vue` 的 `SUPPORT` 和 i18n 裡，Rust 端認的規則（`lint_complexity.rs` 的 `LINT_RULES`、`guard_rules.rs` 的 `FRAMEWORK_ESLINT_RULES`、`ROSLYN_ANALYZERS`）改了要記得一起改。

**落點**　`viewer/src/i18n/*/shell.ts` 的 `tabs.canvas`；`viewer/src/composables/useReviewState.ts` 的 `openScreen`；`viewer/src/components/LeftPanel.vue` 的 `showChecks`；`viewer/src/components/ChecksSupport.vue`、`ChecksDetailPanel.vue`；`viewer/src/i18n/*/guards.ts` 的 `support`、`checks.*.description`；測試 `viewer/e2e/architecture.e2e.ts`

## 9.133 C# 的介面和虛擬呼叫另記實際執行的成員（`dispatches`），靜態的邊不動

**決定**

- **extractor 記 `dispatches`**：呼叫介面或虛擬成員時，用 Roslyn 拿到呼叫端完整的型別（例如 `ICommandHandler<SaveCellsCommand, FormInstance>`，不是開放泛型 `` ICommandHandler`2 ``），找 repo 裡實作這個型別、可以建立的類別（`ConcreteTypes`）。只有一個就記一筆；有好幾個時用正式程式的 DI 註冊縮小（`ServiceRegistrations`：`AddScoped`、`AddTransient`、`AddSingleton`、`TryAdd*`、`AddKeyed*` 的兩個泛型參數或兩個 `typeof`），縮到一個才記，並在 `registration` 寫出註冊在哪一行。分不出來就不記，照舊走介面。每筆寫 `from`（呼叫的人）、`via`（靜態呼叫的介面或虛擬成員）、`to`（實際跑的成員）、`evidence`（呼叫在哪一行）。
- **繼承來的樣板方法在具體類別上另記一個成員**：具體類別繼承來的方法，裡面用 `this` 呼叫了這個類別覆寫的成員（例如 `CommandHandler<TCommand, TResult>.ExecuteAsync` 呼叫抽象的 `HandleAsync`），就在具體類別上記一個 `SaveCellsHandler.ExecuteAsync`：內容、位置、body hash 都是基底那一段，裡面的 `this` 呼叫用 `dispatches` 接到這個類別的覆寫（`InheritedTemplates`）。id 用具體類別的型別路徑加方法名和代換後的參數型別，所以架構圖把它放在 `SaveCellsHandler` 的卡上，不會多出一張類別卡。只經過一個沒有覆寫的私有 helper 才碰到覆寫成員的，也算（往下看兩層）。
- **靜態的邊不動**：`Mutation` → `ICommandHandler.ExecuteAsync` 那條 `calls` 照舊留著，相依地圖、邊界規則照靜態相依算（Api 依賴的是介面，不是 Service 的實作類別）。
- **core 追呼叫時改走 `to`**：`CalleeIndex`、`CallerIndex` 建立時，`from` 對 `via` 那條 `calls` 換成 `from` → `to`（`DispatchedCalls`）。往下追不會散到所有實作；往上追時，介面成員只剩沒被 dispatch 的呼叫者，實作的呼叫者就是真的會跑到它的那幾個。
- **路徑清單也走 `to`**：左邊「路徑」的路線走另外組的一份地圖（`build_call_map`），被 dispatch 取代的 `calls` 拿掉，同一個類別裡的 dispatch 也接上（具體 handler 的 `ExecuteAsync` 到它自己的 `HandleAsync`）。原本走系統地圖，靜態的呼叫和 `runs` 都在，路線還是散到全部 handler：IMS 的 `Mutation.addValueGroup`（加一列）列出 26 個終點，包括刪列、換版和 MES 回寫才會碰的表，改完剩 14 個。這份地圖只拿來算路線，不寫進 ViewData。原本的測試只驗證系統地圖有 `runs` 這條線，沒有驗證靜態那條不會再被走，路徑清單的測試又是手寫的地圖、沒有 dispatch，所以沒抓到；現在用同一份快照從頭算到路線來驗。
- **MR 審核的路徑也走 `to`**：API 的後端呼叫樹（`BackendSteps`）遇到被 dispatch 取代的呼叫，介面那條線留著但不從介面往下走，另外接一條到 `to` 的線，種類是 `runs`（`GraphEdgeKind::Runs`、`ViewEdgeKind::Runs`）。原本走靜態的邊，改一個處理器，走同一個介面的其他 API 全部列成碰到。介面那條線要留，改到介面本身時才列得出所有呼叫它的 API；沒改到介面時，`filter_touched_trees` 會把它剪掉。`runs` 只給 MR 審核的路徑用，相依地圖、系統地圖、功能子圖都用 `ViewEdge::is_static` 排除它。
- **畫面**：系統地圖替每筆 dispatch 在呼叫端的類別記一條 `runs` 關係（`SystemUseKind::Runs`，帶 `registration`），同一個類別裡的不記。局部圖畫成較粗的短點線，線上寫「實際執行」，被執行的那張卡底部寫「DI 註冊：ServiceCollectionExtensions.cs:151」（寫在線上會跟共用主幹的其他線、卡片疊在一起），選取清單的鄰居寫「實際執行」和「呼叫端」；路線經過時動詞寫「實際執行」。相依地圖照舊只看靜態的邊，不畫 `runs`。
- **測試專案的註冊不算**：assembly 名稱照 `GraphqlTestRequestCollector.IsTestProjectName` 判斷，測試裡換成假實作的註冊不拿來判斷正式程式跑哪個。

**為什麼**　使用者問 `[Service] ICommandHandler<SaveCellsCommand, FormInstance> handler` 是哪裡決定用哪個 handler。快照的 symbol id 用開放泛型，`` ICommandHandler`2.ExecuteAsync `` 用 `implements` 接到全部十幾個 handler，往下追全部散開、往上追每個 handler 都接到全部 mutation（11.2）。`SaveCellsHandler` 又只覆寫 `HandleAsync`，`ExecuteAsync` 是基底的樣板方法，基底呼叫抽象成員那一步也會散開。直接把靜態的邊改接到實作會讓相依地圖變成 Api 依賴 Service 的實作，所以另外記一份，只給追呼叫用。

**代價**

- 開放泛型的註冊（`AddScoped(typeof(IRepository<>), typeof(Repository<>))`）、factory 註冊（`AddScoped<I>(sp => new T())`）、Scrutor 掃組件、decorator 都讀不到，這些呼叫照舊散開。
- 同一個服務在不同 host 註冊成不同實作時，算「有好幾個」，不記。
- 樣板方法的特化成員會重複基底那一段的資料庫存取和外部呼叫，同一段程式在每個具體 handler 各算一次。
- 只做 C#；TypeScript 的注入（物件實字填介面方法）還沒有對應。
- 樣板方法的特化成員有自己的邊，相依地圖上具體 handler 會多出基底那一段用到的東西（同一個專案裡的居多）。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/DispatchIndex.cs` 的 `FindTarget`、`ListTemplates`；`DispatchMembers.cs` 的 `FindImplementation`、`CreateSpecializedId`；`ServiceRegistrations.cs`；`ConcreteTypes.cs`；`InheritedTemplates.cs` 的 `CollectTemplates`；`ReferenceCollector.cs` 的 `AddDispatch`；`Snapshot/DispatchEntry.cs`；`schemas/snapshot.schema.json` 的 `dispatch`；`crates/core/src/schema/dispatch.rs` 的 `Dispatch`；`crates/core/src/graph/dispatched_calls.rs` 的 `DispatchedCalls`；`callee_index.rs`、`caller_index.rs`；`crates/core/src/trace/backend_steps.rs` 的 `BackendSteps`；`crates/core/src/view/view_edge.rs` 的 `is_static`；`crates/core/src/view/graph_builder.rs` 的 `list_running_edges`；`crates/core/src/view/architecture/system_map_builder.rs` 的 `add_dispatch_uses`、`system_use.rs` 的 `registration`；`call_map_builder.rs` 的 `build_call_map`、`architecture_builder.rs` 的 `build_architecture_view`；`viewer/src/view-data/dispatch-edges.ts` 的 `describeDispatchEdge`、`describeRegistration`，`layout/focus-canvas.ts` 的 `listRegistrationsByTarget`、`layout/edge-style.ts` 的 `RUNS_LINE`、`filter/legend-entries.ts`；測試 `crates/core/tests/specs/entry_routes/dispatched_routes.rs`、`crates/core/tests/specs/review_routes/running_handlers.rs`、`crates/core/tests/specs/selection/dispatched_handlers.rs`、`viewer/src/specs/local-graph/focus-dispatch.test.ts`；測試 `extractors/csharp/tests/Digua.Extractor.CSharp.Tests/Specs/Calls/RegisteredImplementations.cs`、`extractors/csharp/tests/Digua.Extractor.CSharp.Tests/Specs/Calls/InheritedHandlers.cs`、fixture `fixtures/csharp/call-graph/Shop/Commands/`

## 9.134 沒有上游的入口寫出它為什麼是起點；背景服務帶註冊它的那一行

**決定**

- **extractor**：`ServiceRegistrations` 另外記 `AddHostedService<T>()`（`FindHostedService`）；記背景服務入口（`BackgroundServiceRule`）時，`CompilationWalker` 的 `AttachHostedRegistration` 把那一行寫進入口的 `registration`。沒註冊的照舊是入口，只是沒有 `registration`。
- **core**：`Entrypoint` 和系統地圖的 `SystemEntrypoint` 多帶 `registration`。
- **畫面**：選取清單（局部圖的、相依地圖的）的「上游」是空的，而且選的是入口時，不只寫「沒有」，寫出原因：背景服務寫「背景服務，在 ApiServiceCollectionExtensions.cs:104 註冊，程式啟動時執行，所以沒有上游」，API 寫「入口 Mutation.saveFormInstance，由外部請求呼叫」，頁面寫「頁面 /records，使用者打開這個網址時進來」，程式進入點另寫；選整個類別而它有好幾個入口時寫個數（`describeEntryOrigin`）。

**為什麼**　使用者看到 `ReportSyncService` 上游是 0，問「沒有上游嗎」。它是 `BackgroundService`，由 host 在程式啟動時執行，程式碼裡本來就沒有人呼叫它；畫面只寫「沒有」，看不出這是正確的，也看不出它從哪裡被啟動。

**代價**　只認 `AddHostedService<T>()` 的泛型寫法；用 factory（`AddHostedService(sp => ...)`）或直接實作 `IHostedService` 的不算，後者連入口都還不認。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/ServiceRegistrations.cs` 的 `AddHostedService`、`FindHostedService`；`CompilationWalker.cs` 的 `AttachHostedRegistration`；`Snapshot/EntrypointEntry.cs`；`crates/core/src/schema/entrypoint.rs`、`view/architecture/system_entrypoint.rs`、`system_graph.rs`；`schemas/snapshot.schema.json` 的 `entrypoint`、`view-data.schema.json` 的 `system_entrypoint`；`viewer/src/view-data/entry-origin.ts` 的 `describeEntryOrigin`、`components/NeighborTreePanel.vue` 的 `upstreamNote`；測試 `extractors/csharp/tests/Digua.Extractor.CSharp.Tests/Specs/JobEntrypoints/BackgroundServiceIsAJob.cs`、`crates/core/tests/specs/entry_routes/registered_jobs.rs`、`viewer/src/specs/selection/entry-origin.test.ts`

## 9.135 TypeScript extractor 記下碰到瀏覽器通道的地方（`channel_touches`），用型別認平台 API

**決定**

- **平台型別**：9.22 的內嵌宣告多一份 `platform-types.ts`，只宣告機制會用到的幾個瀏覽器型別和全域變數（`Storage`、`EventTarget`、`Navigator.onLine`、`IDBFactory`、`CacheStorage`、`ServiceWorkerContainer`、`BroadcastChannel`、`window`、`localStorage`、`setInterval` 這些）。認 API 看接收者的型別是不是這份宣告裡的型別，不看變數名字；把 `localStorage` 存進別的變數再呼叫一樣認得到。
- **通道讀寫點**：每個 symbol 裡碰到的通道記一筆 `channel_touch`：種類（儲存、連線、生命週期、自訂事件、計時器、背景）、動作（讀、寫、刪、掃、監聽、檢查、送出、開、排程、註冊）、用的 API、通道名稱（`localStorage:draft:${…}` 這種 `區域:key` 樣式）、key 從哪來（字面值、樣板、常數、key 函式、參數、動態、函式庫）。監聽的話另記觸發後呼叫的函式（`handlers`），接到具名函式、inline arrow 裡呼叫的函式和元件裡的區域 closure（含 `useCallback` 包的）。
- **包一層的函式**：參數直接拿去當 key 的函式（`saveDraft(key)` 裡呼叫 `localStorage.setItem(key, …)`），呼叫它的地方也記一筆，API 寫成「`setItem` via `saveDraft`」，`via` 是包裝函式的 id，key 換成呼叫端傳的值，跟 `request-forwarders.ts` 的作法一樣。
- **注入的實作**：沒有宣告型別、但有上下文型別的物件字面值（例如傳給參數、從函式回傳的 `{ save: (...) => ... }`），也照它的型別接 `implements` 邊；裡面的函式沒有自己的 symbol，就接到函式本體呼叫的函式（resolution `delegate`）。（9.145 改掉：resolution 改成 `structural`；沒有自己 symbol 的函式改接到包住這個物件的 symbol，不再接到本體呼叫的函式。）

**為什麼**　使用者想知道「離線機制做得怎樣」：離線時資料存哪、怎麼知道連上線、連上後做什麼。這些散在各處，靠的是平台 API 和同一個 key，呼叫圖上看不到。要做成通用工具，不能認專案自己取的名字，所以認平台型別；專案自己包的機制，靠包一層函式和 key 函式接回去。

**代價**　只記 symbol 裡面的，模組最上層直接執行的程式碼不記（11.49）。key 只往回追 3 層變數，再遠就記成動態。函式庫自己的監聽只靠名字和第一個參數是連線、生命週期的事件名認。

**落點**　`extractors/typescript/src/reader/platform-types.ts` 的 `PLATFORM_TYPES_TEXT`、`program-factory.ts` 的 `EMBEDDED_FILES`；`collectors/platform-touch.ts`、`channel-keys.ts`、`channel-touches.ts`、`channel-forwarders.ts`、`event-handlers.ts`、`interface-members.ts` 的 `linkContextualObjects`；`snapshot/snapshot-model.ts` 的 `ChannelTouch`；`schemas/snapshot.schema.json` 的 `channel_touch`；測試 `extractors/typescript/test/specs/queries/channel-touches.test.ts`、`extractors/typescript/test/specs/calls/injected-implementations.test.ts`

## 9.136 `digua query mechanism` 從起點長出前端機制，core 算、CLI 只排版

**決定**

- **資料**：core 的 `Snapshot` 和 `ViewData` 多帶 `channel_touches`（9.135），合併時照樣接起來；ViewData 帶 head 這版的，查詢從報告就能算，不用再讀快照。
- **起點**：`kind:<種類>`、`channel:<字>`、`symbol:<字>`，不分大小寫。種類和通道只對直接碰到的讀寫點；`symbol:` 也對包一層轉來的（`via`），專案自己包的機制才找得到。
- **長出去**：起點裡的儲存讀寫點，沿著同一個通道往外找兩輪，只收直接碰到的。同一個通道是：通道字串一樣、同一個 key 函式，或同一個儲存區裡兩個 key 樣式都至少有 4 個固定字元、而且可能對到同一個 key（`*` 當萬用字元比對）。
- **樹**：監聽和檢查的地方從 `handlers`（沒有就從自己）往下找呼叫、`renders`、`implements` 最多 12 層，命中直接碰到儲存、送出 API 請求或機制裡其他點的 symbol，最多 40 個；寫入的地方往上找呼叫者最多 4 層，停在頁面、入口、沒人呼叫或在監聽的地方，最多 8 個。兩種都只留通往命中點的最短路線，組成一棵樹。API 請求是 `requests` 邊，加上引用到有請求的 symbol（GraphQL 文件）的那一層。
- **斷點**：透過函式庫監聽、key 執行時才決定、key 是參數而沒有呼叫端轉進來，各自列出來，不當成沒有。
- **測試**：機制裡讀寫點所在的類別（前端是檔案），照系統架構的測試對照（`tests_by_class`）列出測到它們的測試檔。
- **排除**：測試和 `mock`、`mocks` 資料夾不算正式程式碼，讀寫點和走訪都跳過。
- **輸出**：JSON 給 agent；`--format text` 由 CLI 的 `render_mechanism` 排成樹，只有一條路的接成一行。

**為什麼**　使用者要的是通用工具，不只給一個專案用，所以起點和連結只用平台 API 和 key 的樣子，不用專案取的名字；自己包的機制用 `symbol:` 起點接進來。算法放在 core，之後 viewer 要畫機制時讀同一份結果，不會兩邊各算一次而講不一樣（第 4 章規則 3）。

**代價**　只有前端（TypeScript）有通道資料。觸發後呼叫誰要靠 extractor 認得出 handler，經過沒有型別的值就斷（11.50）。key 樣式比對是近似：兩個樣式「可能」是同一個 key 就連起來，固定字太短的只認完全一樣的通道。畫面的機制檢視見 9.144。

**落點**　`crates/core/src/schema/channel_touch.rs`、`channel_kind.rs`、`channel_operation.rs`、`channel_key_source.rs`、`snapshot.rs`、`merge.rs`、`view/view_data.rs`、`view/view_builder.rs`；`crates/core/src/query/mechanism_builder.rs` 的 `build_mechanism`、`mechanism_seed.rs`、`channel_link.rs` 的 `is_linked_channel`、`mechanism_index.rs`、`mechanism_tree.rs` 的 `walk_mechanism_tree`、`tree_direction.rs`；`crates/cli/src/query_command.rs` 的 `answer_mechanism`、`mechanism_text.rs` 的 `render_mechanism`；`schemas/view-data.schema.json` 的 `channel_touches`；`docs/agent-guide.md` 第 8 節；測試 `crates/core/tests/specs/queries/event_reach.rs`、`crates/core/tests/specs/queries/mechanism_paths.rs`、`crates/core/tests/specs/queries/mechanism_stops.rs`、`crates/core/tests/specs/queries/mechanism_tests.rs`、`crates/core/tests/specs/queries/storage_keys.rs`、`crates/core/tests/specs/queries/storage_writers.rs`

## 9.137 局部圖收起來的群組卡寫出方向，同一次展開的框包在一起

**決定**

- 局部圖把起點的上下游照專案、資料夾收成群組卡（`collapseFocusStructure`）。卡上寫方向：上游寫「上游」；下游寫「下游」，其中有實作（`implements`、`overrides` 線）或也用到起點的，接著寫「，6 張實作，6 張雙向」；下游全部都是實作、又沒有雙向的，寫「實作」。總張數不寫，卡底的「展開下一層（7 張）」已經有。
- 同一張卡同時在上游和下游時（呼叫起點的函式，又實作起點的介面），只算在下游，上游的張數不含它。
- 選了卡上的某個方法時，直接連到這個方法那一列的卡（`method-neighbors.ts` 的 `listMethodNeighbors`，看線的 `in:`、`out:` 是不是那一列）不收進群組卡，單獨畫出來；群組卡只收剩下的。原本群組照整張卡的上下游分，選了方法之後它的幾個呼叫者還是收在十幾張卡的群組裡，切到「上游」看起來什麼都沒有。
- 展開一個群組後，它的卡分散在好幾個「專案 › 資料夾」框裡，裡面還有沒展開的子群組卡。這些框和卡外面再包一層框，標題寫群組名和同一句方向（「eform：下游，6 張實作，6 張雙向」），「收起」只放在這個外框；裡面的框不再各自帶「收起」。只帶出一個框或一張卡時不另外包。

**為什麼**　使用者在 IMS 上看到兩張都寫「eform」的群組卡，以為是循環。其實一張是用到 `localDraftStore.ts` 的檔案，一張是它透過介面呼叫到的實作，原本卡上只寫「15 張卡」「7 張卡」。上游那張的 15 還多算了 6 張：那 6 個檔案兩邊都有，收合時被放進下游那張，上游卻照樣算進去。展開之後每個資料夾框都有一個「收起」，按哪一個都會把整群收回去，看起來像各自獨立的框。字用「上游、下游」，跟局部圖的方向切換同一套詞，也因為使用者嫌「用到 localDraftStore.ts 的 15 張卡」太長。

**代價**　雙向的卡跟起點之間兩個方向都有線，下游群組照樣可能被 ELK 排到左邊，這次只修了字和張數。展開的群組裡又展開子群組時，子群組的框另外包一層，不會放進父群組的外框。

**落點**　`viewer/src/filter/focus-collapse.ts` 的 `collapseFocusStructure`、`describeGroupDirection`、`describeDownstream`、`recordExpansion`、`mapUsersByScope`、`mapDispatchTargets`、`listSideTrees`；`viewer/src/filter/focus-expansion-frames.ts` 的 `wrapExpansionFrames`；`method-neighbors.ts` 的 `listMethodNeighbors`；`viewer/src/i18n/zh-TW/canvas.ts`、`en/canvas.ts` 的 `focus.group*`、`focus.expansion*`；`viewer/src/specs/local-graph/focus-collapse.test.ts`

## 9.138 檢核只標「注意」，其他不標

> 檢查項目內部不再分四種狀態，只記要不要注意；側欄順序固定，見 9.154。只標「注意」這點照舊。

**決定**

- 檢核的狀態字只剩一種：「注意」。有發現問題（循環、違反邊界規則、關鍵類別沒測試）、某一區沒設規則、設定檔讀不出來、完全沒有規則，都標「注意」，用同一個橘色。其他項目什麼都不標，沒有綠色、沒有「過關」。
- 側欄：每個項目都留在自己的類別，要注意的排前面，寫「注意」和 finding 數；其他的只寫名稱，不收起來。不另外加橘色圓點：圓點只靠顏色，「注意」已經有字也有顏色，兩個講同一件事。
- 相依地圖上方的檢核按鈕：有要注意的寫「N 項注意」，沒有就只寫「檢核」。
- 明細標題旁、類別細節的關聯檢核項目，也只在要注意時標「注意」。
- 內部照舊分嚴重、注意、未覆蓋、過關（`GuardStatus`），只拿來排順序和決定要不要標。

**為什麼**　「過關」會讓人以為程式沒問題。但複雜度、框架防呆這幾項，digua 只看專案有沒有設規則，有沒有真的擋下來要看 CI；循環、邊界也只是 digua 讀得到的範圍裡沒發現。使用者要的是「哪裡要看」，所以只標要看的，其他不下結論。嚴重和未覆蓋分開標，使用者也分不太出差別，一起併進「注意」。

**代價**　看不出要注意的是發現問題還是根本沒設規則，要點進明細看摘要。原本紅色的「嚴重」沒有了，有循環和只是沒設規則看起來一樣急。

**落點**　`viewer/src/components/ChecksSidebar.vue`、`ChecksDetailPanel.vue`、`ClassGuardsSection.vue`、`DependencyTrail.vue` 的 `healthPill`、`checks-pane.css`、`details.css`；`viewer/src/i18n/zh-TW/guards.ts`、`en/guards.ts` 的 `status.attention`、`health.attention`；`viewer/src/filter/check-nav.ts` 的 `buildCheckNav`

## 9.139 局部圖的眼睛上下游分開記，拿掉「全部隱藏」

**決定**

- 局部圖的眼睛記的是「哪一邊的哪張卡」（`formatHiddenKey`，`up:<卡>`、`down:<卡>`），不是卡本身。同一張卡同時在上游和下游時，左邊清單兩邊的眼睛各自開關。
- 只在一邊閉上時，卡留在畫布上，只拿掉那一邊連到起點的線（上游閉上拿掉它連進起點的線，下游閉上拿掉起點連出去的線）；收合群組時它也只算在還開著的那一邊。兩邊都閉上才把卡拿掉。
- 上下游標題旁的「全部隱藏」拿掉，「全部顯示」留著。MR 審核的眼睛管的是要不要把卡加進畫面，沒有分邊，這次沒動。

**為什麼**　使用者在下游隱藏一張卡，上游同一張卡的眼睛也跟著閉上，看起來像兩邊互相干擾。這種卡是真的兩邊都有（9.137：呼叫起點，又實作起點的介面），使用者要的是上游、下游各管各的。「全部隱藏」使用者說用不到，一次把一整邊拿掉也可以直接切選取的方向。

**代價**　卡片留著、線少一條時，畫布上看不出它在哪一邊被隱藏，要看左邊清單。換聚焦時清空的規則照舊。

**落點**　`viewer/src/filter/focus-hidden.ts` 的 `formatHiddenKey`、`removeFocusCards`、`filterHiddenNeighbors`；`viewer/src/composables/useFocusCanvas.ts` 的 `buildVisibleFocusStructure`；`viewer/src/components/PickNeighbors.vue`、`NeighborTreePanel.vue`、`PickNeighborBranch.vue`；`viewer/src/specs/local-graph/focus-hidden.test.ts`

## 9.140 卡片寫出 TypeScript 檔案裡誰實作了誰，實作的那一列寫出它實作哪個方法

> 9.145 之後只寫 class 宣告的實作：物件字面值照介面型別填進去的（`SystemUse.structural`）不寫標題下那行，也不寫列上的「implements」。代價裡 `isLegacySourceCellKey` 的錯，原因是 9.135 把物件裡沒有 symbol 的函式接到它本體呼叫的函式，9.145 一起修掉。

**決定**

- TypeScript 檔案卡標題下那行，不再用 core 的 `lineage`（它只記到檔案，畫面原本把 `ts:…/formSyncPort.ts` 切成「ts」），改成從系統地圖每個類別自己的 `implements`、`overrides` 線讀：實作的一方寫「implements LocalUnsavedAccess」，介面那一方寫「LocalUnsavedAccess implemented in 5 files」。介面型別取線上 `member` 的第一段，沒有點的取檔名。
- 局部圖上，實作的那一列（例如 `recordLocalUnsavedAccess.readCellValue`）後面寫「implements LocalUnsavedAccess.readCellValue」。C# 也一樣，介面方法寫成「介面名.方法名」。
- C# 卡標題下那行照舊用 core 的 `lineage`。`describeClassKey` 遇到 `ts:` 開頭的 key 改寫檔名。

**為什麼**　使用者看到「implements ts」和線上的「實作」，第一個問題就是「這個檔案裡是什麼東西實作了什麼」。ViewData 的實作線本來就帶兩端的方法（`member`、`target_member`），只是畫面沒用。這是讀每個類別自己的線一次，不往外走，`graphRules.test.ts` 的名單加上 `class-implementations.ts`。

**代價**　標題下那行和列的註明都是英文關鍵字，跟 C# 的寫法一致，不翻譯。extractor 把實作對錯人時會照錯的寫出來：IMS 的 `recordFormContentParts.ts` 有三個介面方法都記成由 `isLegacySourceCellKey` 實作，看起來是物件裡的實作被算到旁邊的具名函式，還沒查。

**落點**　`viewer/src/view-data/class-implementations.ts` 的 `mapClassImplementations`；`class-lineage.ts` 的 `mapClassLineage`；`type-names.ts` 的 `describeClassKey`；`viewer/src/layout/focus-canvas.ts` 的 `listMemberRows`；`viewer/src/test/graphRules.test.ts`；`viewer/src/specs/local-graph/class-implementations.test.ts`；`viewer/e2e/architecture.e2e.ts`

## 9.141 只改 digua 本身不重抽快照；抽過的 commit 從存過的報告拿快照

**決定**

- `AnalyzerFingerprint` 拆成兩段：`compute` 照舊是整份報告能不能沿用的指紋（版本號＋原始碼＋extractor＋執行環境）；`compute_extraction` 只有 extractor 和執行環境兩段，是「快照能不能沿用」的指紋。`source.json` 多記 `extraction_fingerprint`。
- 報告資料夾的 `base-snapshot.json`、`head-snapshot.json` 改存 extractor 原本的輸出，含測試（原本存 `strip_tests` 之後的）；分析時照舊先拆掉測試再算。
- 分析前，`SavedSnapshots::list` 掃同一個 repo 底下每份報告的 `source.json`，`extraction_fingerprint` 跟現在一樣的，記下它的 base、head 兩個 commit 各對到哪個快照檔。這一步在刪掉這份報告的 `source.json` 之前做，所以這份報告自己上一次的快照也找得到。
- 讀一個 commit 時，照舊先從 git 匯出檔案（之後讀 migration、lint 設定要用），然後有存過的快照就直接用，不跑 extractor；讀不出來、或快照裡記的 commit 對不上，就照常重抽，讀不出來時在 stderr 寫一行。
- 「重新分析」（`force`）不用存過的快照，兩個版本都重抽。`digua analyze` 指令不找存過的快照。

**為什麼**　使用者問：只改 digua 本身，為什麼也要重新 build C# 專案。快照是 extractor 的輸出，digua 的分析程式改了，快照不會變，拿舊快照重算報告就好；慢的是 build，算報告只要幾秒。照 commit 找、不照整份報告找，是因為 MR 推了新 commit 時 base 通常沒變，先做的系統架構也正好是之後 MR 審核的 head（`crates/cli/tests/specs/run_analysis/saved_snapshots.rs` 的 `an_architecture_view_reads_one_revision_once_and_a_review_reads_only_the_revision_it_lacks`）。不另開一個快照快取資料夾，而是從存過的報告找，是因為報告本來就存了快照，被蓋掉或刪掉時快照也一起走，不用另外管清理。存完整的快照，是因為拆掉測試的快照算不出測試覆蓋（9.121）。

**代價**

- 抽快照的指紋只看找到的 extractor 檔案和執行環境，沒記這次實際跑了哪幾支：一個 commit 用不到 C# 時沒跑 C# extractor，之後拿它的快照給別的分析用也一樣沒有 C#，結果相同。
- extractor 讀的不只程式碼時（例如 `.editorconfig`），commit 一樣、extractor 一樣，讀到的就一樣，不會用到舊的。但 digua 本身改了快照的格式時（`Snapshot` 多了必填欄位），舊快照讀不出來就重抽；多的欄位有預設值時，舊快照照樣讀得進來，那個欄位是空的，要等 extractor 也改了才會重抽。
- 只改前端的 commit，C# 照樣重 build：快照還是整個 commit 一份，沒有照 extractor 分開（11.52）。
- 舊的報告沒有 `extraction_fingerprint`，存的又是拆掉測試的快照，不會被沿用，第一次要整份重抽。

**落點**　`crates/cli/src/analyzer_fingerprint.rs` 的 `compute`、`compute_extraction`；`saved_snapshots.rs` 的 `SavedSnapshots`；`report_source.rs` 的 `extraction_fingerprint`；`analysis_job.rs` 的 `analyze_change`、`list_saved_snapshots`；`analyze_arguments.rs` 的 `run_analyze`、`extract_revision`、`split_tests`；`crates/cli/tests/specs/run_analysis/saved_snapshots.rs`

## 9.142 方法的細節只放這個方法，「看完整檔案」放在最上面、換成整個檔案的細節

**決定**　方法列的 ⓘ 用 `findMemberSymbol` 找回方法的節點，先找審核用的節點，找不到再找報告裡全部的節點；原本只找審核用的，沒改動、不在審核路線上的方法（只看架構的報告裡是全部）都找不到，退回整個檔案的細節。方法細節的標題區多一顆「看完整檔案」，按了換成那個檔案（類別）的細節；方法細節裡原始碼區塊的「看完整檔案／只看此方法」拿掉（`SourcePreview` 的 `fileToggle`），其他地方的原始碼區塊照舊。

**為什麼**　使用者在只看架構的報告按方法列的 ⓘ，看到的是整個檔案的 22 個成員，以為 ⓘ 就是這樣設計。要看整個檔案時，想要的是檔案的細節（成員、測試、原始碼），不是在原始碼區塊裡展開幾百行。

**代價**　方法細節裡看不到方法前後的程式碼，要按「看完整檔案」再看整個檔案的原始碼，自己找到那幾行。

**落點**　`viewer/src/view-data/card-keys.ts` 的 `findMemberSymbol`；`lookups.ts` 的 `listNodes`；`viewer/src/components/SymbolDetails.vue` 的 `openFileDetails`；`SourcePreview.vue` 的 `fileToggle`；`viewer/src/view-data/card-keys.test.ts`；`viewer/e2e/architecture.e2e.ts`

## 9.143 檢核頁列出專案抓未使用 import／using 的規則

> 檢核頁的「未使用的 import／using」併進「程式碼規則」，見 9.154。讀設定檔的方式不變。

**決定**

- 「框架與規範」多一項「未使用的 import／using」（id `unused-imports`）。digua 不自己找沒用到的 import，跟「程式複雜度」（9.130）一樣，只列專案自己設的規則。
- **前端讀哪些**（`unused_import_scan.rs` 的 `load_unused_import_rules`、`lint_unused_imports.rs`）：
  - oxlint、ESLint 的 JSON 設定（跟複雜度讀同一批檔案）：`no-unused-vars`、`@typescript-eslint/no-unused-vars`、`unused-imports/no-unused-imports`，oxlint 的 `eslint/` 前綴拿掉。`rules` 和 `overrides` 都讀；整份設定都關掉的不列，只在某些路徑關掉的列成 `off`。
  - ESLint 的 JS 設定：同樣只找規則名稱後面的字面值。
  - typescript-eslint 的預設組合會把 `@typescript-eslint/no-unused-vars` 開成 error：JSON 的 `extends` 裡有 `plugin:@typescript-eslint/` 加上 `recommended`、`recommended-type-checked`、`recommended-requiring-type-checking`、`strict`、`strict-type-checked`、`all`；JS 設定裡有加引號的同一串字，或 `tseslint.configs.` 加上 `recommended`、`recommendedTypeChecked`、`strict`、`strictTypeChecked`、`all`（`PLUGIN_PRESETS`、`FLAT_PRESETS`）。記成這條規則，`preset` 寫是哪個組合。同一份設定在最上層自己寫了這條規則，就以自己寫的為準，不再記預設組合。
  - `tsconfig*.json` 的 `compilerOptions.noUnusedLocals` 是 `true`：記成工具 `tsc`、規則 `noUnusedLocals`、擋下（`parse_tsconfig`）。
  - knip 的設定檔（`knip.json`、`knip.jsonc`、`.knip.json`、`.knip.jsonc`、`knip.ts`、`knip.js`、`knip.config.*`）：記成工具 `knip`。knip 找的是沒用到的檔案、export、套件，不看檔案裡的 import，所以畫面照樣列出來，但不算這一區有設規則。
- **後端讀哪些**（`dotnet_unused_imports.rs`）：`.editorconfig`、`.globalconfig` 的 `dotnet_diagnostic.IDE0005.severity`，嚴重度照 9.130（`error` 擋下、`warning` 警告、其他算關掉）。repo 裡任何一份 `.csproj` 或 `Directory.Build.props` 把 `EnforceCodeStyleInBuild` 設成 `true` 就記 `enforced_in_build`，`GenerateDocumentationFile` 設成 `true` 就記 `documentation_file`（`parse_build_settings`）。兩個都要開，IDE0005 在 build 時才會跑。
- **ViewData**：`coverage.unused_import_rules`（`UnusedImportRule`：區域、工具、設定檔、規則、嚴重度、預設組合、`enforced_in_build`、`documentation_file`、套用路徑）。
- **狀態**（`viewer/src/filter/unused-import-guards.ts` 的 `buildUnusedImportCheck`），照 9.138 只有要看的標「注意」：
  - 有程式的一區（判斷方式跟複雜度一樣）沒有沒關掉的規則（knip 不算），算沒有覆蓋。來源清單最前面列一塊「前端：沒有設定」，直接寫可以開哪些規則。
  - 後端有開 IDE0005，但沒有一條兩個 build 設定都開，算注意。列一塊「後端：build 不會擋」，寫要在 `Directory.Build.props` 開哪個設定；有開 `EnforceCodeStyleInBuild` 但沒開 `GenerateDocumentationFile` 時只寫後者。
  - 其他不標。
- **明細**：照前端、後端分組，每份設定檔一張卡，一條規則一行：「規則：擋下／只警告」，預設組合寫「…預設開啟」，只在某些路徑關掉的寫「在哪些路徑關掉」；C# 寫「build 也會擋」，或「IDE 裡標成錯誤，build 不會擋」。支援清單在 `ChecksSupport.vue` 的 `unused-imports`。

**為什麼**　使用者問未使用的 import／using 有沒有被檢查。跟複雜度一樣，CI 用 lint 擋著的話 main 上本來就不會有，digua 能補的是「哪裡沒擋」。C# 的 IDE0005 是最常見的坑：`.editorconfig` 設了 error，IDE 裡看起來有擋，build 卻不會跑這條規則，所以單獨標出來。typescript-eslint 的預設組合是大多數 TypeScript 專案開這條規則的方式，不認的話幾乎每個專案都會被誤標成沒設。

**代價**

- 預設組合只認上面列的寫法：把組合包在自己的函式裡、從別的檔案 import、用 `configs['recommended']` 寫的都認不到；`@eslint/js` 的 `recommended`（也會開 `no-unused-vars`）沒有認。
- oxlint 沒寫設定時 `no-unused-vars` 預設是開著警告的，digua 沒有算，設定檔裡沒寫就當成沒有。
- `tsconfig` 不跟著 `extends` 找，`noUnusedLocals` 寫在共用的 base 設定、而 base 不叫 `tsconfig*.json` 時讀不到。
- C# 的 build 設定是整個 repo 算一次：任何一份 `.csproj` 有開就算全部都開，沒有照專案、照 `Condition` 分。
- 只看設定檔，不判斷 CI 有沒有真的跑 lint、`tsc`、`dotnet build`。
- 舊的報告沒有 `unused_import_rules`，要重新分析才看得到。

**落點**　`crates/cli/src/unused_import_scan.rs` 的 `load_unused_import_rules`；`lint_unused_imports.rs` 的 `parse_lint_json`、`parse_lint_script`、`parse_tsconfig`、`create_knip_rule`、`PLUGIN_PRESETS`、`FLAT_PRESETS`；`dotnet_unused_imports.rs` 的 `parse_editorconfig`、`parse_build_settings`；`lint_config_file.rs` 的 `LintConfigFile`；`lint_config_text.rs`；`editorconfig_text.rs`；`analyze_arguments.rs` 的 `compose_extensions`；`crates/core/src/view/architecture/unused_import_rule.rs`；`crates/core/src/view/coverage.rs` 的 `unused_import_rules`；`crates/core/tests/view_schema.rs`；`schemas/view-data.schema.json` 的 `unused_import_rule`；`viewer/src/filter/unused-import-guards.ts`、`architecture-guards.ts` 的 `buildGuardChecks`；`viewer/src/components/ChecksSupport.vue` 的 `SUPPORT`；`viewer/src/i18n/*/guards.ts` 的 `unusedImports`

## 9.144 畫面的機制跟路徑同一層：`digua serve` 即時算，局部圖畫 core 的回答

> 已被 9.152 拿掉：畫面不再有機制，只留 `digua query mechanism`。

**決定**

- **端點**：`digua serve` 多一支 `POST /api/mechanism`，body 是 `{"seeds": "kind:connectivity channel:unsaved"}`（`application/json`，Host 檢查照 9.55）。它讀開著的報告的 `view-data.json`，交給 core 的 `answer_mechanism`（`MechanismSeed::parse_list` 解析起點，`build_view_graph_index` 加 `build_mechanism` 長出機制），回的 JSON 跟 `digua query mechanism` 一模一樣；起點寫錯回 400 和解析的訊息，不是 JSON 回 415。`digua query mechanism` 也改走 `answer_mechanism`，兩邊不會各自解析。起始頁和 `--report` 兩種 serve 都經過 `route_request`，所以都有。
- **左邊的清單**：系統架構「路徑」分頁在頁面、API、排程下面多一區「機制」，只在 `digua serve` 開的畫面、而且報告有 `channel_touches` 時出現。照種類分組（儲存、連線、生命週期、事件、計時器、背景），一個通道一列，寫出幾處直接碰到它（包一層轉來的不算，跟 `channel:` 起點一樣）。這只是把 ViewData 的 `channel_touches` 照通道數一數，不走圖。上面有一個搜尋框：打字過濾通道，按 Enter 或「用函式名找：…」加一個 `symbol:` 起點，給專案自己包的機制用。
- **跟路線互斥，最後一個動作算數**：勾機制時清掉勾的路線，勾路線時清掉勾的機制。局部圖只會在三種模式之一：機制、路線、點卡片的自由焦點。在相依地圖上點卡片打開局部圖，也清掉機制。
- **局部圖的機制模式**：勾的起點一變就送一次 `/api/mechanism`，舊的回答晚到就丟掉；等待時標題列寫「正在算機制」，失敗寫出原因。`buildMechanismStructure` 把回答換成卡片和線，全部放在一個「前端」框裡，照路線模式一樣用 ELK 排、不收合、不出現眼睛：
  - 一個通道一張卡，標題是通道字串，種類字寫 `storage`、`connectivity` 這些，一列是一個碰到它的地方：動作、函式名、檔案和行號。
  - 寫入者的呼叫者樹、觸發後的 `flows`、`symbol:` 起點的上下游，每個出現的函式一張卡，標題是名字，下一行是位置；它直接存了什麼（`write localStorage:…`）、送了哪支 API（`request POST /api/…`）各一列。
  - 線：呼叫者到被呼叫者（`calls`）；寫入的函式到通道卡（`writes`）；通道卡到監聽、檢查的函式（`reads`，線上寫 `listen`、`check`）；監聽的函式到它觸發後的樹根，再照樹往下；樹上的步驟存進有卡的通道時多一條線回到那張卡（寫、刪是 `writes`，讀是從通道出來的 `reads`）。不另開新的線種類。
  - 呼叫者樹停在頁面或入口（core 的規則）。那張卡的節點有 `entrypoint`、而且路徑清單裡有同一個入口時，卡底多一顆「在路徑打開」，按了換成勾那個入口的所有路線。
  - 標題寫「機制：」加起點的名字，超過兩個寫「等 N 個」。下面列 `breaks`：誰、在哪一行、為什麼讀不準（透過函式庫監聽、key 執行時才決定、key 是參數讀不出來）。`tests` 不畫，也不寫。
  - 點函式卡、函式列或通道卡上的列，跟路線卡一樣跳到相依地圖上那個檔案；ⓘ 在 ViewData 找得到那個函式時打開它的細節。通道卡本身沒有對應的檔案，點了不動。

**為什麼**　使用者要的機制是「從一個 key 或事件出發，把彼此沒有呼叫關係的程式接起來」，跟路徑一樣是看系統的一種入口，所以放在路徑旁邊，畫在同一個局部圖。viewer 不能自己走圖（第 4 章規則 3），所以不在畫面上重算，而是問 core；即時算是因為在 IMS 的報告上連讀 `view-data.json` 大約 0.3 秒，不值得在分析時先算好、把結果寫進 ViewData（原本 11.51 列的另一條路）。卡片和線全部來自 core 的回答，回答裡的 id 都是 ViewData 的節點，人看到的跟 agent 用 `digua query mechanism` 查到的是同一份。

**代價**

- 只有 `digua serve` 開的畫面有；直接打開 `report.html` 沒有這一區。
- 每次勾選都重讀一次 `view-data.json` 再算，報告很大時一般請求會排在它後面（11.42）。
- `mechanism-canvas.ts` 的 `walkTree` 一層一層走的是 core 給的樹，不是 ViewData；`graphRules.test.ts` 的「walk 開頭的函式」為它開了唯一的例外。
- 勾的機制沒有寫進網址，起點用空白分開，示範資料沒有通道（11.53）。

**落點**　`crates/core/src/query/mechanism_builder.rs` 的 `answer_mechanism`，`mechanism_seed.rs` 的 `MechanismSeed::parse_list`；`crates/cli/src/http_exchange.rs` 的 `route_request`、`answer_posted_mechanism`，`query_command.rs` 的 `answer_mechanism`；`viewer/src/view-data/mechanism.ts`、`mechanism-catalog.ts` 的 `buildMechanismCatalog`、`filterMechanismCatalog`；`viewer/src/layout/mechanism-canvas.ts` 的 `buildMechanismStructure`、`addRouteActions`、`findMechanismSymbol`、`listMechanismBreaks`、`describeMechanismTitle`；`viewer/src/composables/useMechanismView.ts`（`toggleMechanismSeed`、`openMechanismRoute`），`useFocusCanvas.ts` 的 `isFixedView`，`useCanvasTabSwitch.ts`；`viewer/src/components/MechanismCatalog.vue`、`MechanismSeedRow.vue`、`MechanismHead.vue`、`EntryCatalog.vue`、`FocusPane.vue` 的 `toggleCard`、`MainCanvas.vue` 的 `locateMechanismCard`；`viewer/src/test/graphRules.test.ts`；測試 `viewer/src/layout/mechanism-canvas.test.ts`、`viewer/src/view-data/mechanism-catalog.test.ts`、`viewer/e2e/mechanism.e2e.ts`

## 9.145 只有 class 宣告的才叫「實作」；物件字面值填進介面的邊照拉，畫面當一般引用

**決定**

- **extractor 分兩種 resolution**：`class X implements Y` 的 `implements` 邊照舊是 `exact`。物件字面值照介面型別填進去的（最上層 const 標了型別、`satisfies`、9.135 的上下文型別物件）改成新的 `structural`。邊的方向、兩端的 id 都沒變，影響、路線、局部圖的「實際執行」、`digua query mechanism` 照樣沿著它往下追，core 追圖不看 resolution。
- **沒有自己 symbol 的函式接到包住物件的 symbol**：物件裡直接寫的 method、arrow、function（`read(account, server) { ... }`、`clear: (...) => clearLocalUnsaved(...)`）沒有自己的 symbol 時，從物件往外找最近一個有 symbol 的宣告（`findEnclosingDeclaredSymbol`，跟 symbol 的 id 用同一套命名），例如 `createLocalUnsavedStorage`。原本接到函式本體呼叫的每個函式（resolution `delegate`）的作法拿掉。往外找不到 symbol 時（例如最上層 const 的值是巢狀物件，本身不是 symbol），不拉邊。
- **系統地圖帶旗子**：`SystemUse` 多一個 `structural`，只有 `implements` 而且快照那條邊是 `structural` 時為 `true`，`false` 不寫進 JSON。core 的 `lineage`（卡片標題下的「implements X」）不收 `structural` 的實作。
- **畫面**：`mapClassImplementations` 不收 `structural`，TypeScript 卡標題下那行和列上的「implements X.y」只剩 class 宣告的。局部圖把 `structural` 的線畫成 `references`：沒有「實作」字樣、跟一般引用同一種線（圖例本來就是「實作／參考」同一種），選卡片時照樣亮；群組卡的「N 張實作」和上下游清單的「實作」「介面」也因此不算它。C# 一律是 class，照舊。

**為什麼**　使用者講的「實作」是一個 interface 由 class 去實作；只是長得跟介面一樣的物件，看起來應該跟一般引用一樣。可是邊不能拿掉：9.49 的 repo 裡服務透過 `ReportApi` 呼叫，真的 GraphQL 呼叫寫在物件字面值裡，拿掉每個頁面都接不到後端 API。所以邊留著，只在 resolution 分出來，畫面照它決定怎麼寫。

接到本體呼叫的函式是錯的：真的 repo 上 `readLocalUnsaved` 被寫成「implements FormLocalUnsavedStorage.read」，`clearLocalUnsaved` 被寫成實作 `.clear`、`.read` 兩個方法，`recordFormContentParts.ts` 的 `isLegacySourceCellKey` 一個函式實作三個介面方法（9.140 的代價）。它們只是被呼叫，不是實作。物件裡的函式本體本來就算在包住它的 symbol 身上（呼叫邊從那個 symbol 出發），接到那個 symbol，往下追一樣走得到這些函式。

**代價**

- 實作那一端從「物件的某個方法」變成整個工廠函式，局部圖上那條線指到工廠函式那一列，不是物件裡的某一個方法；同一個工廠函式填了幾個介面方法就有幾條邊。
- 往外找不到 symbol 的物件不拉邊，這種實作從介面方法往下追不到（11.54）。
- MR 頁的線（`ViewEdge`）和相依地圖（9.109 的 `ClassReference`）沒有這個旗子，物件字面值的實作在這兩處還是寫「實作」（11.54）。
- 測試覆蓋的「沒人用到」判斷（`is_lineage_referenced`）讀 `lineage`，物件字面值的實作不再因為介面被用到就算有人用。前端檔案多半被 import 或呼叫，影響應該不大，但這次沒在真的 repo 上量（11.54）。
- 舊快照沒有 `structural`，舊報告的物件字面值實作照舊寫成「實作」，要重新分析。

**落點**　`extractors/typescript/src/collectors/interface-members.ts` 的 `linkMember`、`findInlineOwnerId`、`hasInlineBody`，`declared-symbol.ts` 的 `findEnclosingDeclaredSymbol`；`extractors/typescript/src/snapshot/snapshot-model.ts` 的 `EdgeEntry`；`schemas/snapshot.schema.json` 的 `resolution`；`crates/core/src/schema/edge_resolution.rs` 的 `EdgeResolution::Structural`；`crates/core/src/view/architecture/system_use.rs` 的 `structural`，`system_map_builder.rs` 的 `collect_structural_ends`、`is_structural`，`lineage_builder.rs` 的 `collect_class_lineage`；`schemas/view-data.schema.json` 的 `system_use`；`viewer/src/view-data/class-implementations.ts` 的 `listImplementations`，`viewer/src/layout/focus-canvas.ts` 的 `classifyUseEdge`；測試 `extractors/typescript/test/specs/calls/injected-implementations.test.ts`、`crates/core/tests/specs/local_graph/declared_implementations.rs`、`architecture_view.rs`、`impact.rs`、`snapshot_format.rs`、`view_schema.rs`，`viewer/src/specs/local-graph/class-implementations.test.ts`、`viewer/src/specs/local-graph/focus-dispatch.test.ts`

## 9.146 資料庫關聯圖照 ER／UML 畫：選中的表在中間，外鍵線兩端標出幾筆對幾筆；拿掉「鳥瞰全部」

**決定**

- **排版**：`buildSchemaCanvas` 一定要有選中的表，沒有就不畫。選中的表放中間、列出全部欄位和索引；它參照的表放左邊，參照它的表放右邊（同時是兩種的放左邊）。鄰居表只列主鍵和這些關聯用到的欄位，其他欄位寫成一行「另外 N 欄沒有參與這些關聯」，不調暗。只畫跟選中的表有關的外鍵，鄰居表之間的不畫。欄距 200（`placeColumns` 多收一個欄距參數）。
- **線**：新的邊種類 `relation`，實線，一律畫著（`affected: true`）。原本 `FlowCanvas` 只畫追蹤中或 `affected` 的線，外鍵線兩個都不是，關聯圖上一條線都沒有。
- **每條線走自己的垂直通道**：`routeRelationLanes` 在兩欄卡片之間替每個起點欄位排一條垂直通道（`laneX`），`RelationEdge.vue` 照它畫「橫、直、橫」三段。同一個起點欄位出去的線共用一條主幹，終點都接到同一個起點，不會搞混。通道的左右順序：一個間隙裡不超過 7 個起點時，把每種順序都算一次，一段橫線跟另一條線的橫線疊在同一個高度算 10 分，橫線穿過別條線的直線算 1 分，取最低分；超過 7 個起點，就照跨越的高度由大到小排。欄距跟著起點數量加寬。原本用 Vue Flow 的 smoothstep，每條線都在兩欄正中間轉彎，直的那段全疊在一起，看不出哪條線接哪張表。
- **兩端標幾筆**：`EdgeModel.ends`（`RelationEnds`）。被參照的表那一端：外鍵欄都不能是空的是 `one`，有一欄可以是空的是 `zero-or-one`。有外鍵的表那一端：外鍵欄剛好是主鍵或某個唯一索引是 `zero-or-one`，否則 `zero-or-many`。`RelationEdge.vue` 在線端旁邊寫 UML 的 `1`、`0..1`、`0..*`，線端畫鴉爪符號（`RelationMarkers.vue` 的 `||`、`o|`、`o<`）。
- **每條外鍵有自己的起點和終點**：好幾欄合成的外鍵在兩張表的卡片上各多一列（`buildCompositeRows`），寫成 `form_schema_id + flow_schema_id`，線接在那一列，不接在第一欄。單欄外鍵照舊接在欄位上。原本都接第一欄，`form_instance` 有三條外鍵指到 `form_schema`，疊成一條線，看不出哪個數字是哪條。欄位右邊的「→ 表名」只寫單欄外鍵，複合外鍵寫在自己那一列。
- **同一欄出去好幾條線**：被參照那端的值一樣的共用一條主幹，數字只寫一次；值不一樣的拆成上下錯開的主幹（`splitSharedSources` 的 `sourceShift`），各有自己的通道、數字和符號。數字壓在線上，不寫在線的上方，才不會貼到隔壁那條。
- **滑過或點線、滑過欄位**：對應的線和兩端的欄位亮起來，其他線變淡但還看得到（`useRelationHover`）。滑過共用的主幹亮整條主幹的線，滑過轉彎之後的那一段只亮那一條，滑過欄位亮接到它的每一條。這只是幫忙找線，不滑過也看得出哪條接哪裡。
- **符號怎麼接上去**：`FlowCanvas` 用 inline style 的 `marker-start`、`marker-end` 指到 `RelationMarkers.vue` 的定義，不走 Vue Flow 的 `markerStart`、`markerEnd`：字串值會被 Vue Flow 當成箭頭種類，自己生一個同 id 的空 marker，先出現在文件裡，蓋掉我們的定義。
- **一打開看哪裡**：關聯圖不沿用其他畫布存下的縮放，每次換表都重新適配，最小縮到 60%（`fitMinZoom`）；60% 還放不下，就用 85% 把選中的表放在上方置中（`centerCardId`、`placeFitOrCenter`）。
- **圖例**：`CanvasLegend` 多一個 `schema` view，列三種端點和怎麼讀。
- **拿掉「鳥瞰全部」**：`SchemaPane` 的 `showOverview` 和兩個翻譯字串一起刪。

**為什麼**　使用者要的是一眼看出一對多、一對一，像 ER 圖、UML 那樣看線端就知道。第一版把所有鄰居表整張攤開又調暗，線是暗色點線、擠在同一條通道，標籤浮在半路分不出屬於哪條線，使用者說可讀性太差；第二版線在同一處轉彎疊在一起，使用者說看不出哪條線對哪張表。以選中的表為中心、左邊參照右邊被參照，線不用繞；鄰居表只留關聯用到的欄位，卡片短，線也短。鳥瞰全部在 53 張表的 repo 上線條糊成一片，使用者說用不到；看整體靠左邊的資料表清單和篩選。

**代價**

- 幾筆對幾筆只從欄位可不可以是空的、主鍵和唯一索引推，資料庫沒寫出來的商業規則（例如「一張單至少一筆明細」）推不出來，有外鍵的那一端最少只寫零。
- 外鍵欄只是某個較大唯一索引的一部分時，算多筆。
- 只在 SQL 裡看到的表（9.91）沒有外鍵，關聯圖上不會有線。
- 鄰居表之間的外鍵看不到，要點那張表才看得到。
- 選中的表多了複合外鍵的列，卡片比欄位數高。
- 線的顏色跟著亮起時，符號靠 SVG 的 `context-stroke` 換色，不支援的瀏覽器符號維持原色。
- 關聯圖不記使用者調過的縮放，換一張表就重新適配。
- 有些交叉避不掉（例如下面的表接到選中的表上面幾欄，一定會穿過上面表的短線），排序只保證不疊線、交叉盡量少。

**落點**　`viewer/src/layout/schema-canvas.ts` 的 `buildSchemaCanvas`、`listRelations`、`buildRelationEdge`、`describeRelationEnds`、`isUniqueKey`、`splitSharedSources`、`buildCompositeRows`、`buildRelationCard`、`buildNeighborCard`、`listRelationColumns`、`RELATION_COLUMN_GAP`；`layout/column-stack.ts` 的 `placeColumns`；`layout/relation-markers.ts` 的 `formatRelationMarkerId`、`RELATION_ENDS`；`layout/relation-lanes.ts` 的 `routeRelationLanes`、`selectOrder`、`measurePairCost`；`filter/relation-hover.ts` 的 `listHoveredRelations`、`formatTrunkKey`；`composables/useRelationHover.ts`；`layout/edge-style.ts` 的 `EDGE_LINES.relation`；`view-data/card-model.ts` 的 `RelationEnd`、`RelationEnds`、`EdgeModel.ends`；`components/RelationEdge.vue`、`RelationMarkers.vue`、`FlowCanvas.vue` 的 `describeEdgeType`、`describeRelationMarkers`、`placeFitOrCenter`、`placeCardOnTop`、`SchemaPane.vue`、`CanvasLegend.vue`、`LegendSample.vue`；`filter/legend-entries.ts` 的 `SCHEMA_GROUPS`；測試 `viewer/src/layout/schema-canvas.test.ts`、`relation-lanes.test.ts`、`viewer/src/specs/schema-relations/relation-hover.test.ts`、`viewer/e2e/architecture.e2e.ts`、`viewer/src/specs/impact/review-units.test.ts`、`viewer/src/specs/review-canvas/review-units.test.ts`、`viewer/src/specs/review-routes/review-units.test.ts`、`viewer/src/specs/schema-relations/review-units.test.ts`

## 9.147 分析到一半可以取消：停掉正在跑的外部程式，原本的報告留著

**決定**

- `POST /api/analysis/cancel` 取消正在跑的分析，回傳目前的狀態；沒有分析在跑時什麼都不做，照樣回 200。它跟其他 `POST` 一樣要帶 JSON，別的網站送不進來。
- 每次分析有自己的 `CancelSignal`，記住有沒有被取消，以及現在正在跑哪一個外部程式。取消時停掉那個程式和它開出來的所有程式；`git fetch`、`git archive`、extractor 都經過它啟動。
- 停下來之前，狀態還是 `running`，多一個 `canceling: true`；停好之後是 `canceled`，才能開始下一個分析。
- 開始寫報告之後才收到的取消不算數，照樣是 `finished`。
- `source.json` 改成要寫報告之前才刪，原本是一開始分析就刪。`digua analyze --out` 指到起始頁做的報告資料夾時也會刪：報告換成新的內容，舊的 `source.json` 就對不上了，那份報告會從「最近開過的報告」消失。內容不是 digua 寫的 `source.json` 不會動。
- 起始頁的進度區塊有「取消分析」，viewer 狀態列重新分析時有「取消」。

**為什麼**　C# 專案的分析要好幾分鐘，選錯 branch 只能等它跑完，這段時間也不能分析別的。只停 extractor 不夠：它開的 `dotnet build` 會繼續吃 CPU。Unix 用 `ps` 找出子程式再送 SIGTERM，不送 SIGKILL，git 才有機會清掉使用者 repo 裡的 lock 檔。沒有把 extractor 放進獨立的 process group，因為那樣在終端機按 Ctrl+C 關掉 serve 時，它收不到訊號。`source.json` 太早刪的話，重新分析到一半取消，原本的報告就會從「最近開過的報告」消失。

**代價**

- 組報告那一段是 core 的純計算，中間停不下來，要等它算完、寫報告之前才會停。
- 找子程式和送訊號之間剛好新開的程式會漏掉。沒有 `ps` 的環境只停得掉最上面那一個。
- 程式不理 SIGTERM 時不會再強制停，畫面會一直是「正在取消…」。
- Windows 用 `taskkill /T /F`，沒有在 Windows 上實際跑過。
- extractor 被停掉時不會清自己的暫存資料夾，見 11.55。

**落點**　`crates/cli/src/cancel_signal.rs` 的 `CancelSignal`，`process_tree.rs` 的 `stop_process_tree`，`analysis_status.rs` 的 `AnalysisStatus::Canceled`、`cancel`，`analysis_job.rs` 的 `wait_fetch_turn`、`finish_job`，`analyze_arguments.rs` 的 `replace_report`，`report_source.rs` 的 `ReportSource::remove`，`runner.rs` 的 `run_extractor`，`git.rs` 的 `export_tree`、`run_fetch`，`start_session.rs` 的 `cancel_analysis`；`viewer/src/composables/useStartPage.ts` 的 `cancelAnalysis`、`useFreshness.ts` 的 `cancelRerun`，`components/StartAnalysisPanel.vue`、`FreshnessStatus.vue`；測試 `crates/cli/tests/specs/run_analysis/cancelled_analysis.rs`、`crates/cli/tests/specs/run_analysis/kept_report.rs`、`crates/cli/tests/specs/run_analysis/stale_source_records.rs`、`viewer/src/specs/freshness/useFreshness.test.ts`、`viewer/e2e/start.e2e.ts`

## 9.148 C# extractor 先看名字，符合才解析符號

**決定**　掃整個 repo 的收集步驟，先只看語法上的名字（`SyntaxNames`），可能符合才問 Roslyn 那是哪個符號。判斷條件沒有變，最後還是以符號為準：

- 服務註冊：只解析名字是 `AddScoped`、`AddHostedService` 這類的呼叫。
- `HttpClient` 的 `BaseAddress`：只解析左邊叫 `BaseAddress` 的指定。
- 被改過的欄位：只解析左邊的名字跟 repo 裡某個欄位同名的指定。
- EF Core 的資料表設定：整個檔案沒有出現 `EntityTypeBuilder`、`Entity`、`HasKey`、`HasIndex`、`Property`、`HasOne`、`HasMany`、`ToTable` 任何一個名字，就不解析裡面的呼叫。
- 架構測試規則：專案看不到 ArchUnitNET 或 NetArchTest 的 namespace，或檔案裡沒有名字含 `Depend` 的東西，就跳過。

**為什麼**　每個步驟各自建 `SemanticModel`，問一個呼叫的符號就要解析它所在的方法內容，所以同樣的方法內容被重複解析好幾遍。拿 8 個專案、2,432 個 C# 檔的 repo 量，前後兩版的快照一個 byte 都沒有差。電腦不忙時，舊版整次 7 分 42 秒，其中 build 約 50 秒；改完之後，build 以外的部分是 3 分 30 秒（重用已經 build 好的結果，只量一次）。改完的版本連 build 一起跑，還沒有在電腦不忙時量過。

試過但沒有採用：

- 重用 `CallerIndex` 建過的 `SemanticModel`：7 分 42 秒變 7 分 15 秒，差距太小。
- 關掉 nullable 分析（`run-nullable-analysis=never`）：沒有變快。
- 用多顆核心先解析一批檔案，再照順序收集：用預設的 GC 反而變慢；把 gen0 加大到 256 MB 才打平，不值得多出來的複雜度。

**代價**　EF Core 的設定如果整個檔案只呼叫自訂的擴充方法，又沒有出現上面任何一個名字，那個檔案的設定會漏掉。要支援新的註冊方法或設定方法時，名字清單要一起加。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/SyntaxNames.cs`，`ServiceRegistrations.cs` 的 `IsRegistrationCall`，`HttpBaseAddresses.cs` 的 `IsBaseAddressAssignment`，`FieldWrites.cs` 的 `CollectWrittenFields`，`EfCoreSchema.cs` 的 `ConfigurationNames`，`ArchitectureRuleCollector.cs` 的 `HasRuleTool`、`HasDependencyCondition`

## 9.149 資料庫和檢核搬到左邊圖示列，畫布上方只在分頁版面留相依地圖和局部圖

**決定**

- **圖示列分兩組**：上面一組是地圖的側欄（導覽、路徑、檔案），下面一組是另外的畫面（資料庫、檢核），中間一條線隔開。點資料庫或檢核，側欄和主畫面一起換；點上面那組任何一格，就離開資料庫或檢核，回到相依地圖。檢核的數字跟著搬過來。圖示下面加上文字，圖示列從 48px 加寬到 68px。
- **畫布上方的分頁**：只在局部圖選「分頁」而且已經打開時出現，只有相依地圖和局部圖兩個。並排、沒有局部圖、資料庫、檢核、審 MR 都不顯示。
- **審 MR 也一樣**：有資料表時，圖示列下面一組放資料庫。沒有檢核。
- **現在是哪一格用算的**：`railTab` 看檢核、資料庫有沒有打開，都沒有才看 `leftTab`。`leftTab` 只記地圖那三格，所以按上一頁離開資料庫，側欄回到原本那一格。
- 側欄收起來時，圖示列照樣標出現在的畫面，再點一次展開側欄。

**為什麼**　原本上面的分頁和左邊的圖示列都能換畫面：打開資料庫，左邊亮的是「導覽」；在檢核點左邊的「檔案」，主畫面還停在檢核，點了檔案才突然跳回地圖。局部圖是從相依地圖打開的，跟資料庫、檢核不是同一層，三種東西卻排成一排。使用者決定資料庫和檢核放左邊，其他維持。

**代價**　圖示列多佔 20px 寬。資料表總數不再顯示在分頁上，要打開資料庫，看側欄「全部」那顆篩選。局部圖選分頁時，從資料庫回局部圖要先點左邊上面那組，不能一步跳過去。

**落點**　`viewer/src/composables/useRailTab.ts` 的 `railTab`、`openRailTab`；`viewer/src/composables/useReviewState.ts`；`viewer/src/components/ActivityRail.vue`、`LeftPanel.vue`、`MainCanvas.vue`、`SchemaPane.vue`；測試 `viewer/src/specs/sidebar/useRailTab.test.ts`、`viewer/e2e/architecture.e2e.ts`、`history.e2e.ts`；DESIGN.md 的 Layout、Buttons、Navigation

報告畫面整頁不能捲：`App.vue` 的 `.app` 是定位的外框，加上 `overflow: clip`。原本「找機制」搜尋框（9.152 拿掉了）裡給螢幕報讀用的 `sr-only` 文字，因為外層沒有定位，不跟著側欄捲，把整頁撐高；圖縮放到底之後，滾輪就變成捲整頁。滾輪的規則寫在 DESIGN.md 的 The Wheel-Follows-Pointer Rule，測試在 `viewer/e2e/architecture.e2e.ts`。

## 9.150 路徑清單的「寫」：認得寫進 `DbSet` 的，也認得改了物件再存檔的

**決定**

- **寫進 `DbSet` 算寫那張表**：路線走過一條寫入 `DbSet` 的邊，`DbSet` 對應到的表就標成寫入，先讀後寫也算。跟 MR 審核的 `list_edge_tables` 同一個判斷。
- **改物件再存檔**：C# extractor 多輸出兩份清單。`entity_changes` 記哪個 symbol 建立了 entity，或改了它的屬性（`=`、`+=`、`++`），以及對應哪張表；entity 是有 `DbSet` 的型別。`entity_saves` 記哪些 symbol 呼叫 `DbContext` 的 `SaveChanges`、`SaveChangesAsync`。一條路線兩種都走到，那些表才算寫入，最後一段從改物件的那個成員直接接到表。
- 這兩份清單只給路徑清單用（`CallMap`），不變成 `db_access`，所以相依地圖、影響圖、測試覆蓋都不變。

**為什麼**　使用者看 IMS 的 `Mutation.addValueGroup`（加一列），清單把每張表都標成讀。原本路線只看最後一段的種類，而經過 `DbSet` 的最後一段一律是 `maps`，所以連直接呼叫 `Remove` 的都算讀取，1,199 條路線只有 4 條是寫。加一列又是在 domain 物件上建立新的列，最後才存檔，整條路上沒有寫 `DbSet` 的呼叫。要求同時走到存檔，是因為只在記憶體裡組物件的程式也會建立 entity。

**代價**

- 不看先後和是不是同一個物件：路線上別處有存檔，另一段只在記憶體裡改的 entity 也會算成寫入。
- 只改集合（`_items.Add(x)`）、只改 private 欄位、用反射或 `Entry(x).State` 改的看不到。集合裡新建的 entity 有 `new`，抓得到。
- 沒有 `DbSet`、只用 `modelBuilder.Entity<T>()` 設定的型別，和 owned type，看不到。
- 既有的表先被讀到時，路線照舊顯示第一次走到它的那條，不是寫入的那條。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/EntityChangeCollector.cs`，`EfCoreModel.cs` 的 `HasDbSet`；`schemas/snapshot.schema.json` 的 `entity_changes`、`entity_saves`；`crates/core/src/schema/entity_change.rs`；`crates/core/src/view/architecture/call_map.rs`、`call_map_builder.rs`，`route_reach.rs` 的 `add_saved_changes`、`mark_mapped_writes`；測試 `crates/core/tests/specs/entry_routes/saved_changes.rs`、`architecture_view.rs`、`extractors/csharp/tests/Digua.Extractor.CSharp.Tests/Specs/SqlTables/EfCoreSaves.cs`

## 9.151 共用類別的 SQL，路徑清單只算傳它進去的那個類別

**決定**

- `db_access` 多一個 `held_by`：SQL 是建構子收下的，而且那個物件只放在某個型別的 private 欄位、程式裡只拿它來呼叫成員時，記下那個型別。物件傳出去、回傳、放進區域變數或 public 欄位、由 `base(...)` 傳的，都不記；同一句 SQL 也可能從別的地方來時也不記。
- 路徑清單走到這種表時，看路上最後經過的是哪一個傳 SQL 的型別，不是它傳的就不算。共用類別裡的方法照「從哪個型別進來」分開走，同一個入口用到兩份清單時兩張表都在。
- 同一個成員對同一張表的存取，只要有一筆沒有 `held_by`，那張表就照舊全部都算。

**為什麼**　IMS 的 `CterpCachedList` 收一句 SQL，`CterpMesThicknessOptions` 傳 `dbo.V32`、`CterpMesRawFoilMachines` 傳 `dbo.mms17`。9.96 把每個 `new` 傳的 SQL 都算在讀欄位的方法上，所以只查箔厚的入口也列出生箔機台表。寧可多列也不漏，所以只在確定物件沒有流出去時才縮小範圍。

**代價**　只有路徑清單這樣算；相依地圖、影響圖、`digua query` 還是每一句都算。放在區域變數或交給 DI 的物件照舊全部都算。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/HeldConstructions.cs`、`SqlHolders.cs`、`SqlParameterValues.cs` 的 `ResolveParameter`、`DbAccessCollector.cs` 的 `AddAccess`；`schemas/snapshot.schema.json` 的 `held_by`；`crates/core/src/view/architecture/held_statements.rs`、`call_map_builder.rs` 的 `collect_held_statements`、`route_reach.rs` 的 `is_sent`、`format_visit_key`；測試 `extractors/csharp/tests/Digua.Extractor.CSharp.Tests/Specs/SqlTables/SharedQueryClasses.cs`、`crates/core/tests/specs/entry_routes/shared_sql_classes.rs`

## 9.152 畫面拿掉機制，只留 `digua query mechanism`

**決定**　系統架構「路徑」分頁的「機制」區、局部圖的機制模式、`POST /api/mechanism` 都拿掉（9.144）。`digua query mechanism` 和快照、ViewData 的 `channel_touches` 留著，agent 照樣能查。

**為什麼**　使用者看過之後決定畫面不要這一塊。agent 回答「離線時存到哪、連上後做什麼」還用得到，那一側不佔畫面。

**落點**　`viewer/src/components/EntryCatalog.vue`、`FocusPane.vue`，`viewer/src/composables/useFocusCanvas.ts`；`crates/cli/src/http_exchange.rs` 的 `route_request`；`crates/core/src/query/mechanism_builder.rs`

## 9.153 網址裡勾的路線寫成範圍

**決定**　`path` 的編號排序後，連號的寫成 `1190-1199`，段落之間用 `.` 隔開（`path=1190-1199.1201-1207`）。原本一條路線一個 `path=`，舊網址照樣讀得懂。讀範圍時只看報告裡真的有的編號，亂寫的大範圍不會多跑。

**為什麼**　勾一支 API 的全部路線就有二十個上下的 `path=`，網址越勾越長。編號照路線的 key 排，同一個入口的路線多半連號，一整個入口通常縮成一段。這一段在 `#` 後面，不會送到伺服器，所以沒有伺服器的長度上限，要顧的是貼給別人時不好用。

**代價**　東勾一條、西勾一條時縮不了多少，每條還是要一個編號。

**落點**　`viewer/src/place/id-ranges.ts`、`place-route.ts`；測試 `viewer/src/place/id-ranges.test.ts`

## 9.154 檢核頁六項併成四項，用表格取代卡片

**決定**

- **四項**：循環相依、相依規則、沒有測試引用的類別、程式碼規則。順序固定，不分類。「程式複雜度」「未使用的 import／using」「框架與程式碼規範防呆」都在列專案設了什麼規則，併成「程式碼規則」。
- **側欄每項兩行**：名稱（要看的加「注意」）和一句結果，例如「讀到 78 條規則，沒有違反」。明細第一行是同一句。
- **圖示列的數字是有幾項要注意**（`attentionCount`），跟相依地圖上方的按鈕同一個數字。原本只數最嚴重的那一種，三項要注意只寫 2。沒有要注意的就不掛，不再打綠勾。`GuardStatus` 的四種狀態畫面上分不出來，改成 `needsAttention`。
- **相依規則**：表格寫前端、後端各有幾條線有規則管、幾條沒有。「檢查了哪些規則」照 `boundary_rules` 列，這是真的拿來檢查的規則；原本照 `guard_sources` 列，那是另外用文字比對抓的，IMS 有 74 條只列出 16 條。讀不懂而跳過的規則（`skipped_rules`）寫出名稱。
- **規則分組**（`groupRules`）：一份設定檔超過 12 條時，照名稱第一段分組（`layer-lib`、`layer-api` 是 `layer`），收起來，可以搜尋。同一組每條說明結尾都有的括號只寫一次。只有一條的，和 `no-`、`not-` 開頭的，放在「其他」。
- **程式碼規則**：一條規則一列，前端、後端並排。整區都找不到才標橘色「沒找到」，不寫「沒有設定」：專案自己寫的 analyzer digua 讀不到，IMS 後端就是這樣設複雜度上限的。
- **沒有測試引用的類別**：一張表。超過 50 個才照資料夾分組。說明寫清楚只看測試的程式有沒有用到類別。
- **拿掉**：「防線主題總覽」、涵蓋層級的綠色標籤、「需要處理的項目 0」的空框、只裝了 ArchUnitNET 或 NetArchTest 套件的 `.csproj` 卡片（同一個工具已經有測試檔時）。
- **版面看這一塊的寬度**（`@container`），不看視窗：終端機預設開在右邊，1400px 的視窗只剩約 480px 給檢核頁。窄於 760px 時，表格的按鈕和規則的說明換到下一行。

**為什麼**　使用者說這一頁 AI 味很重、沒意義的卡片很多，展開後很長、混在一起難讀，字也太小。卡片裡大多是專案設了什麼，不是哪裡有問題；真正的結果（`summary`）算好了卻沒有顯示。

**代價**

- 三項併成一項後，複雜度和未使用的 import 都沒設時只算一項注意，要看那句結果才知道缺哪些。
- 分組只看名稱，專案取名沒有共同開頭時會全部落在「其他」。
- 舊的報告沒有 `boundary_rules`，會寫「沒有找到相依規則」，要重新分析。

**落點**　`viewer/src/filter/architecture-guards.ts` 的 `buildArchitectureGuards`；`boundary-rules.ts` 的 `buildBoundaryRules`；`rule-groups.ts` 的 `groupRules`；`code-rules.ts` 的 `buildCodeRules`；`code-rule-table.ts`；`lint-rules.ts`；`finding-groups.ts`；`viewer/src/components/ChecksPane.vue`、`ChecksSidebar.vue`、`ChecksCycles.vue`、`ChecksBoundaries.vue`、`ChecksRuleSet.vue`、`ChecksUntested.vue`、`ChecksCodeRules.vue`、`ChecksSupport.vue`、`checks-pane.css`、`ActivityRail.vue`；`viewer/src/i18n/*/guards.ts`；測試 `viewer/src/filter/*.test.ts`、`viewer/e2e/architecture.e2e.ts`

## 9.155 測試寫成「功能 → 規則 → 例子」，用中文

**決定**

- 測試分成兩種。**規則**：壞掉時，用 digua 的人會用自己的話抱怨，寫明功能、規則、例子三層。**不是規則**：計算細節、格式契約、結構防線，測試內容照舊，只標類別：Rust 寫 `//! 不是規則：計算細節`，C# 寫 `[Trait("Kind", "計算細節")]`，TypeScript 和 viewer 包在 `describe('不是規則：計算細節')` 裡。
- **功能**是使用者認得的東西，例如「搜尋」，不是模組或檔名；**規則**是一句完整的話；**例子**講具體情況和結果。
- **Rust**：檔案開頭兩行 `//! 功能：…`、`//! 規則：…`，每個 `#[test]` 上面一行 `///` 寫例子；放 `crates/<crate>/tests/specs/<功能>/<規則>.rs`，一條規則一個檔，好幾條規則共用的準備程式放 `tests/specs/fixtures/`，整包編成一個測試執行檔 `specs`。用到私有函式的留在正式程式的檔案裡，一條規則一個模組，模組上面寫同樣兩行，模組之間平行，不包在 `mod tests` 裡。
- **C#**：`[Trait("Feature", …)]`、`[Trait("Rule", …)]`，例子寫在 `DisplayName`；放 `Specs/<功能>/<規則>.cs`。
- **TypeScript extractor、viewer、e2e**：`describe('功能：…')` 裡面放 `describe('規則：…')`，一個檔只放一個功能；extractor 放 `test/specs/<功能>/`，viewer 放 `src/specs/<功能>/`，e2e 留在 `viewer/e2e/`，一個檔可以有好幾個功能。
- **用 lint 擋**：沒寫功能、規則、例子，也沒標類別的測試過不了；功能名要在 `docs/test-specs/features.json` 裡，規則測試要放在那個功能的資料夾，同一種語言裡一條規則只能屬於一個功能，規則和例子要有中文、句尾不加句號。Rust 由 `cargo xtask lint` 擋，viewer 由 ESLint 擋，兩個 extractor 沒有能掛這條的 lint，各用一個測試擋。
- 現有測試都搬完了。`docs/test-specs/pending.txt` 是還沒改寫的檔案名單，現在是空的，只留給開著的分支合併時暫放；改寫好沒拿掉也會被擋。

**為什麼**　測試名稱是英文，又照模組分，不看程式碼就不知道某個功能有哪些規則、有沒有測過。

**考慮過的作法**

- Rust 用中文函式名：識別字不能有空白和標點，句子讀不下去。
- Rust 用巨集包出三層：`cargo xtask lint` 和 rustfmt 看不到巨集裡面的程式。
- 規則模組包在 `mod tests` 裡：巢狀多一層，過不了 clippy 的 `excessive_nesting`。
- viewer 一條規則一個檔：vitest 每個檔都要開一次 jsdom，整體會變慢。

**代價**

- Rust 的例子寫在 `///`，`cargo test` 的輸出看不到中文，要看原始碼，或跑 `cargo xtask specs` 列出來。
- 同樣的檢查寫了四份，改寫法要四份一起改。
- viewer 的測試檔從 105 個變 153 個，每個檔都要開一次 jsdom，`vitest` 在同一台機器上從約 10 秒變成約 14 秒。
- 句子寫得好不好懂、例子和斷言合不合，機器擋不了，要靠人看。

**落點**　`docs/test-specs/features.json`、`docs/test-specs/pending.txt`；`xtask/src/rules/test_specs.rs`、`spec_group.rs`、`spec_outline.rs`；`viewer/eslint-rules/test-specs.js`；`extractors/typescript/test/spec-format.test.ts`；`extractors/csharp/tests/Digua.Extractor.CSharp.Tests/SpecFormatTests.cs`；`crates/core/tests/specs/`、`crates/cli/src/merge_request_link.rs`、`extractors/csharp/tests/Digua.Extractor.CSharp.Tests/Specs/`、`extractors/typescript/test/specs/`、`viewer/src/specs/`；`.claude/skills/rust-coding/SKILL.md` 第 6 節、`.claude/skills/csharp-extractor-coding/SKILL.md`

## 9.156 extractor 列出每個測試，種類照程式實際碰到什麼判斷

**決定**　快照和 ViewData 多一份 `test_cases`：每個測試的名稱、外層分組、自己標的標籤、種類、判斷依據、有沒有跳過、位置。種類有四種：

| 種類 | 條件 |
|---|---|
| e2e | 操作瀏覽器（Playwright、Selenium、Puppeteer、Cypress 這些） |
| 整合 | 連到真的資料庫、快取、網路，或跑起後端；前端是畫出畫面，再配一個攔截請求的假後端 |
| 單元 | 以上都沒有 |
| 未知 | 有可能連到，但要看執行時用哪個實作；或有呼叫解析不出來 |

- **C#** 從測試方法、它的類別和共用 fixture 開始，沿著呼叫往下追，看建立或呼叫了哪些型別。介面方法只追到路上真的建立或註冊過的實作：那個實作是測試自己建立的，算整合；是正式程式在別處建立的，只能算猜測，標未知。被 Moq、NSubstitute、FakeItEasy 換掉的型別不追。
- **參數是不是 null 會影響走哪一邊**：`AddRepositories(null)` 不會走進 `if (configuration != null)`；有傳值時，`source ?? RealSource.Default` 不會走到右邊。只有這次呼叫確定是 null 或確定有值才跳過，不確定就兩邊都看。
- **TypeScript** 看測試檔直接和間接 import 了哪些套件，被 `vi.mock`、`jest.mock` 換掉的不追。同一個檔案的測試種類都一樣。
- 不看資料夾、專案名稱，也不看標籤。

**為什麼**　每個專案的資料夾和命名都不同，只有「實際碰到什麼」換了專案還成立。介面只猜得到實作時，寧可寫未知：拿 `controlpanelapi` 對答案，靠猜才連到資料庫的測試，402 個裡有 394 個其實是單元測試。

**驗證**　用專案名稱裡的 `UnitTest`、`IntegrationTest` 當答案：

| 專案 | 測試數 | 跟專案名稱不同 | 未知 |
|---|---|---|---|
| `goodsrecsystem` | 803 | 0 | 118 |
| `controlpanelapi` | 10,120 | 172 | 408 |
| IMS | 6,481 | 74 | 59 |

`controlpanelapi` 那 172 個裡，有一部分是放在整合專案、但沒有連線的純計算測試，專案名稱不一定才是對的。

**代價**　追的是「有可能走到」，不是真的執行，所以條件分支兩邊都算；用反射換掉的實作看不出來。專案 build 失敗時，它的測試不會列出來，或大多是未知。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/TestCaseCollector.cs`、`TestLevels.cs`、`TestTrace.cs`、`TestStarts.cs`、`TestTouches.cs`、`NullArguments.cs`、`ProgramMembers.cs`、`MemberFactsReader.cs`、`TestAttributes.cs`、`TestTags.cs`；`extractors/typescript/src/collectors/test-cases.ts`、`test-level.ts`；`crates/core/src/schema/test_case.rs`；`schemas/snapshot.schema.json` 的 `test_case`；測試 `Specs/TestList/`、`extractors/typescript/test/specs/test-list/`、`crates/core/tests/specs/test_list/`，fixture `fixtures/csharp/call-graph/Shop.Tests/Levels`

## 9.157 「測試」頁照 功能 → 規則 → 例子 排，專案沒有標規則就照它自己的結構排

**決定**　左邊圖示列在資料庫和檢核之間多一個「測試」，報告有測試才出現。左欄是搜尋、篩選和功能清單，主畫面列出規則和例子，點例子用原本的「細節」面板看原始碼和種類的判斷依據。

- **認出規則**：不認固定的標籤名稱。把 xUnit 的 `[Trait]` 這類標籤，和寫成「名稱：內容」的 `describe` 標題放在一起，找出一對標籤：一條規則只屬於一個功能，而且規則多半寫成一句話。C# 和 TypeScript 分開認，同名的功能會合在一起。只比最常出現的 8 個名稱，因為標題裡剛好有冒號的很多。
- **沒有標規則的專案**：C# 照類別、被測方法、情境排，TypeScript 照檔案、`describe`、測試排，名稱保留原文。同一個專案兩種都有時，沒寫規則的收在左欄最底下。
- 一條規則先列 2 個例子，其他的展開才看得到；搜尋時，符合的例子一定列出來。
- 搜尋只比對文字，每個詞都要出現在功能、規則或例子裡。有寫規則和沒寫規則的分開列，但另一邊也有符合的，會寫出幾個並附按鈕，不會讓人以為沒測過。

**為什麼**　這一頁要回答「某個功能有哪些規則、測過沒有」，不看程式碼的人也要讀得懂。標籤名稱每個專案都不同，寫死 `Feature`、`Rule` 換了專案就認不出來。

**代價**　這裡只看得出有沒有寫測試，看不出有沒有通過，畫面上有寫明。換個說法就搜尋不到。跟檢核一樣，重新整理後會回到地圖。

**落點**　`viewer/src/filter/test-layers.ts`、`test-catalog.ts`、`test-search.ts`；`viewer/src/composables/useTestCatalog.ts`、`useTestFilter.ts`、`useRailTab.ts` 的 `RailScreen`；`viewer/src/components/TestsSidebar.vue`、`TestsPane.vue`、`TestRuleItem.vue`、`TestDetails.vue`；`viewer/src/view-data/test-details.ts`；測試 `viewer/src/specs/test-list/`、`viewer/e2e/tests.e2e.ts`
