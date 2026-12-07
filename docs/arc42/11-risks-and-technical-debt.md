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

### 11.5 每個入口只列一條最短路徑

同一個入口有好幾條路徑走到改動時，只列最短的那條。設計上要列最多 5 條，其餘的只給數量。

**落點**　`crates/core/src/impact.rs` 的 `walk_callers`

### 11.6 由框架建立的物件，建構子改了會追不到入口

GraphQL 型別和用 DI 註冊的 repository，都是框架在建立物件，程式碼裡沒有人直接呼叫它們的建構子。建構子改了（加欄位、加參數），報告會列成「追不到入口」，其實整個型別的入口都受影響。驗證時一個加新查詢的 MR 就出現 4 個。

**落點**　`crates/core/src/impact.rs` 的 `trace_change`

### 11.7 往下找表會把讀取用的查詢都算進來

往下走的時候，一路上所有送 SQL 的 method 都會被算進來，包括只是為了檢查權限、讀設定的查詢。表的數量因此很多；總覽表只列會寫入的表（9.18），但「讀了哪些表」這份清單大多是雜訊。

**落點**　`crates/core/src/impact.rs` 的 `collect_change_tables`

### 11.8 用 `StringBuilder` 或多次賦值組出的 SQL 找不到表

SQL 由 `StringBuilder`、`sql +=`、或在 if 裡分支賦值組出來時，還原不出字串，只記成 `dynamic-sql` 斷點，那段 SQL 碰到的表不會出現在報告裡。PoC 驗證的 repo 有 1 個檔用 `StringBuilder`、3 處 `sql +=`。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Graph/SqlTextResolver.cs`

### 11.15 巢狀的 GraphQL 欄位接不到 resolver

前端送出 `query { order { adGroups { id } } }` 時，只會接到 `Query.order`。`adGroups` 由 `Order` 型別上的 resolver 處理，要知道 `order` 回傳什麼型別才對得上，第一版沒做（9.19）。改了 `Order.adGroups` 的 resolver，報告不會列出用到它的前端頁面。

**落點**　`crates/core/src/link.rs` 的 `match_request`

### 11.16 包裝函式裡用解構或 class 傳下去的網址和 method 追不到

包裝函式已經會跟著追（9.25），但值要是經過 `const { method, ...rest } = init` 這種解構、`let` 重新賦值，或包在 class 裡（`this.http.get(url)`），就推算不出來：網址變成動態網址的斷點，method 退回 `GET`。驗證時一個前端的 GraphQL 端點因此被記成 `GET /api/graphql`，實際上是 `POST`。

**落點**　`extractors/typescript/src/static-values.ts` 的 `renderValueText`、`http-forwarders.ts`

### 11.17 靠名字認的第三方呼叫，換個名字就認不到

`import http from 'axios'`、自訂名字的 gql tag、自己包的 route 元件（例如 `<PrivateRoute path>`）都不會被當成請求或頁面，圖上少一段，報告看不出來（9.22）。沒有 tag 的 GraphQL 字串要整份解析得過才認得，查詢內容用 `${...}` 動態組出來的就會漏掉。

**落點**　`extractors/typescript/src/http-requests.ts`、`graphql-tags.ts`、`route-collector.ts` 的 `ROUTE_TAG_NAME`

### 11.18 同一個元件掛在好幾個 route 底下時，只算一個

頁面元件裡的 `<Routes>` 會接上畫到它的父 route 的路徑（9.25），但同一個元件被好幾個 route 畫到時，只接路徑最長的那個，其他網址底下的頁面不會出現在報告裡。

**落點**　`extractors/typescript/src/route-mounts.ts` 的 `computeFullPath`

### 11.19 只寫在打包工具設定裡的 import alias 解析不到

Vite、webpack 的 `resolve.alias` 沒有同步寫進 tsconfig／jsconfig 的 `paths` 時，`@/components/X` 這種 import 解析不到，那條邊就不見；因為不是相對路徑，也不會記成斷點。

**落點**　`extractors/typescript/src/program-factory.ts`、`symbol-resolver.ts` 的 `resolveAlias`

### 11.20 HotChocolate 有兩種 code-first 寫法認不到

`descriptor.Field("x").Resolve(SomeMethod)` 直接傳方法（不是 lambda），以及 `AddQueryType(d => d.Field("x").Resolve(...))` 在註冊時直接寫欄位，這兩種不會變成入口（9.24）。改了這種 resolver 呼叫的程式，往上追不到那個欄位，前端也接不上。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Graph/HotChocolateResolvers.cs`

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

### 11.12 每個專案都 Rebuild，很慢

見 9.14。一個專案被別的專案引用時，會跟著被重新編譯好幾次。可以改成整個 solution 先 build 一次，再對每個專案只跑 `CoreCompile`、關掉實際編譯（`SkipCompilerExecution`）。

**落點**　`extractors/csharp/src/Digua.Extractor.CSharp/Build/BuildReplay.cs` 的 `CreateBuildArguments`

### 11.13 `digua` 等 extractor 沒有時間上限

`digua` 等 extractor 結束沒有上限；extractor 自己對單一專案的 build 有 15 分鐘上限。

**落點**　`crates/cli/src/runner.rs` 的 `run_extractor`

### 11.14 CTE 的名字會被當成表

`WITH recent AS (...) SELECT * FROM recent` 裡的 `recent` 會出現在表清單（9.15）。

**落點**　`crates/core/src/sql.rs` 的 `collect_statement_accesses`
