# 11. 風險與技術債

依「撞上時會不會有人發現」排序，沒人會發現的排前面。

編號不重排：拿掉的債留空號；原本有幾個編號重複，後來出現的那條改成 11.41 以後的號碼。

## 沒人會發現的

### 11.1 靜態分析追不到的呼叫，看起來像沒有影響

reflection、event、存在變數裡之後才呼叫的 delegate、跨服務的 HTTP 和 Kafka 呼叫，靜態分析都追不到。認得出來的會記成斷點；認不出來的，就是圖上少畫了一條邊，報告裡完全看不出來。

**落點**　`schemas/snapshot.schema.json` 的 `unresolved`

### 11.2 介面有多個實作時會多報

C# 的介面和虛擬呼叫，型別只有一個實作，或 DI 註冊縮到一個時，extractor 記成 `dispatches`，追呼叫改走實際的實作（9.133）。分不出來的還是會多報：開放泛型或 factory 註冊、Scrutor 掃組件、同一個服務在不同 host 註冊成不同實作。這些情況往上追時，實作會經過介面方法，接到所有呼叫這個介面的地方。結果是多報，不會漏報。TypeScript 還沒有對應的處理。

**落點**　`crates/core/src/graph/caller_index.rs` 的 `CallerIndex`；`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/DispatchIndex.cs` 的 `FindTarget`

### 11.3 沒參考 Test SDK 的測試程式會被當成正式程式

判斷測試專案只看 `.csproj` 有沒有 `Microsoft.NET.Test.Sdk` 或 `IsTestProject`。分析器的測試案例這種自己不跑測試的專案（例如放在 `*.UnitTest/TestCases/` 底下），會被當成一般專案分析，裡面的 symbol 混進圖裡。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Reader/ProjectDiscovery.cs` 的 `IsTestProject`

### 11.4 用 `switch` 分派的排程只有一個入口

排程程式用 `Main` 加 `switch (jobName)` 分派工作時，整支程式只有 `Main` 一個入口，報告看不出是哪個工作受影響。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/MainMethodRule.cs`

### 11.5 API、排程、Main 入口只列一條最短路徑

頁面已經改成經過幾個後端入口就列幾條（9.35），最多 5 條。剩下的是頁面以外的入口：同一個 API、排程或 `Main` 有好幾條路徑走到改動時，還是只列最短的那條，例如 Controller 經過兩個不同的 service 走到同一個 repository，報告只看得到其中一個 service。頁面超過 5 條時，多的直接不列，也沒有給數量。同一個後端入口底下如果有好幾條後端路徑，頁面那條也只接最短的一段。

**落點**　`crates/core/src/trace.rs` 的 `walk_callers`、`collect_entrypoint_paths`、`MAX_PATHS_PER_PAGE`

### 11.6 由框架建立的物件，建構子改了會追不到入口

GraphQL 型別和用 DI 註冊的 repository，都是框架在建立物件，程式碼裡沒有人直接呼叫它們的建構子。建構子改了（加欄位、加參數），報告會列成「追不到入口」，其實整個型別的入口都受影響。驗證時一個加新查詢的 MR 就出現 4 個。

**落點**　`crates/core/src/trace.rs` 的 `trace_change`

### 11.7 往下找表會把讀取用的查詢都算進來

往下走的時候，一路上所有送 SQL 的 method 都會被算進來，包括只是為了檢查權限、讀設定的查詢。表的數量因此很多；總覽表只列會寫入的表（9.18），但「讀了哪些表」這份清單大多是雜訊。

**落點**　`crates/core/src/trace.rs` 的 `collect_change_tables`

### 11.15 查不到欄位型別的巢狀 GraphQL 欄位只用欄位名對

巢狀欄位照 `graphql_fields` 的型別一層層接（9.28），但型別表只認 HotChocolate，而且介面、union、descriptor 自己改型別的欄位查不到。路徑中間有一層查不到時，那一段退回看最後一段的欄位名，接到所有非根型別上同名的 resolver：`Order.status` 和 `Invoice.status` 都有 resolver 時，前端查 `order { status }` 也會接到 `Invoice.status`，報告會多列頁面和整串後端呼叫。GraphQL.NET 的後端完全沒有型別表，全部走這個退路。

**落點**　`crates/core/src/link/nested_fields.rs` 的 `match_nested_field`、`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/GraphqlFieldTypes.cs`

### 11.16 執行時才算得出的網址和 GraphQL 欄位追不到

推算不執行程式（9.25）：`reduce`、迴圈、`map`／`filter` 算出來的陣列再 `join` 組出來的網址或查詢，以及從 API 回來的資料（例如下載使用者上傳的圖片），都記成 `dynamic` 斷點，那個請求接不上後端。驗證時一個前端剩 3 處，都屬於這一類。

**落點**　`extractors/typescript/src/collectors/static-values.ts` 的 `renderValueTexts`

### 11.17 靠名字認的第三方呼叫，換個名字就認不到

`import http from 'axios'`、自訂名字的 gql tag、自己包的 route 元件（例如 `<PrivateRoute path>`）都不會被當成請求或頁面，圖上少一段，報告看不出來（9.22）。沒有 tag 的 GraphQL 字串，純字串要整份解析得過才認得；有 `${...}` 的 template 只看開頭是不是 `query`／`mutation`／`subscription` 加名字或括號、大括號有沒有成對，所以剛好長這樣的一般文字會被當成 GraphQL 文件，解析不過時記成一個 `dynamic` 斷點。引數值算不出來時補 `null` 才解析得過的文件，選取的欄位照樣列，但引數值不會出現在報告裡。

**落點**　`extractors/typescript/src/collectors/http-requests.ts`、`graphql-tags.ts` 的 `isUntaggedOperation`、`jsx-route-rule.ts` 的 `ROUTE_TAG_NAME`

### 11.18 掛載點只看圖上的邊

頁面元件裡的 `<Routes>` 要接上哪個父 route，看的是 route 往下走得到哪些元件（9.25）。元件要是執行時才決定（例如依 API 回來的設定挑要畫的頁面），走不到它，它的 route 就少了父 route 的前綴。

**落點**　`extractors/typescript/src/collectors/route-mounts.ts` 的 `listNearestParents`

### 11.19 只寫在打包工具設定裡的 import alias 解析不到

Vite、webpack 的 `resolve.alias` 沒有同步寫進 tsconfig／jsconfig 的 `paths` 時，`@/components/X` 這種 import 解析不到，那條邊就不見；因為不是相對路徑，也不會記成斷點。

**落點**　`extractors/typescript/src/reader/program-factory.ts`、`extractors/typescript/src/collectors/symbol-resolver.ts` 的 `resolveAlias`

### 11.20 HotChocolate 有兩種 code-first 寫法認不到

`descriptor.Field("x").Resolve(SomeMethod)` 直接傳方法（不是 lambda），以及 `AddQueryType(d => d.Field("x").Resolve(...))` 在註冊時直接寫欄位，這兩種不會變成入口（9.24）。改了這種 resolver 呼叫的程式，往上追不到那個欄位，前端也接不上。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/HotChocolateResolvers.cs`

### 11.21 EF Core 追蹤到的修改看不出是寫入

先用 `DbSet` 查出實體、改了屬性、最後 `SaveChanges`，這種寫入只會被當成讀取那張表（9.30）。報告的「會寫入的表」會漏掉它。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/EfCoreAccessCollector.cs`

### 11.22 前端的外部呼叫只認得寫死主機的網址和表上的 SDK

主機寫在環境變數（`import.meta.env.VITE_API`）或設定檔裡的網址，推算不出主機，還是當成一般請求或 `dynamic` 斷點，不會出現在外部服務。SDK 只認 Sentry、Stripe.js、Firebase Storage、GCS 這四個；Google Analytics、地圖、其他雲端儲存這類 SDK，或用 `<script>` 標籤載入、掛在 `window` 上的 SDK，都不會出現（9.36）。

**落點**　`extractors/typescript/src/collectors/url-text.ts` 的 `findExternalUrl`、`sdk-calls.ts` 的 `KNOWN_SDKS`

### 11.23 沒有 `node_modules` 時，前端函式的型別說明不完整

`doc` 的型別取自 checker，但 Program 不讀第三方型別（9.22）：回傳 Apollo、axios 結果的 hook 和函式，回傳型別是 `any` 或乾脆不寫；參數型別如果引用第三方型別，會退回原始碼的寫法。

**落點**　`extractors/typescript/src/collectors/symbol-docs.ts` 的 `readReturnType`、`describeParameter`

### 11.24 後端的外部服務名稱從設定檔讀時只能用猜的

`HttpClient` 的網址或 `BaseAddress` 從 `IConfiguration`、options、環境變數讀時，拿不到主機：`service` 退回具名 client 的名字或呼叫端的型別名，`target` 只剩 HTTP method。`BaseAddress` 只認 `AddHttpClient` 的 lambda 和型別自己的賦值，`ConfigureHttpClient` 這類另外設定的認不到。SDK 只認表上的型別（9.37），AWS S3、SQS、RabbitMQ、Azure Service Bus 這類 client 的呼叫不會出現在外部服務。

搜尋引擎（`search`）的 index 名稱還有這些情況讀不到，只能標 `heuristic: true`：

- index 名稱來自執行時才知道的值：上一個請求的回應（例如先問別名指到哪個 index，再對那個 index 下指令）、環境變數、資料庫。這類參數往呼叫端追不到常數，只能標 `heuristic: true`；驗證的 repo 還有 6 處是這樣（`CountAsync`、`DeleteAsync`、`RefreshAsync` 這些對「目前別名指到的 index」下的指令）。
- 推算只看 appsettings.json，不看 `appsettings.{環境}.json` 和環境變數；正式環境覆寫了索引名稱，畫面上還是設定檔裡的值。
- 參數往呼叫端最多追 3 層；方法、屬性只看回傳的運算式，中間改過值（`name = name.ToLowerInvariant()`）不會跟著改。
- request 物件從別的方法回傳、存在欄位，或區域變數之後才改 index；只會往回看區域變數的初始值一次。
- 介面成員算出 repo 裡每個實作的值，不會追這次呼叫實際傳進來的是哪一個實作，所以會列出「可能是」的全部。
- `DefaultMappingFor<T>(m => m.IndexName("x"))` 這種依文件型別設的預設 index 不認。
- `DefaultIndex` 是整個 repo 依 SDK 各記一個，不會追是哪一個 settings 建出哪一個 client；同一個 SDK 有兩個 client 各設不同的 `DefaultIndex` 時，兩邊都不用。

另外，`Elasticsearch.Net` 的低階 client（`IElasticLowLevelClient`）、`Elastic.Clients.Elasticsearch.Serverless` 和 `OpenSearch.Net` 都不在表上。專案自己把 client 包成另一層（例如驗證的 repo 的 `ReportIndexTransport`），外部呼叫只記在真正碰到 client 的那個方法，呼叫包裝層的地方要靠呼叫圖才看得到。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/HttpClientCalls.cs` 的 `FindTarget`、`HttpBaseAddresses.cs`、`ExternalSdkCalls.cs` 的 `KnownSdks`、`SearchIndexNames.cs` 的 `ReadQualifiers`、`StringValueEvaluator.cs`、`OptionsSections.cs`、`ConfigurationValues.cs`、`CallerIndex.cs`、`SearchDefaultIndexes.cs`

### 11.25 EF Core 的資料表結構只認得常見寫法

`[Index]` attribute、`HasMaxLength`、`HasAlternateKey`、一對一的 `HasForeignKey<T>()`、owned type、繼承對應（TPH、TPT）、shadow property、全域命名慣例（snake_case）、`HasDefaultSchema` 都不會套用（9.39）。結構會少欄位、索引或外鍵，畫面上看起來就像沒有。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/EfCoreFluentCalls.cs` 的 `ReadCall`、`EfCoreConventions.cs`、`EfCoreSchemaTables.cs`、`EfCoreColumnTypes.cs`

### 11.31 前端有幾種 interface 實作和模組層級的呼叫還接不上

9.49 只認三種「這個物件實作了某個 interface」的寫法：最上層 const 的型別註記、`satisfies`、class 的 `implements`。下面這些還追不到：

- 工廠函式用回傳型別標 interface，直接 `return { ... }`（`createRecordCellAccess(): CellAccess<RecordContent>`）
- 用 `as ReportApi` 轉型，或把物件直接寫在傳給別人的參數裡（`new ReportService({ reportApi: { loadChains } })`）
- 沒有 const 承接的最上層敘述（`registerPlugins()`、`createRoot(...).render(<App />)`）

碰到時，實作那一端會變成「追不到入口」，或從 interface 方法完全找不到實作。驗證的 repo 修完 9.48、9.49 之後，剩下的 24 個「追不到入口」裡，22 個是 mock（11.33），2 個只有測試輔助程式在呼叫，還沒看到這條造成的漏追。

**落點**　`extractors/typescript/src/collectors/interface-members.ts` 的 `collectImplementations`，`extractors/typescript/src/collectors/declared-symbol.ts` 的 `isInitializedValue`

### 11.33 mock 與開發用的假後端改動算成「追不到入口」

`frontend/src/api/mock/` 這類 MSW 假後端是開發和展示用的，沒有正式入口，改到它們一律落在 `unreached`，跟真的漏追混在一起。測試檔（`*.test.ts`）extractor 已經不收，不會出現；`e2e/`、`src/test/` 的輔助程式還是 symbol。驗證的 MR 裡這類有 20 個（約 8%），還不到要另外分類的程度。

**落點**　`crates/core/src/trace.rs` 的 `trace_impact`

### 11.36 只有方法算改動：常數、欄位、migration、`Configure` 裡的欄位宣告都看不到

比對兩個版本只比 symbol（方法、建構子、accessor、resolver），下面這些改了不會變成改動：

- 常數和靜態欄位：`const string ImageTooLarge = "IMAGE_TOO_LARGE"` 改了值，前端收到的錯誤碼就變了，但報告只看得到「引用它的方法改了名字」；只改值、不改名字時完全看不到。
- SQL migration：讀進來只拿來建資料表結構（9.40），`DROP COLUMN`、刪資料、`UPDATE` 都不會列在「會寫入的表」。
- HotChocolate code-first 的 `Configure`：拔掉 `descriptor.Field(x => x.Seq)` 這種沒有 resolver 的欄位，是 GraphQL 的契約變更，但 `Configure` 本身不是入口，報告寫「追不到入口」。

驗證時一個拔掉舊相容層的 MR，最需要 reviewer 看的三支 migration 和錯誤碼改名，報告裡都沒有。

**落點**　`crates/core/src/compare.rs`（只比 `symbols`），`crates/cli/src/schema_files.rs` 的 `load_migrations`，`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/HotChocolateResolvers.cs`

### 11.37 後端呼叫樹有上限，動態 GraphQL 的改動會落到畫面路徑

後端呼叫樹最多 400 個節點（9.51），驗證的 repo 171 棵裡有 17 棵被截斷；改動剛好在截掉的那段時，找不到它屬於哪支 API，也不會出現在入口路徑。用 `reduce`、別名函式這種動態寫法組出來的 GraphQL 文件，extractor 讀不出它打哪個欄位，沒有 `requests` 邊，打它的那串前端改動全部算成畫面路徑；驗證時一個報表頁的畫面路徑收了 100 個改動，大多是這個原因。

**落點**　`crates/core/src/trace/route_trace.rs` 的 `MAX_TREE_SYMBOLS`、`touch_trace.rs` 的 `find_screen_path`、`extractors/typescript/src/collectors/static-values.ts`

### 11.38 初始值是 `陣列.map(箭頭函式)` 的常數會被當成函式

前端的引用照「初始值是不是函式」分（第 8 章「圖上的線」），判斷沿用建立 symbol 時的 `isFunctionValue`：呼叫的引數裡有箭頭函式就算函式值，所以 `memo(() => ...)` 認得是元件。代價是 `const LABELS = ITEMS.map((item) => item.label)` 這種用箭頭函式算出來的常數也被當成函式，元件讀它時畫成呼叫線，不是引用線。只影響線的樣式，追蹤範圍不受影響，看圖的人分不出來。

**落點**　`extractors/typescript/src/collectors/declared-symbol.ts` 的 `isValueSymbol`、`isFunctionValue`

### 11.44 守層的測試多半是文字比對，換個寫法就繞得過

第 5 章列的擋法裡，Cargo、clippy、dependency-cruiser 看的是真的相依；extractor 的架構測試和 viewer 的 `graphRules.test.ts` 是對原始碼做文字比對。C# 那邊比對 namespace 字串，用完整型別名以外的寫法（例如別名）引用另一層時可能漏掉；TypeScript 那邊只看相對路徑的 import。`graphRules.test.ts` 抓的是寫法：讀 `.edges`、`.uses`、`.hops`，佇列、`while`、`walk` 開頭的函式；用遞迴或換個變數名從邊一層一層往外找，測試不會紅，viewer 就又自己走圖了（第 4 章規則 3）。review 時看到 viewer 的 `filter`、`layout` 裡出現遞迴，要特別看。

**落點**　`extractors/csharp/tests/Digua.Extractor.CSharp.Tests/ArchitectureTests.cs` 的 `Layer_DoesNotReferenceAForbiddenLayer`、`extractors/typescript/test/architecture.test.ts` 的 `IMPORT_PATTERN`、`viewer/src/test/graphRules.test.ts` 的 `RULES`

## 會被發現的

### 11.9 共用工具改了，報告還是很長

被很多地方呼叫的工具 method 一改，入口可能有幾十個。`summary.md` 的總覽表、依種類分組、把路徑收進 `<details>` 之後已經好讀很多，但入口清單本身還是全部列出。

**落點**　`crates/core/src/summary.rs` 的 `render_entrypoint_groups`

### 11.10 舊版 .NET 專案分析不到

`net462` 這類只能在 Windows build 的專案，報告會標成略過，附上 build 的錯誤（9.7）。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Reader/BuildReplay.cs`

### 11.11 `ra_ap_syntax` 不保證相容

`xtask` 用的是 rust-analyzer 內部 API 的發布版，鎖在 `=0.0.369`。升版時，規則的實作可能要跟著改。

**落點**　`xtask/Cargo.toml`

### 11.12 每個專案還是各跑一次 MSBuild

已經不編譯了（9.14），但每個專案仍然各起一個 `dotnet build`，還原套件、評估專案的時間省不掉。專案多的 repo，主要時間會花在這裡。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Reader/BuildReplay.cs` 的 `RunBuild`

### 11.13 `digua` 等 extractor 沒有時間上限

`digua` 等 extractor 結束沒有上限；extractor 自己對單一專案的 build 有 15 分鐘上限。

**落點**　`crates/cli/src/runner.rs` 的 `run_extractor`

### 11.14 CTE 的名字會被當成表

`WITH recent AS (...) SELECT * FROM recent` 裡的 `recent` 會出現在表清單（9.15）。

**落點**　`crates/core/src/trace/sql.rs` 的 `collect_statement_accesses`

### 11.41 影響圖少了介面方法的節點

改動的入口路徑會經過介面方法，但快照裡介面方法沒有 symbol。`ViewData` 組圖時替這種只出現在邊上的 id 補一個節點，名字就是 id，卡片從 id 推出（`I` 開頭的型別是介面卡），沒有位置資訊，所以點了打不開原始碼，`digua query` 也查不到它。

**落點**　`crates/core/src/view/graph_builder.rs` 的 `find_graph_node`、`classify_bare_layer`，`crates/core/src/view/member_names.rs` 的 `format_symbol_name`，`crates/core/src/query/view_graph_index.rs` 的 `convert_node`

### 11.26 C# 的 class 沒有說明

viewer 的架構模式用 `cs:<Namespace>.<Type>` 拿 class 的摘要和宣告，但 class 不是 symbol，C# extractor 只輸出 method、建構子、resolver 的 `doc`（9.38），class 卡片上沒有說明。`<inheritdoc/>` 也不展開。ViewData 裡其他補充資料（資料表結構、碰到的欄位、外部服務、diff、原始碼連結、symbol 說明、系統地圖）都已經由 Rust 產生，dev 模式也只讀 `viewer/demo/report.json` 這份真資料，只剩 class 說明沒有來源。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Collectors/SymbolDocs.cs`

### 11.27 碰到的欄位有幾種情況算不出來

語句裡有兩張以上的表、欄位又沒寫前綴時，那個欄位不算（9.41）。子查詢的別名跟外層混在一起找，同一個別名在內外層指不同表時會對錯。解析不了的 SQL、還原不出來的 SQL（`dynamic-sql`）沒有欄位資料。`UPDATE` 只列 `SET` 的欄位，`WHERE` 用到哪些欄位看不到。

**落點**　`crates/core/src/trace/sql/column_reader.rs` 的 `ColumnReader::find_table_index`、`parse_column_usages`

### 11.28 SQL 結構檔只認得常見的 DDL

`ALTER TABLE ... RENAME`、`RENAME TABLE`、PostgreSQL 的 `ALTER COLUMN`、欄位的 `FIRST`／`AFTER` 順序、`CREATE TABLE ... LIKE`、view、預存程序裡的 DDL、用 `PREPARE` 執行的字串都不會套用；sqlparser 兩種方言都解析不了的陳述式整句略過，只在 stderr 印一行。路徑上有一層資料夾叫 `migrations`（不分大小寫）的 `.sql` 都當成 migration，只放資料的腳本（例如 `Migrations/PostDeploy/`）也會一起排序套用，裡面的 `INSERT`、`UPDATE` 不影響結構；`db/sql/`、`schema/` 這類不叫 `migrations` 的資料夾不會讀。EF Core 的 C# migration、Flyway 的 `R__` 可重複 migration 不分版本、照檔名排。

同一張表只取優先序最高的來源（9.40），所以 migration 少套用一句，EF Core 原本知道的欄位也會跟著不見。驗證的 repo 有 111 句被略過（多半是 trigger 和 `SET @x = ...`），少掉兩個 EF Core 有的欄位：一個是 `PREPARE` 執行的 `ADD COLUMN`，一個是 sqlparser 解析不了的 `ALTER TABLE`。

**落點**　`crates/core/src/trace/sql/schema_catalog.rs` 的 `SchemaCatalog::apply_statement`、`apply_alter_operation`，`crates/cli/src/schema_files.rs` 的 `is_migration_file`

### 11.29 外部呼叫只要路徑接得上後端就會被拿掉

判斷「打的是自己的後端」只看 method 和路徑接不接得上入口，不看主機。第三方 API 的路徑剛好跟後端的路由一樣（例如後端有 `GET /api/{**path}`），那筆外部呼叫會被拿掉，請求還會接到後端入口，報告多一條不存在的路徑。

**落點**　`crates/core/src/link.rs` 的 `is_same_http_call`、`crates/core/src/view.rs` 的 `collect_external_calls`

### 11.32 report.html 縮到 2.7MB，剩下的大頭是 viewer 本身

驗證的那份報告（308 個改動）一路縮下來：

| | `report.html` | `impact.json` |
|---|---|---|
| 一開始 | 19.8MB | 17.8MB |
| 9.46：只帶路徑上的說明、JSON 不縮排 | 8.5MB | 6.6MB |
| 9.47：嵌入資料 gzip＋base64、拿掉 `changes[].nodes` | 2.7MB | 5.3MB |

`report.html` 已經在 5MB 的目標以下。現在 2.7MB 裡，viewer 本身佔 2.0MB，嵌入的資料只剩 0.66MB；要再縮就得從 viewer 下手（例如 ELK、Vue Flow 的打包大小）。在 headless Chromium 打開同一份報告，`load` 從約 550ms 降到約 100ms，畫面掛上去的時間從約 630ms 降到約 430ms，解壓縮沒有拖慢開啟（前後兩份的 viewer 版本不同，數字只能看量級）。

`impact.json` 沒有壓縮，還有 5.3MB，最大的是 `system_map` 的 `uses`（沒受影響的卡片約 2.0MB）。換成 `view-data.json` 之後會再變大：`nodes`、`edges` 放的是 head 的整張圖（`digua query` 要靠它回答），`docs` 也改回帶每個 symbol 的說明，還多了每條審查路徑的卡片層數和系統架構的入口路線。這份數字還沒在驗證的 repo 上重量過。真的嫌大時，先考慮讓沒受影響的卡片不帶 `uses`（入口路線已經改由 core 算好，viewer 只剩局部圖和架構連線用到它）。

**落點**　`crates/cli/src/report.rs` 的 `render_html`，`crates/core/src/view/architecture/system_map_builder.rs` 的 `build_system_map`

### 11.34 大專案的系統架構還是靠收合撐著

> 已隨系統地圖一起拿掉（9.94）。相依地圖不經過 ELK，一層只有幾十張卡；下面的數字留著當紀錄。

真實報告（前端 2587 個檔案、308 個改動）在 headless Chromium 量的時間：

| | 改前 | 改後 |
|---|---|---|
| 開啟到畫面穩定 | 約 820ms | 約 660ms |
| 切到系統架構 | 約 3.5 秒（347 個節點） | 約 1.0 秒（332 個節點） |
| 展開一個資料夾 | 約 2.3 秒 | 約 0.5 秒 |
| 全部展開（348 個資料夾，檔案收在「其他」） | — | 約 1.5 秒（839 個節點） |
| 勾一條路徑 | 約 30ms | 約 50ms |

快起來的原因是 ELK 只排兩端都展開的線、沒改到的檔案收成「其他」（9.34）。把每個資料夾的「其他」也全部攤開（2765 張卡、6900 條線），在 Node 裡量 ELK 要約 13 秒，所以「全部展開」不攤開檔案。資料夾改用 rectpacking 打包之後（9.34），圖的長寬比接近畫面，但系統架構的線不再由 ELK 排，勾路徑或點類別時畫出的折線可能從別的卡片上面經過。

驗證的 repo（3961 個類別、18525 條使用關係）一個一個展開資料夾時，主執行緒原本會被凍住：845 張卡時展開一次要約 21 秒，點一張卡要約 5.6 秒，看起來像當機。CPU 分析的熱點是 viewer 自己的程式，不是 ELK（ELK 本來就在 Web Worker 裡）：每一列方法判斷有沒有「看細節」時，`findMemberSymbol` 都把整份報告的節點掃一遍；每張卡、每個區塊都用 `find` 在全部卡片裡找自己。改成先建索引、用 id 查表之後，845 張卡時展開一次約 3 秒、點一張卡約 1.2 秒。剩下的成本是 ELK 排版本身（一口氣展開 218 個類別的資料夾約 7.5 秒，但在背景跑，頁面不凍住）和 Vue Flow 建節點。卡片再多上去（例如上千張）還是會慢，目前沒有上限保護。

**落點**　`viewer/src/composables/useElkLayout.ts`、`viewer/src/layout/elk-variants.ts` 的 `listPackedVariants`、`architecture-folders.ts` 的 `listHiddenClasses`、`row-routes.ts` 的 `buildDirectRoute`、`view-data/card-keys.ts` 的 `findMemberSymbol`、`FlowCanvas.vue` 的 `cardsById`、`regionsById`

### 11.35 深度只看單位裡勾著的路徑

卡片在第幾層由 core 對每條路徑各算一次（`ReviewPath.card_depths`），viewer 取勾著的路徑裡最淺的那層；同一個檔案在別的頁面比較淺，這裡還是照這個單位算。改成每條路徑各算之前，viewer 是把勾著的路徑合成一張圖再從頭算，勾好幾條路徑時，一條路徑的根卡在合起來的圖上可能有上層，算出來會比現在深一點；只勾一條（預設）時兩種算法一樣。「只看改動」要先畫的入口卡（`anchor_cards`）也是每條路徑各算、再取聯集，改動經過兩條路徑才接得到的入口不會被算進來。勾選或取消某條路徑後，卡片的深度可能變深，原本攤開的卡片會跟著收起。外殼自動展開（沒改動、只有一個子卡片）時，一頁直接用到的模組很多的話，第 1 層就有十幾張卡。

**落點**　`crates/core/src/view/review/path_cards.rs` 的 `PathCards::measure`、`measure_depths`、`list_anchors`，`viewer/src/filter/review-depth.ts` 的 `collectVisible`

### 11.42 `digua serve` 的一般請求單執行緒、只聽本機、用輪詢

一般請求一次只處理一個（終端機的 WebSocket 各自一條執行緒，不算在內，見 9.55），一個慢的請求（例如很大的 `view-data.json`）會讓其他請求排隊。只聽 `127.0.0.1`，不能從別台機器看。筆記和 agent 的焦點都靠畫面每 2 秒輪詢，最慢 2 秒才出現；伺服器停掉時畫面只顯示「連不上」，不會自己重連到新的 port。`digua serve` 改完 viewer 要重新編譯才會帶到新的畫面，因為範本是編進執行檔的。

**落點**　`crates/cli/src/serve_command.rs`、`viewer/src/composables/useServeBridge.ts`、`viewer/src/composables/useAgentFocus.ts`；`crates/cli/src/http_exchange.rs` 的 `route_request`

### 11.43 MR 畫布往上靠之後，線不再避開卡片

卡片移動後 ELK 的線路線對不上，改畫直線，線可能穿過中間的卡片。往上靠只收掉垂直的空白，左右的寬度不變，寬的 MR 還是很寬。

**落點**　`viewer/src/layout/column-compaction.ts`、`viewer/src/layout/row-routes.ts` 的 `buildDirectRoute`

### 11.45 有些筆記在畫面上點不過去

筆記掛的卡片如果因為深度收合沒畫在目前的畫布上，筆記分頁會標「不在目前的畫布上」，不會自動展開或換頁面。掛在 API route 上的筆記，只有那支 API 出現在左邊的 API 清單時才點得過去；頁面底下的 API 路徑不算。

**落點**　`viewer/src/components/NotesPanel.vue` 的 `isReachable`、`openNote`

### 11.39 「改動碰到的下游」只看行，變數只追一層

`touch_lines` 靠行號判斷：同一行寫了兩個呼叫，改其中一個也會算碰到另一個；呼叫的參數裡有很長的 callback，改 callback 裡任何一行都算碰到那個呼叫。呼叫結果存成變數後只多追一層：`const shown = { retry: summary.retry }` 讓 `shown` 被用到的行也算碰到 `summary` 的來源，再往下傳就不追。值經由物件屬性、函式參數、state 傳出去的不追。C# extractor 還沒記 `touch_lines`，後端的改動照舊把所有下游都當成碰到；新增的 symbol 整個都是改動，也照舊全部算。

**落點**　`extractors/typescript/src/collectors/touch-lines.ts` 的 `listResultUseLines`、`crates/core/src/compare/change_reach.rs` 的 `find_reached_targets`

### 11.40 換語言重新分析同一個改動，`summary.md` 不會換語言

起始頁分析時，同一個 MR 或 branch 的 base、head 都沒變，而且是同一版 digua 做的，就直接打開快取的報告，不重跑分析，`summary.md` 留在第一次分析時的語言（9.78）。畫面不讀 `summary.md`，只有直接打開它的人或 agent 才會發現。要換語言，把畫面切到想要的語言再按「重新分析」（9.93），或在終端機用想要的 `LANG` 跑一次 `digua analyze`。

**落點**　`crates/cli/src/analysis_job.rs` 的 `AnalysisJob::run`（`ReportSource::is_reusable`）

### 11.46 瀏覽器測試的 CI 固定跑在 Ubuntu 24.04

GitHub 的 `ubuntu-latest` 換成 Ubuntu 26.04 之後，viewer 用的 Playwright 1.58.2 不支援它，`npx playwright install --with-deps chromium` 直接失敗。browser 這個 job 先固定在 `ubuntu-24.04`，其他 job 照舊用 `ubuntu-latest`。GitHub 收掉 24.04 的 runner 時這個 job 會跑不起來，到時候要先把 Playwright 升到支援新版 Ubuntu 的版本，再拿掉這個固定。

**落點**　`.github/workflows/ci.yml` 的 `browser` job（`runs-on`），`viewer/package.json` 的 `@playwright/test`

### 11.47 檢核的位置沒有寫進網址

檢核分頁開著、選了哪個檢查項目、展開了哪幾組，都只放在畫面的 state 裡（9.124），沒有進 `Place` 和網址。切到別的分頁再回來還在，但重新整理、上一頁、或把網址貼給別人，都會回到相依地圖和預設的「循環相依」。要做的話，`Place` 多一段檢核，`place-route.ts` 讀寫它，瀏覽器歷史的 e2e 要一起補。

**落點**　`viewer/src/composables/useReviewState.ts` 的 `useGuardsState`；`viewer/src/place/place.ts`、`place-route.ts`

### 11.48 檢核頁「支援哪些語言和工具」是手寫的清單

檢核說明底下可折疊的支援清單（9.132）寫死在 viewer 的 `ChecksSupport.vue` 和 i18n 裡，不是從 Rust 端讀規則的程式產生的。Rust 端多認一種工具或規則（`lint_complexity.rs` 的 `LINT_RULES`、`lint_unused_imports.rs` 的 `UNUSED_IMPORT_RULES`、`PLUGIN_PRESETS`、`FLAT_PRESETS`、`dotnet_complexity.rs` 的 `DOTNET_RULES`、`guard_rules.rs` 的 `FRAMEWORK_ESLINT_RULES`、`ROSLYN_ANALYZERS`），畫面上的清單不會跟著變，要手動一起改。要根治的話，core 把認得的工具清單寫進 ViewData，畫面照它列。

**落點**　`viewer/src/components/ChecksSupport.vue` 的 `SUPPORT`；`viewer/src/i18n/*/guards.ts` 的 `support`

### 11.49 模組最上層碰到的通道沒有記

`channel_touches`（9.135）只走 symbol 的本體。模組載入時就執行的 `window.addEventListener('online', …)`、最上層的 `localStorage.getItem(…)` 沒有 symbol 可以掛，目前不記，機制會少一段起點。要補的話，給模組一個代表載入的 symbol，或把這類讀寫點掛在檔案上。key 的判斷也是經驗法則：變數只追 3 層；追到呼叫就當 `key-function`，不管那個函式是不是真的在組 key；認不出的運算式（條件運算、屬性存取這些）只要算得出樣式就記成 `constant`，算不出才是 `dynamic`。

**落點**　`extractors/typescript/src/collectors/channel-touches.ts` 的 `collectChannelTouches`；`channel-keys.ts` 的 `classifyKeySource`

### 11.50 經過 React hook 拿到的值沒有型別，觸發後呼叫誰追不到

TypeScript extractor 不讀 `node_modules`（9.22），`useState(() => new ForemanFigureQueue(…))`、`useCallback(…)` 這類 hook 的回傳值都是 `any`。監聽事件後呼叫這種值的方法（`session.sendAfterReconnect()`、`figureQueue.flush()`），`handlers` 認不出來，呼叫圖也沒有這條邊，`query mechanism` 的樹停在監聽的 symbol 自己。在 inspection-management-system 上，`useOpenedInstance` 和 `useForemanFigureSave` 監聽 `online` 之後做什麼都因此看不到。要補的話，在內嵌宣告裡給 `react` 一份最小的 hook 型別（`useState`、`useCallback`、`useMemo`、`useRef`），但要先確認不會改到現有的呼叫圖和外部呼叫判斷。

**落點**　`extractors/typescript/src/reader/platform-types.ts`、`utility-types.ts`；`collectors/event-handlers.ts` 的 `listHandlerTargets`

### 11.53 勾選的機制沒有寫進網址，起點用空白分開

左邊勾的機制只放在畫面的 state（`useMechanismView` 的 `mechanismSeeds`），沒有進 `Place` 和網址；勾的路線有。重新整理、上一頁、把網址貼給別人，都會回到沒勾機制的樣子。要做的話跟 11.47 一樣，`Place` 多一段機制起點，`place-route.ts` 讀寫它，瀏覽器歷史的 e2e 一起補。

`POST /api/mechanism` 收的是一整串用空白分開的起點（跟 `digua query mechanism` 一樣），通道名稱裡有空白時會被切成兩個起點，多半變成「沒有前綴」的 400。勾一個通道送的是 `channel:<整個通道字串>`，core 用「包含這段字」比對，所以 `localStorage:app.draft` 也會帶進 `localStorage:app.draft.v2`。

示範資料（`fixtures/demo`、`viewer/demo/report.json`）沒有通道讀寫點。重產示範資料會一起丟掉 `TestRoutes.tsx` 的測試路由（現在的分析會先拆掉測試，9.141），`review-units.test.ts`、`file-tree.test.ts` 靠它，所以這次沒重產；機制的 e2e 改在測試裡把兩筆通道讀寫點加到示範資料的副本上。

**落點**　`viewer/src/composables/useMechanismView.ts` 的 `toggleMechanismSeed`；`viewer/src/place/place.ts`、`place-route.ts`；`crates/core/src/query/mechanism_seed.rs` 的 `parse_list`；`viewer/e2e/mechanism.e2e.ts` 的 `DEMO_CHANNEL_TOUCHES`

### 11.54 物件字面值的實作只在系統地圖分得出來

9.145 只在系統地圖的 `SystemUse` 帶 `structural`。MR 頁的線（`ViewEdge`）沒有 resolution，上下游清單還是寫「實作」「介面」；相依地圖照 9.109 把它算成 `implements` 或「填的檔案引用它」，明細的「實作 N」也算它。測試覆蓋的「沒人用到」（`is_lineage_referenced`）讀 `lineage`，物件字面值的實作不再因為介面被用到就算有人用。物件往外找不到有 symbol 的宣告時（最上層 const 的值是巢狀物件這種），不拉 `implements` 邊，從介面方法往下追不到那段程式。

**落點**　`crates/core/src/view/view_edge.rs` 的 `ViewEdge`；`crates/core/src/view/architecture/class_reference.rs` 的 `ClassReference::locate`；`test_coverage_builder.rs` 的 `is_lineage_referenced`，`viewer/src/view-data/class-uses.ts` 的 `isLineageReferenced`；`extractors/typescript/src/collectors/interface-members.ts` 的 `findInlineOwnerId`

### 11.52 只改前端的 commit，C# 照樣重新 build

存過的快照是一個 commit 一份，兩支 extractor 的輸出併在一起（9.141）。MR 推了一個只改前端的 commit，head 是新的 commit，C# extractor 照樣在空的資料夾裡從頭 `dotnet build` 一次。要省掉，得照 extractor 分開存快照，key 用那支 extractor 會讀的檔案的 hash（C# 是 `*.cs`、`*.csproj`、`*.props`、`*.targets`、`*.sln`、`global.json`、`NuGet.config` 這類），而且要算得保守：漏算 extractor 其實會讀的檔案，就會拿到舊的結果，而且沒人會發現。

**落點**　`crates/cli/src/saved_snapshots.rs`、`analyze_arguments.rs` 的 `extract_revision`

### 11.55 取消分析之後，C# extractor 的暫存資料夾會留在系統暫存區

取消時 extractor 收到 SIGTERM 就結束，來不及刪自己的 `digua-artifacts-*` 和 .NET 留下的小檔案。用 `fixtures/csharp/call-graph` 實測，剩下 16 KB；大的 repo build 到一半取消會更多，要靠系統清暫存區。digua 自己匯出的程式碼會照常刪掉。

**落點**　`crates/cli/src/process_tree.rs` 的 `stop_process_tree`；`extractors/csharp/src/Digua.Extractor.CSharp/Reader/BuildReplay.cs`

### 11.56 關掉 `digua serve` 時，正在跑的分析不會跟著停

serve 收到 SIGTERM 就直接結束，沒有先取消分析。實際遇過一次：分析 IMS 時用 SIGTERM 關掉 serve，C# extractor 繼續佔滿一顆 CPU 超過 8 分鐘，匯出的暫存資料夾也留在 `/tmp`。要修的話，serve 收到結束訊號時先呼叫 `AnalysisStatus::cancel`（9.147），等分析停下來再結束。

**落點**　`crates/cli/src/serve_command.rs`、`analysis_status.rs` 的 `AnalysisStatus::cancel`
