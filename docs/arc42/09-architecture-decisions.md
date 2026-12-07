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

**決定**　DI 註冊用 Roslyn 掃 `AddScoped<I, T>()` 這類呼叫取得，不像 Projections 那樣實際啟動 app。尚未實作。

**為什麼**　執行 app 的啟動程式碼需要設定檔、環境變數，甚至會嘗試連 DB；CI 裡失敗的原因多、速度慢。

**代價**　掃不到用反射或 Scrutor 動態掃描組件的註冊。在那之前，介面有多個實作時會多報（11.2）。

**落點**　`extractors/csharp/`（預定）

## 9.5 SQL 解析放在 Rust

**決定**　extractor 只輸出還原好的 SQL 字串（含佔位符），由 `digua-core` 用 `sqlparser`（MySQL dialect）解析出操作類型和表名。尚未實作。

**為什麼**　之後 Python、Go 的 SQL 字串可以共用同一套解析器。

**代價**　extractor 和 `digua` 之間多傳一段文字；佔位符的格式成為兩邊的合約。

**落點**　`crates/core/src/sql/`（預定）

## 9.6 影響範圍存成子圖，不存成樹

**決定**　`impact.json` 的 `graph` 是所有改動合起來的影響子圖：往上是追到入口的所有 symbol，往下只留走得到 SQL 的那幾條路，再加上資料表節點和讀寫的邊；每個節點標上它在哪一層（頁面、前端、GraphQL 文件、後端入口、後端、資料表）。每個改動在 `nodes` 列出它用到的節點，HTML 報告依勾選的改動挑節點來畫。超過 3,000 個節點就截斷，並標 `truncated`。

**為什麼**　同一個 method 被很多地方呼叫時，存成樹會重複展開，檔案會大到沒辦法用。往下只留走得到資料表的路，是因為往下全部列出來，一個共用工具就會拉出上千個節點，reviewer 最在意的是會碰到哪些表。

**代價**　往下走、但沒碰到資料表的呼叫不會畫出來；截斷時哪些節點被留下來只看 id 的順序。

**落點**　`crates/core/src/impact/impact_graph.rs` 的 `ImpactGraph::new`、`crates/core/src/impact.rs` 的 `collect_change_nodes`、`collect_table_paths`

## 9.7 Compilation 用 build 重播，不用 MSBuildWorkspace

**決定**　照 Projections 的 .NET helper：跑專案自己的 `dotnet build`，用 `-getItem:CscCommandLineArgs` 拿到 csc 參數，再用該 SDK 自帶的 Roslyn 重建 Compilation。

**為什麼**　`MSBuildWorkspace` 常遇到 MSBuild 版本衝突和載入失敗；build 重播拿到的 Compilation 跟真正編譯時一模一樣，source generator 也會跑。

**代價**　需要 .NET SDK 8.0.100 以上（`-getItem` 需要 MSBuild 17.8）；`net462` 這類無法在 Linux build 的專案分析不到。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Build/BuildReplay.cs`、`Roslyn/CompilationFactory.cs`；做法參考 githubnext/projections 的 `packages/extractors/dotnet-support/`（MIT）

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

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Graph/ResolverLambdas.cs`、`GraphTypeNames.cs`、`CompilationWalker.cs` 的 `WalkResolver`、`BodyHasher.cs`

## 9.13 把方法當參數傳也算一條邊

**決定**　沒有被呼叫、但解析得到一般方法的名稱（`Load(repo.GetAsync)`、`Select(Map)`），記成一條 `calls` 邊，resolution 是 `delegate`。attribute 裡的名稱、`nameof`、建構子、lambda、local function 不算。

**為什麼**　PoC 驗證的 repo 用 `Accessor.LoadAsync(repo.GetUsersByUserIdsAsync, ...)` 這種寫法批次載入資料，只看 `x.Foo()` 的話，resolver 到 repository 這段會整條斷掉。HEAD 上有 601 條這種邊。

**代價**　方法被當參數傳，不代表一定會被呼叫；報告會多出少數實際上走不到的路徑。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Graph/ReferenceCollector.cs` 的 `IsMethodGroup`

## 9.14 用 `git archive` 抽檔，build 只取 csc 參數、不編譯

**決定**　`digua analyze` 用 `git archive` 把兩個版本抽到暫存目錄。extractor 對每個專案跑 `dotnet build -t:Compile -p:BuildProjectReferences=false -p:SkipCompilerExecution=true`：只跑到產生 csc 參數，不實際編譯，也不去 build 它引用的專案。之後依引用順序建 Compilation，被引用的先建；csc 參數裡指向 repo 內其他專案輸出、但檔案不存在的引用，改用那個專案在記憶體裡的 Compilation。被當成分析器或 source generator 引用的 repo 內專案，另外真的編譯一次，才有 dll 可以載入。

**為什麼**　`git archive` 一樣不動被分析 repo 的工作目錄，又比 bare repo 加 `cat-file` 簡單。原本每個專案跑 `-t:Rebuild`，引用越多的專案，它依賴的專案就被重新編譯越多次，一個版本就要好幾分鐘到十幾分鐘。不編譯之後，每個專案只剩還原套件和跑到 `CoreCompile` 的時間。用 `-t:Compile` 而不是 `-t:Build`，是因為不編譯就沒有 dll，`Build` 後面複製輸出檔的步驟會失敗；另外 `-getItem` 一定要配 `-t`，沒指定 target 時 MSBuild 只做評估、不會跑任何 target。

**代價**　repo 內的 source generator 專案要真的編譯，這段沒有 fixture 測試；跳過編譯也就看不到 build 時期才發生的錯誤，被分析的版本要是根本編譯不過，報告不會知道。暫存目錄放的是完整的檔案樹，大 repo 會吃磁碟。

**落點**　`crates/cli/src/git.rs` 的 `export_tree`、`extractors/csharp/src/Digua.Extractor.CSharp/Build/BuildReplay.cs` 的 `CreateBuildArguments`、`Build/AnalyzerProjects.cs`、`Roslyn/CompilationOrder.cs`、`Roslyn/CompilationFactory.cs` 的 `CreateReference`

## 9.15 SQL 的操作看語句開頭，表名交給 sqlparser 的走訪

**決定**　一條 SQL 語句的操作看它印回文字後的第一個關鍵字（`SELECT`、`INSERT`、`UPDATE`、`DELETE`、`WITH`、`REPLACE`）；表名用 `sqlparser` 的 `visit_relations` 收集，第一個表是那條語句的目標，其他的都算 `SELECT`。解析前先把 Dapper 的 `IN @Ids` 改成 `IN (@Ids)`；解析失敗就用關鍵字掃 `FROM`、`JOIN`、`INTO`、`UPDATE` 後面的名稱，標成 `heuristic`。

**為什麼**　`sqlparser` 的 AST 幾乎每個版本都在改，`Update`、`Insert` 的欄位名換過好幾次；看開頭關鍵字和走訪 relation 都是穩定的 API。PoC 驗證的 repo 有 364 處 `IN @Ids`，不先改寫就全部解析失敗。

**代價**　CTE 的名字也會被當成表；`INSERT ... SELECT` 這類語句，只有第一個表會被記成寫入。

**落點**　`crates/core/src/sql.rs` 的 `parse_table_accesses`、`rewrite_list_parameters`、`collect_keyword_accesses`

## 9.16 publish 用 curl 打 API

**決定**　`digua publish` 用 `curl` 打 GitLab Notes API 和 GitHub Issue comments API，不在 Rust 裡加 HTTP 套件。token 寫進暫存的 header 檔，用 `--header @檔案` 交給 curl。

**為什麼**　Rust 的 HTTPS 套件會帶進 TLS 的實作和憑證清單，授權和建置都變複雜；CI image 本來就有 curl。header 檔讓 token 不會出現在 process 清單裡。

**代價**　執行環境要有 curl；HTTP 這段沒有單元測試，只用假的 GitLab 伺服器驗證過一次（新增、原地更新、token 錯誤三種情況）。

**落點**　`crates/cli/src/forge/http.rs` 的 `send_request`、`crates/cli/src/forge/gitlab.rs`、`github.rs`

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

**落點**　`crates/core/src/link.rs` 的 `link_requests`、`is_path_matching`；`crates/core/src/impact.rs` 的 `collect_unvisited_callers`

## 9.20 TypeScript extractor 用 TypeScript 6.0.3 的 Compiler API

**決定**　`extractors/typescript` 用 `typescript` 6.0.3（`package.json` 鎖確切版本），GraphQL 文件用 `graphql` 16 解析，esbuild 打包成單一 `.cjs` 檔，用 `node` 執行。

**為什麼**　npm 上最新的 7.0.2 是 Go 寫的原生版本，套件沒有 `main`，也沒有 JavaScript 的 Compiler API；6.0.3 是最後一個有 API 的版本。打包成一個檔，CI 不用 `npm install`。`graphql` 17 要 Node 22，GitLab 範本在 .NET SDK image 裡用 apt 裝到的是 Node 20，所以用 16。

**代價**　停在 6.x，之後 TypeScript 加的新語法這版不認得；要等原生版提供 API，或改走它的 language server。bundle 約 9.6 MB。

**落點**　`extractors/typescript/package.json`、`extractors/typescript/src/program-factory.ts`

## 9.21 一個 TypeScript extractor，框架各寫一層轉接

**決定**　不是每個框架各寫一個 extractor。import 解析、型別推導、呼叫指向哪個函式交給 Compiler API，React、Vue 共用；框架之間不同的只有「什麼算元件」「元件之間怎麼引用」「route 怎麼宣告」。第一版只有 React：元件是名字大寫開頭（或 `default`、`render`）而且有 JSX 的函式；JSX 標籤是 `renders` 邊；react-router 的 `<Route>`（含巢狀與 `index`）和傳給 `createBrowserRouter`、`useRoutes` 的 route 物件是頁面入口，外層 layout 的元件也算進每個子頁面。

**為什麼**　難的部分（型別、path alias、re-export、`lazy(() => import(...))`）只寫一次，加框架時只補框架自己的規則。

**代價**　React 的規則目前直接寫在幾個檔裡，還沒抽成轉接層的介面；加 Vue 之前要先抽出來。

**落點**　`extractors/typescript/src/declared-symbol.ts`、`route-collector.ts`、`reference-collector.ts`

## 9.22 TypeScript extractor 不需要被分析 repo 的 `node_modules`

**決定**　Program 開 `noLib`、`types: []`，不讀 `node_modules` 裡的型別。第三方函式庫的呼叫靠名字認：`gql`／`graphql` tag（沒有 tag 的字串，開頭是 `query`／`mutation`／`subscription` 而且解析得過，也算 GraphQL 文件）、`fetch`、`axios` 和 `axios.create` 建出來的變數、`Route`、`createBrowserRouter`／`useRoutes`。只有 repo 內的 import（相對路徑）解析失敗才記成 `unresolved-symbol`。找得到 tsconfig、jsconfig 就照它建 Program，並跟著 project references 找下去；沒有的 `package.json` 資料夾，當成 `allowJs` 的專案分析。測試檔（`*.test.*`、`*.spec.*`、`__tests__`、`__mocks__`）不分析，跟 C# 略過測試專案一樣。

**為什麼**　CI 用 `git archive` 抽出的版本沒有 `node_modules`；跑 `npm install` 很慢、要連 registry，還會執行套件的 install script。很多 React 專案只寫 `.jsx`，根本沒有 tsconfig。

**代價**　靠名字認：axios 換名字 import、自己包一層 HTTP client、自己包的 route 元件都認不到（11.16、11.17）。呼叫第三方套件的地方不會出現在圖上。

**落點**　`extractors/typescript/src/program-factory.ts` 的 `ANALYSIS_OPTIONS`、`project-discovery.ts`、`http-requests.ts`、`graphql-tags.ts`、`route-collector.ts`

## 9.23 TypeScript 只有模組最上層的宣告是 symbol

**決定**　模組最上層的 function、指定給 const 的函式（含 `memo(...)`、`lazy(...)` 這種包一層的）、最上層物件裡的函式（`orderApi.update`）、class 成員、`gql` 文件各是一個 symbol。函式裡面再定義的函式（事件處理、`useCallback`）不算，裡面的呼叫算在外層的 symbol 上。

**為什麼**　元件裡的 handler 沒有穩定的名字，拆成 symbol 的話，改名或換位置就被當成刪除加新增；算在元件上，改 handler 就是改元件，報告也比較好懂。

**代價**　大元件裡改了任何一個 handler，整個元件都算改動，往上追到的頁面是整個元件出現的頁面。

**落點**　`extractors/typescript/src/declared-symbol.ts` 的 `listDeclaredSymbols`

## 9.24 HotChocolate 的 resolver：annotation 寫法是 public 方法，code-first 寫法是 lambda

**決定**　HotChocolate 用 annotation 寫法時，下面這些 class 裡的 public 方法各是一個 `graphql` 入口，symbol 種類是 `resolver`：用 `AddQueryType<T>()`、`AddMutationType<T>()`、`AddSubscriptionType<T>()` 註冊的 class；標了 `[QueryType]`、`[MutationType]`、`[SubscriptionType]` 的 class；`[ExtendObjectType("Query")]`（或 `typeof(T)`、`ExtendObjectType<T>`）擴充的 class；`[ObjectType<T>]`、`[ObjectType]` 的 class。路由是「GraphQL 型別名.欄位名」：型別名是根型別名，或被擴充的型別的 `[GraphQLName]`、class 名；欄位名取 `[GraphQLName]`，沒有就照 HotChocolate 的慣例，方法名去掉開頭的 `Get` 和結尾的 `Async`，第一個字小寫。`[GraphQLIgnore]` 的方法不算。code-first 寫法（繼承 `ObjectType<T>`、`ObjectType`、`ObjectTypeExtension`，或 `[ObjectType<T>]` class 的 `Configure`）裡，傳給 `Resolve`、`ResolveWith` 的 lambda 照 9.12 的方式各自是一個 resolver；欄位名從 `Field("x")` 或 `Field(x => x.Prop)` 讀，型別名依序取 attribute 或根型別註冊、`descriptor.Name(...)`、`ObjectType<T>` 的 `T`，最後是 class 名去掉結尾的 `Type`。

**為什麼**　HotChocolate 的欄位就是一般的方法，不像 GraphQL.NET 寫成 lambda，所以直接把方法標成入口，路由用 GraphQL 的名字，前端的根欄位才對得上（9.19）。註冊根型別的呼叫跟 class 不在同一個檔，所以每個 Compilation 先掃一次 `AddQueryType<T>()` 這類呼叫。

**代價**　判斷靠 attribute 和方法的名字，不引用 HotChocolate 的組件。`Resolve(方法名)` 直接傳方法、`AddQueryType(d => ...)` 在註冊時直接寫欄位，這兩種認不到（11.20）。根型別在別的專案註冊時，只有那個專案的 Compilation 知道它是根型別。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Graph/HotChocolateResolvers.cs`、`HotChocolateRoots.cs`、`ResolverLambdas.cs`、`CompilationWalker.cs` 的 `WalkMember`、`FindResolverTypeName`

## 9.25 前端的網址、route 設定、包裝函式，用靜態推算追值

**決定**　TypeScript extractor 用同一套推算（`static-values.ts`）追值。推算的結果是一組候選值（最多 32 個），認得：常數、常數物件的屬性、`obj[key]`（key 算不出來就取每一個屬性）、`?:`（條件算不出來就兩邊都算）、`??`、`||`、`let` 和它之後的 `=`、`+=`、解構（含 `...rest`）、`map` callback 的參數、函式參數、repo 裡函式的回傳值（把參數對到傳入的值再推算）、class 的欄位（初始值、建構子裡的 `this.x = ...`、`new` 的時候傳的參數）、嵌入的 `gql` 文件。四個地方用到它：

- `陣列.map(({ path, component: Page }) => <Route path={path} element={<Page />} />)`：對陣列的每個元素各展開一個 route，`map` 裡再 `map` 也照樣展開；沒有元件的元素不算頁面
- 頁面元件裡的 `<Routes>`、`useRoutes`：所有檔案分析完之後，找出會畫到這個元件的 route 裡最近的幾個（底下沒有別的候選），各接一次它們的路徑（去掉結尾的 `/*`），所以同一個元件掛在幾個地方就有幾個頁面
- 包裝函式：網址取自參數，而且把參數換成萬用段之後整個網址都算不出來，或參數名字看起來就是網址（`url`、`path`、`endpoint`……），或網址用到 class 的 `this.x`，就當成包裝函式。它自己不送請求，呼叫它的地方把實際傳的字串和 `method` 代進去；`this.x` 從呼叫的物件找回 `new` 的那一行。包裝函式呼叫包裝函式、透過區域物件（`send({ path })`）傳下去，都會跟著追
- GraphQL 文件：用參數組出欄位名的函式（`` gql`mutation { ${name}(...) }` ``）也當成包裝函式，由呼叫端代入；解析失敗時把算不出來的部分拿掉再解析一次

**為什麼**　驗證時兩個真實前端都用到這些寫法：route 用設定陣列產生、頁面裡再分一層 `<Routes>`、HTTP 呼叫都經過自己的 `apiRequest`、GraphQL 欄位名用設定物件或參數組出來。不追的話，大部分頁面收在一個 `/*` 裡，HTTP 請求全部是動態網址。追完之後，一個前端的動態斷點從 10 處降到 3 處（兩處是下載使用者圖片的網址，一處是 `reduce` 組出來的查詢），另一個從 1 處降到 0 處。

**代價**　不執行程式，所以 `reduce`、迴圈、陣列的 `join` 組出來的值，以及從 API 拿到的資料，都算不出來（11.16）。候選值超過 32 個會截掉。從多個候選值展開出來的請求會標 `speculative`，接得上後端就照接，接不上就當成不存在的組合，不算進「對不上」；代價是這種請求要是真的打到不存在的端點，報告也不會說。包裝函式的判斷有一部分靠參數名字，名字取得不像網址、前面又有固定前綴的包裝函式（`fetch('/api/' + id)`）會被當成一般函式，自己送出 `/api/*` 的請求。分析時間比只看字面值多（兩個前端各約 30 到 50 秒，機器忙的時候會更久）。

**落點**　`extractors/typescript/src/static-values.ts`、`route-collector.ts` 的 `expandMapBindings`、`route-mounts.ts` 的 `resolveRouteMounts`、`request-forwarders.ts` 的 `isForwardingUrl`、`graphql-requests.ts` 的 `emitGraphqlRequests`

## 9.26 ASP.NET Minimal API 的端點是入口

**決定**　`MapGet`、`MapPost`、`MapPut`、`MapDelete`、`MapPatch` 的第二個參數是 handler：傳 lambda 時，lambda 自己是一個 symbol（id 後面接 `#endpoint(路由)`），入口種類 `http`；傳方法名時，那個方法就是入口。路由是第一個參數的常數值，前面接上 `MapGroup("/前綴")` 的前綴，`MapGroup` 的結果存在區域變數裡也追得到。每個 Compilation 先掃一次這些呼叫。

**為什麼**　驗證時一個後端的 HTTP 端點全部用 Minimal API 寫，前端打過去的請求一個都接不上。

**代價**　路由不是常數時寫成 `*`；`MapMethods`、`MapFallback`、從擴充方法回傳的 group 認不到。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Graph/MinimalApiRoutes.cs`、`CompilationWalker.cs` 的 `WalkEndpointHandler`

## 9.27 呼叫 DataLoader 的 `LoadAsync` 接到批次方法

**決定**　呼叫 `LoadAsync`、`LoadRequiredAsync` 時，如果 receiver 的型別（或它的基底）有 repo 裡寫的 `LoadBatchAsync`、`LoadGroupedBatchAsync`、`LoadSingleAsync`，就加一條 `delegate` 邊過去。receiver 是 `IXxxDataLoader` 這種 HotChocolate 產生的介面時，接到標了 `[DataLoader]`、名字照 HotChocolate 的規則對得上的方法（`GetXxxAsync` 對 `XxxDataLoader`）。

**為什麼**　DataLoader 的批次方法是框架呼叫的，靜態分析只看得到 `LoadAsync`。驗證時一個改到 DataLoader 的 MR，43 個改動有 32 個因此追不到入口。

**代價**　靠方法名和命名規則，自己改過 DataLoader 名字的認不到。`delegate` 邊不保證那次請求真的會觸發批次。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Graph/DataLoaderBatches.cs`、`ReferenceCollector.cs` 的 `CollectInvocation`

## 9.28 巢狀 GraphQL 欄位用欄位名接到非根型別的 resolver

**決定**　TypeScript extractor 把 GraphQL 文件裡每個巢狀欄位的路徑（`formInstance.cells.fieldCode`，fragment 會展開）寫進 `nested_fields`。接線時，巢狀欄位只看最後一段的欄位名，接到所有非 `Query`／`Mutation`／`Subscription` 型別上同名的 resolver；這些不算進「前端送出的請求」的數量，也不列成對不上。路徑最後一段是 `graphql` 的 HTTP 請求是 GraphQL 的傳輸通道，不接也不計數；`__type`、`__typename` 這類 `__` 開頭的 introspection 欄位不算成請求。

**為什麼**　HotChocolate、GraphQL.NET 的巢狀欄位常有自己的 resolver（`[ObjectType<T>]` 的方法），改了它要追得到用到那個欄位的前端頁面。要照型別精準對上，得知道每個欄位回傳什麼型別，等於要重建整份 schema；用欄位名對，大部分情況就夠了。巢狀欄位大多是一般屬性，沒有 resolver，算進對不上的清單只會是雜訊。

**代價**　不同型別上同名的 resolver 會一起接上，報告可能多列頁面。

**落點**　`extractors/typescript/src/graphql-requests.ts` 的 `collectFieldPaths`、`crates/core/src/link.rs` 的 `match_nested_fields`、`is_graphql_transport`

## 9.29 HTML 報告是一個自帶資料的檔案，用 Cytoscape.js 畫

**決定**　`digua analyze` 多寫一個 `report.html`：左邊是改到的檔案樹，右邊是由上到下分層的影響圖，可以縮放平移、找節點（`/`）、點兩個節點追出中間的路徑（`R`）、點節點看詳細資料、依層隱藏、看小地圖、切換明暗主題。圖用 Cytoscape.js 畫，dagre 由上到下排版。圖上預設畫多少東西見 9.32。前端程式在 `viewer/`，用 esbuild 打包，和 CSS 一起內嵌成 `crates/cli/assets/report-template.html` 並 commit 進 repo；Rust 用 `include_str!` 把範本編進執行檔，執行時把 `impact.json` 的內容塞進 `__DIGUA_DATA__`，`<` 一律寫成 `\u003c`。GitLab 範本的報告連結改指向 `report.html`。

**為什麼**　這個做法是參考 archify：一個檔案打開就能看，不用安裝、不用連網，CI artifact 直接點開。資料是靜態分析算出來的，不靠 AI 產生，所以同一個版本畫出來的圖每次都一樣。範本 commit 進 repo，是為了讓 build Rust 不需要 Node；CI 的 `viewer` job 會重新打包、比對，範本跟原始碼不一致時會擋下來。

**代價**　每份 `report.html` 約 500 KB，大部分是 Cytoscape.js；repo 裡多一個產生出來的檔案，改 viewer 之後要記得重新打包。節點上千個的時候，dagre 排版要等幾秒。為了自動測試，頁面在 `window.__diguaCy` 放了 Cytoscape 物件的參照。

**落點**　`viewer/src/`、`viewer/scripts/build-template.mjs`、`crates/cli/assets/report-template.html`、`crates/cli/src/report.rs` 的 `render_html`、`crates/cli/assets/THIRD-PARTY-NOTICES.md`

## 9.30 EF Core 的讀寫換成等價的 SQL，交給同一套表名解析

**決定**　C# extractor 把 EF Core 的存取寫成 `db_access`：讀 `DbContext` 上的 `DbSet<T>` 屬性或呼叫 `Set<T>()` 是 `SELECT * FROM 表`；對 `DbSet<T>` 或 `DbContext` 呼叫 `Add`、`AddRange`、`Attach` 是 `INSERT`，`Update` 是 `UPDATE`，`Remove`、`RemoveRange` 是 `DELETE`；查詢上的 `ExecuteUpdate(Async)`、`ExecuteDelete(Async)` 是 `UPDATE`、`DELETE`。表名依序取 `ToTable("x")`（看 receiver 是哪個 `EntityTypeBuilder<T>`）、entity 上的 `[Table("x")]`、`DbContext` 上 `DbSet` 屬性的名字，最後才是 class 名；設定常寫在另一個專案，所以先掃過所有 Compilation。連線的線索寫成 `ef-core:<DbContext 名>`。

**為什麼**　驗證的 HotChocolate 後端全部用 EF Core，原本報告上一張表都沒有。換成 SQL 字串，Rust 那邊的表名解析、讀寫分類、影響圖都不用改。

**代價**　先查出來、改了屬性、再 `SaveChanges` 的寫入要追蹤實體狀態，靜態分析看不出來，只會被算成讀取（11.21）。命名慣例（例如 snake_case）、`HasDefaultSchema` 這類全域設定不會套用。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Graph/EfCoreModel.cs`、`EfCoreAccessCollector.cs`、`ReferenceCollector.cs` 的 `CollectNode`

## 9.31 沒寫路由範本的 Controller action 用慣例路由

**決定**　Controller action 的 class 和方法上都沒有路由範本時，用 MVC 的慣例路由產生路徑：範本從 `MapControllerRoute(name, pattern)` 的常數讀，找不到就用 ASP.NET Core 的預設 `{controller=Home}/{action=Index}/{id?}`；`{controller}` 換成去掉 `Controller` 的 class 名，`{action}` 換成去掉結尾 `Async` 的方法名，選填的段（`{id?}`）拿掉。`[action]` token 也照同樣的規則去掉 `Async`。

**為什麼**　驗證的後端有一組登入相關的 Controller 只標 `[HttpPost]`、沒有範本，原本路由寫成 `POST TokenController.Session`，前端打的 `POST /Token/Session` 接不上。

**代價**　只取第一個 `MapControllerRoute`；有好幾條慣例路由、或用 area 的專案，路徑可能不對。關掉 `SuppressAsyncSuffixInActionNames` 的專案，action 名字會多算掉 `Async`。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Graph/ConventionalRoutes.cs`、`EntrypointDetector.cs` 的 `ResolveHttpRoute`

## 9.32 影響圖預設只畫摘要，其他的點了才展開

**決定**　選一個改動時，圖上只畫：
- 改動本身。
- 它影響的入口：同一個路徑只算一次，頁面排前面，最多 6 個，多的收成一個「還有 N 個入口」節點。
- 它會寫入的表。

入口到改動之間畫一條虛線，標「經過 N 層」，點了才把中間那幾層展開。只讀不寫的表收成「另外讀 N 張表」。「完整呼叫圖」要另外按，超過 150 個節點時先確認。

節點都是兩行：第一行是路徑或方法名，超過 36 字從前面截掉；第二行是種類或「入口數」這類摘要。縮放有下限，字會小到看不清楚時，不再縮小，改成拖曳或方向鍵平移。

左邊照 GitHub MR 的檔案樹排：改動依所在檔案分資料夾，只有一個子資料夾的層會併成一行，每層標改動數。點檔案只看那個檔案的改動，勾選可以疊加。圖例、追路徑、小地圖、明暗主題、快捷鍵都收進「說明」面板；小地圖預設關閉。

**為什麼**　一次把改動的整個呼叫子圖畫出來，在真實的 MR 上常常是上百個節點，排版後字小到看不見，連要放大哪裡都找不到。reviewer 第一個想知道的是「哪些頁面和 API 會受影響、會不會寫到哪張表」，中間經過哪些方法是第二步才要看的。版面參考 archify 的生命週期圖：一張圖控制在十個節點左右，每個節點帶一行短說明，進階工具收起來。

**代價**　中間層要點了才看得到，想一眼看全貌的人要多按一次「完整呼叫圖」。同一個入口如果有好幾條路徑，只畫最短的那條。

**落點**　`viewer/src/view-state.ts` 的 `ViewBuilder`、`listDistinctEntrypoints`、`viewer/src/file-tree.ts`、`viewer/src/graph-view.ts` 的 `#fitReadable`

## 9.33 報告的 viewer 改用 Vue 3 和 Vue Flow，前端 lint 跟 Rust 同一套精神

**決定**　`viewer/` 從手寫 DOM 加 Cytoscape 改成 Vue 3 加 Vue Flow（`@vue-flow/core`，MIT），排版用 dagre，Vite 加 `vite-plugin-singlefile` 輸出單一 HTML，再由 `scripts/build-template.mjs` 寫成 `crates/cli/assets/report-template.html`。lint 分四層：
- ESLint：函式長度、陳述式數、巢狀、參數、複雜度、檔案大小、縮寫、註解。
- dependency-cruiser：`lib` 是純邏輯不碰 Vue，`composables` 不 import 畫面。
- vitest 規則測試：函式名動詞開頭、不夾介系詞、`useXxx` 要用到 reactivity、template 和 CSS 不寫註解。動詞和介系詞清單直接讀 `xtask/src/verbs.rs`，前後端共用一份。
- `vue-tsc` 的 strict 型別檢查。

**為什麼**　新的畫面有兩種模式、三種單位、路徑勾選、分區和展開收合，狀態彼此牽動，手寫 DOM 很容易漏更新。節點改成有標籤、兩行字和徽章的卡片，canvas 畫不好，螢幕閱讀器也讀不到；Vue Flow 的節點就是一般元件，縮放、平移、群組節點都現成。規則照 Rust 那邊的精神寫，讓兩邊讀起來是同一種程式。

**代價**　多一組前端套件要維護。Vue Flow 的社群比 React Flow 小。範本一樣要 commit 進 repo，改 viewer 之後要重新打包。

**落點**　`viewer/package.json`、`viewer/eslint.config.js`、`viewer/.dependency-cruiser.cjs`、`viewer/src/test/codeRules.test.ts`、`viewer/vite.config.ts`、`viewer/scripts/build-template.mjs`；畫面的設計見 `docs/design/sketches/README.md`
