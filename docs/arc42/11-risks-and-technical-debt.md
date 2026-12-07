# 11. 風險與技術債

依「撞上時會不會有人發現」排序，沒人會發現的排前面。

## 沒人會發現的

### 11.1 靜態分析追不到的呼叫，看起來像沒有影響

reflection、event、存在變數裡之後才呼叫的 delegate、跨服務的 HTTP 和 Kafka 呼叫，靜態分析都追不到。認得出來的會記成斷點；認不出來的，就是圖上少畫了一條邊，報告裡完全看不出來。

**落點**　`schemas/snapshot.schema.json` 的 `unresolved`

### 11.2 介面有多個實作時會多報

PoC 還沒有掃 DI 註冊（9.4）。往上追時，實作會經過介面方法，接到所有呼叫這個介面的地方；介面有多個實作時，實際執行的可能是另一個實作。結果是多報，不會漏報。要等掃了 DI 註冊，才分得出實際用的是哪一個。

**落點**　`crates/core/src/impact/caller_index.rs` 的 `CallerIndex`

### 11.3 沒參考 Test SDK 的測試程式會被當成正式程式

判斷測試專案只看 `.csproj` 有沒有 `Microsoft.NET.Test.Sdk` 或 `IsTestProject`。分析器的測試案例這種自己不跑測試的專案（例如放在 `*.UnitTest/TestCases/` 底下），會被當成一般專案分析，裡面的 symbol 混進圖裡。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Build/ProjectDiscovery.cs` 的 `IsTestProject`

### 11.4 用 `switch` 分派的排程只有一個入口

排程程式用 `Main` 加 `switch (jobName)` 分派工作時，整支程式只有 `Main` 一個入口，報告看不出是哪個工作受影響。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Graph/EntrypointDetector.cs`

### 11.5 API、排程、Main 入口只列一條最短路徑

頁面已經改成經過幾個後端入口就列幾條（9.35），最多 5 條。剩下的是頁面以外的入口：同一個 API、排程或 `Main` 有好幾條路徑走到改動時，還是只列最短的那條，例如 Controller 經過兩個不同的 service 走到同一個 repository，報告只看得到其中一個 service。頁面超過 5 條時，多的直接不列，也沒有給數量。同一個後端入口底下如果有好幾條後端路徑，頁面那條也只接最短的一段。

**落點**　`crates/core/src/impact.rs` 的 `walk_callers`、`collect_entrypoint_paths`、`MAX_PATHS_PER_PAGE`

### 11.6 由框架建立的物件，建構子改了會追不到入口

GraphQL 型別和用 DI 註冊的 repository，都是框架在建立物件，程式碼裡沒有人直接呼叫它們的建構子。建構子改了（加欄位、加參數），報告會列成「追不到入口」，其實整個型別的入口都受影響。驗證時一個加新查詢的 MR 就出現 4 個。

**落點**　`crates/core/src/impact.rs` 的 `trace_change`

### 11.7 往下找表會把讀取用的查詢都算進來

往下走的時候，一路上所有送 SQL 的 method 都會被算進來，包括只是為了檢查權限、讀設定的查詢。表的數量因此很多；總覽表只列會寫入的表（9.18），但「讀了哪些表」這份清單大多是雜訊。

**落點**　`crates/core/src/impact.rs` 的 `collect_change_tables`

### 11.8 用 `StringBuilder` 或多次賦值組出的 SQL 找不到表

SQL 由 `StringBuilder`、`sql +=`、或在 if 裡分支賦值組出來時，還原不出字串，只記成 `dynamic-sql` 斷點，那段 SQL 碰到的表不會出現在報告裡。PoC 驗證的 repo 有 1 個檔用 `StringBuilder`、3 處 `sql +=`。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Graph/SqlTextResolver.cs`

### 11.15 巢狀的 GraphQL 欄位只用欄位名對

巢狀欄位用最後一段的名字，接到所有非根型別上同名的 resolver（9.28）。`Order.status` 和 `Invoice.status` 都有 resolver 時，前端查 `order { status }` 也會接到 `Invoice.status`，報告會多列頁面，看起來像有影響，其實沒有。

**落點**　`crates/core/src/link.rs` 的 `match_nested_fields`

### 11.16 執行時才算得出的網址和 GraphQL 欄位追不到

推算不執行程式（9.25）：`reduce`、迴圈、陣列的 `join` 組出來的網址或查詢，以及從 API 回來的資料（例如下載使用者上傳的圖片），都記成 `dynamic` 斷點，那個請求接不上後端。驗證時一個前端剩 3 處，都屬於這一類。

**落點**　`extractors/typescript/src/static-values.ts` 的 `renderValueTexts`

### 11.17 靠名字認的第三方呼叫，換個名字就認不到

`import http from 'axios'`、自訂名字的 gql tag、自己包的 route 元件（例如 `<PrivateRoute path>`）都不會被當成請求或頁面，圖上少一段，報告看不出來（9.22）。沒有 tag 的 GraphQL 字串要整份解析得過才認得，查詢內容用 `${...}` 動態組出來的就會漏掉。

**落點**　`extractors/typescript/src/http-requests.ts`、`graphql-tags.ts`、`route-collector.ts` 的 `ROUTE_TAG_NAME`

### 11.18 掛載點只看圖上的邊

頁面元件裡的 `<Routes>` 要接上哪個父 route，看的是 route 往下走得到哪些元件（9.25）。元件要是執行時才決定（例如依 API 回來的設定挑要畫的頁面），走不到它，它的 route 就少了父 route 的前綴。

**落點**　`extractors/typescript/src/route-mounts.ts` 的 `listNearestParents`

### 11.19 只寫在打包工具設定裡的 import alias 解析不到

Vite、webpack 的 `resolve.alias` 沒有同步寫進 tsconfig／jsconfig 的 `paths` 時，`@/components/X` 這種 import 解析不到，那條邊就不見；因為不是相對路徑，也不會記成斷點。

**落點**　`extractors/typescript/src/program-factory.ts`、`symbol-resolver.ts` 的 `resolveAlias`

### 11.20 HotChocolate 有兩種 code-first 寫法認不到

`descriptor.Field("x").Resolve(SomeMethod)` 直接傳方法（不是 lambda），以及 `AddQueryType(d => d.Field("x").Resolve(...))` 在註冊時直接寫欄位，這兩種不會變成入口（9.24）。改了這種 resolver 呼叫的程式，往上追不到那個欄位，前端也接不上。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Graph/HotChocolateResolvers.cs`

### 11.21 EF Core 追蹤到的修改看不出是寫入

先用 `DbSet` 查出實體、改了屬性、最後 `SaveChanges`，這種寫入只會被當成讀取那張表（9.30）。報告的「會寫入的表」會漏掉它。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Graph/EfCoreAccessCollector.cs`

### 11.22 前端的外部呼叫只認得寫死主機的網址和表上的 SDK

主機寫在環境變數（`import.meta.env.VITE_API`）或設定檔裡的網址，推算不出主機，還是當成一般請求或 `dynamic` 斷點，不會出現在外部服務。SDK 只認 Sentry、Stripe.js、Firebase Storage、GCS 這四個；Google Analytics、地圖、其他雲端儲存這類 SDK，或用 `<script>` 標籤載入、掛在 `window` 上的 SDK，都不會出現（9.36）。

**落點**　`extractors/typescript/src/url-text.ts` 的 `findExternalUrl`、`sdk-calls.ts` 的 `KNOWN_SDKS`

### 11.23 沒有 `node_modules` 時，前端函式的型別說明不完整

`doc` 的型別取自 checker，但 Program 不讀第三方型別（9.22）：回傳 Apollo、axios 結果的 hook 和函式，回傳型別是 `any` 或乾脆不寫；參數型別如果引用第三方型別，會退回原始碼的寫法。

**落點**　`extractors/typescript/src/symbol-docs.ts` 的 `readReturnType`、`describeParameter`

### 11.24 後端的外部服務名稱從設定檔讀時只能用猜的

`HttpClient` 的網址或 `BaseAddress` 從 `IConfiguration`、options、環境變數讀時，拿不到主機：`service` 退回具名 client 的名字或呼叫端的型別名，`target` 只剩 HTTP method。`BaseAddress` 只認 `AddHttpClient` 的 lambda 和型別自己的賦值，`ConfigureHttpClient` 這類另外設定的認不到。SDK 只認表上的型別（9.37），AWS S3、SQS、RabbitMQ、Azure Service Bus 這類 client 的呼叫不會出現在外部服務。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Graph/HttpClientCalls.cs` 的 `FindTarget`、`HttpBaseAddresses.cs`、`ExternalSdkCalls.cs` 的 `KnownSdks`

### 11.25 EF Core 的資料表結構只認得常見寫法

`[Index]` attribute、`HasMaxLength`、`HasAlternateKey`、一對一的 `HasForeignKey<T>()`、owned type、繼承對應（TPH、TPT）、shadow property、全域命名慣例（snake_case）、`HasDefaultSchema` 都不會套用（9.39）。結構會少欄位、索引或外鍵，畫面上看起來就像沒有。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Graph/EfCoreFluentCalls.cs` 的 `ReadCall`、`EfCoreConventions.cs`、`EfCoreSchemaTables.cs`、`EfCoreColumnTypes.cs`

## 會被發現的

### 11.9 共用工具改了，報告還是很長

被很多地方呼叫的工具 method 一改，入口可能有幾十個。總覽表、依種類分組、把路徑收進 `<details>` 之後已經好讀很多，但入口清單本身還是全部列出；GitHub 的 comment 超過 65,536 字會被截斷，只剩 artifact 連結看得到全文。

**落點**　`crates/core/src/summary.rs` 的 `render_entrypoint_groups`、`crates/core/src/comment.rs` 的 `compose_comment`

### 11.10 舊版 .NET 專案分析不到

`net462` 這類只能在 Windows build 的專案，報告會標成略過，附上 build 的錯誤（9.7）。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Build/BuildReplay.cs`

### 11.11 `ra_ap_syntax` 不保證相容

`xtask` 用的是 rust-analyzer 內部 API 的發布版，鎖在 `=0.0.369`。升版時，規則的實作可能要跟著改。

**落點**　`xtask/Cargo.toml`

### 11.12 每個專案還是各跑一次 MSBuild

已經不編譯了（9.14），但每個專案仍然各起一個 `dotnet build`，還原套件、評估專案的時間省不掉。專案多的 repo，主要時間會花在這裡。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Build/BuildReplay.cs` 的 `RunBuild`

### 11.13 `digua` 等 extractor 沒有時間上限

`digua` 等 extractor 結束沒有上限；extractor 自己對單一專案的 build 有 15 分鐘上限。

**落點**　`crates/cli/src/runner.rs` 的 `run_extractor`

### 11.14 CTE 的名字會被當成表

`WITH recent AS (...) SELECT * FROM recent` 裡的 `recent` 會出現在表清單（9.15）。

**落點**　`crates/core/src/sql.rs` 的 `collect_statement_accesses`

### 11.15 影響圖少了介面方法的節點

改動的入口路徑會經過介面方法，但 `impact.json` 的 `graph.nodes` 只放快照裡有 symbol 的節點，介面方法沒有，路徑在那一步就斷掉。HTML 報告畫路徑時，從 symbol id 推出名字，補畫一個「介面」節點；這個節點沒有位置資訊。

**落點**　`crates/core/src/impact/impact_graph.rs` 的 `build_node`、`viewer/src/lib/symbol-names.ts` 的 `formatSymbolName`、`viewer/src/lib/node-labels.ts` 的 `describeNode`

### 11.16 新畫面的資料只剩 class 說明是假的

`ReportExtensions` 的欄位都已經由 Rust 產生（9.40 到 9.45）：資料表結構、碰到的欄位、外部服務、diff、原始碼連結、symbol 說明、系統地圖和 `system_map.entrypoints`。還是假的只有 class 卡片的說明：class 不是 symbol，沒有來源（11.26）。dev 模式仍會疊 `mock-extensions.json`，但只補真資料沒有的欄位；真的報告不會有假資料。

**落點**　`crates/core/src/extension.rs` 的 `compose_report_extensions`、`viewer/src/main.ts` 的 `readReportText`、`viewer/demo/mock-extensions.json`

### 11.26 C# 的 class 沒有說明

viewer 的架構模式用 `cs:<Namespace>.<Type>` 拿 class 的摘要和宣告，但 class 不是 symbol，C# extractor 只輸出 method、建構子、resolver 的 `doc`（9.38），class 卡片上沒有說明。`<inheritdoc/>` 也不展開。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Graph/SymbolDocs.cs`

### 11.27 碰到的欄位有幾種情況算不出來

語句裡有兩張以上的表、欄位又沒寫前綴時，那個欄位不算（9.41）。子查詢的別名跟外層混在一起找，同一個別名在內外層指不同表時會對錯。解析不了的 SQL、用 `StringBuilder` 組的 SQL（11.8）沒有欄位資料。`UPDATE` 只列 `SET` 的欄位，`WHERE` 用到哪些欄位看不到。

**落點**　`crates/core/src/sql/column_reader.rs` 的 `ColumnReader::find_table_index`、`parse_column_usages`

### 11.28 SQL 結構檔只認得常見的 DDL

`ALTER TABLE ... MODIFY`／`CHANGE COLUMN`／`RENAME`、`CREATE TABLE ... LIKE`、view、預存程序裡的 DDL 都不會套用；sqlparser 兩種方言都解析不了的陳述式整句略過，只在 stderr 印一行。migration 只找 `migrations` 資料夾底下的 `.sql`，EF Core 的 C# migration、Flyway 的 `R__` 可重複 migration 不分版本、照檔名排。

**落點**　`crates/core/src/sql/schema_catalog.rs` 的 `SchemaCatalog::apply_statement`、`apply_alter_operation`，`crates/cli/src/schema_files.rs` 的 `is_migration_file`

### 11.29 外部呼叫只要路徑接得上後端就會被拿掉

判斷「打的是自己的後端」只看 method 和路徑接不接得上入口，不看主機。第三方 API 的路徑剛好跟後端的路由一樣（例如後端有 `GET /api/{**path}`），那筆外部呼叫會被拿掉，請求還會接到後端入口，報告多一條不存在的路徑。

**落點**　`crates/core/src/link.rs` 的 `is_same_http_call`、`crates/core/src/extension.rs` 的 `collect_external_calls`

