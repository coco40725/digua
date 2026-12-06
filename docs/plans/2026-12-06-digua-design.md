# digua 設計文件

日期：2026-12-06
狀態：設計已確認，待寫實作計畫

## 目標

給人類 reviewer 用的 MR 影響分析工具。每個 MR 自動產出一份報告，回答四個問題：

1. 這次改了哪些檔案（新增、修改、刪除、改名）
2. 改了某個 method，會影響哪些 class 和 method
3. 會影響 DB 的哪些表
4. 受影響的 API 或 job，從入口往下的完整呼叫樹

工具只列事實，不下「安全」「低風險」這類結論，判斷交給 reviewer。

## 名字由來

digua 是「地瓜」的拼音，有兩層意思：

- **地瓜**：地瓜的藤長在地面上，地瓜埋在土裡。抓住藤一拉，土裡的地瓜一顆接一顆被帶出來，也就是「順藤摸瓜」。MR 的 diff 是看得到的藤；呼叫鏈、API 入口、DB 表是埋在下面的地瓜
- **黑冠麻鷺**：在台灣，黑冠麻鷺常一動也不動地站在草地上，被暱稱為「地瓜」。牠最有名的畫面是把蚯蚓從土裡整條拉出來

名字開頭剛好是英文的 dig（挖）。吉祥物和 logo 用黑冠麻鷺，嘴裡叼著一條從土裡拉出來、連著一串地瓜的藤。

開源前還要確認：GitHub 上沒有同名的熱門專案、沒有商標問題。2026-12-06 查詢時，crates.io 上 `digua` 尚未被註冊，GitHub 上同名 repo 最多 21 顆星。

## 範圍

### 第一版要做

- 語言：只支援 C#
- 平台：GitLab CI 和 GitHub Actions 都要能跑
- 呈現：MR comment 放摘要，完整呼叫樹做成單一 HTML 檔放在 CI artifact，comment 附連結
- 影響追蹤：往上一路追到入口並列出完整路徑；往下展開受影響入口的完整呼叫樹，直到 DB

### 第一版不做

- 其他語言（Python、Go、TS、Kotlin），以及 SCIP 通用層
- 執行期擷取 DI 註冊（Projections 的做法），第一版只做靜態掃描
- 非程式碼檔案的影響分析，例如 `appsettings.json`、`.sql` migration，這些只列在檔案狀態裡
- method 搬家或改名的偵測，第一版會顯示成一刪一增
- 無法在 Linux build 的專案，例如 `net462`，第一版標成略過

## 技術選擇

| 項目 | 選擇 | 理由 |
|---|---|---|
| 調度程式、比對、影響追蹤、報告 | Rust | 編出來的執行檔不需要額外安裝 runtime，各語言 repo 的 CI image 都能直接跑；主要由 AI 撰寫，Rust 編譯器嚴格，能在編譯期擋掉很多錯誤 |
| C# extractor | C#（Roslyn） | 只有 Roslyn 能精確解析呼叫對象、介面實作和 DI |
| SQL 解析 | Rust `sqlparser` crate（MySQL dialect） | 放在 Rust 那邊，之後其他語言的 SQL 字串可以共用 |
| 圖結構 | `petgraph` | 用 index 連結節點，避開 Rust borrow checker 最難處理的情況 |

### 為什麼第一版不用 SCIP

原本規劃兩層 extractor：SCIP 當各語言共用的呼叫圖基礎，再由各語言的補充 extractor 處理 DI、入口點和 DB。第一版只支援 C#，改成由 Roslyn extractor 一次產出全部資料，原因如下：

- C# 的 DI、入口點、DB 本來就得靠 Roslyn 分析，Roslyn 已經拿到完整的 Compilation，順便抽出呼叫圖成本很低；再跑一次 scip-dotnet 等於把專案編譯兩次，兩邊的 symbol 還要另外對齊
- SCIP 只記錄「引用」，分不出是不是「呼叫」（`nameof`、把 method 當參數傳都算引用）。完整呼叫樹需要精確的呼叫邊
- 快照 schema 設計成跟語言無關，並且把 SCIP 的資料模型（symbol、定義位置、引用位置、實作關係）納入考量。之後接 Python 等語言時，SCIP adapter 只要把 index 轉成同一份 schema

之後的分工：C# 用 Roslyn extractor 一手包辦；Python、TS、Go、Kotlin 用 SCIP 產生呼叫圖，再加一個小的補充 extractor 處理入口點和 DB。

## 參考來源

- [githubnext/projections](https://github.com/githubnext/projections)（MIT）：extractor／comparator／renderer 三段式架構；.NET helper 的 build 重播做法（`packages/extractors/dotnet-support/`）；用 Roslyn `GetDocumentationCommentId()` 當穩定 ID；DI 的資料模型和 constructor 選擇規則
- [tt-a1i/archify](https://github.com/tt-a1i/archify)（Apache-2.0／MIT）：每一段都用 JSON schema 驗證；結論附上釘在 commit 上的證據；`coverage` 和 `skipped` 寫進輸出；不下結論；用 bare repo 抽出 base／head 檔案；固定的處理上限；GitLab comment 的 marker 區塊和附件沿用
- archify 刻意不做多層影響追蹤（`transitiveImpact: 'not-computed'`），理由是介面呼叫的實際實作無法靠靜態分析確定。本工具用 DI 掃描把介面接到實作，接不上的地方標成斷點，並在每條邊上記錄可信度

## 1. 整體架構

```
┌──────────────────── digua（Rust CLI）────────────────────┐
│                                                              │
│  analyze 子命令                                               │
│   1. Git 層：從 bare repo 抽出 merge-base 和 head 兩份檔案樹     │
│   2. Extractor 執行器：依語言啟動 extractor process            │──┐
│   3. Comparator：配對兩份快照，找出改動的 method               │  │ stdin: request JSON
│   4. 影響引擎：往上追到入口、往下展開呼叫樹到 DB                │  │ stdout: 快照 JSON
│   5. 報告產生器：summary.md、report.html、impact.json          │  │
│                                                              │  ▼
│  publish 子命令                                               │ ┌────────────────────────┐
│   6. Forge adapter：GitLab／GitHub，貼或更新同一則 comment      │ │ C# extractor（.NET）   │
│                                                              │ │ build 重播 → Roslyn    │
└──────────────────────────────────────────────────────────────┘ │ method、呼叫邊、DI、   │
                                                                 │ 入口點、SQL 字串       │
     schemas/：snapshot.schema.json、impact.schema.json          └────────────────────────┘
```

| 元件 | 負責什麼 |
|---|---|
| Git 層 | 用 bare repo 加 `ls-tree`、`cat-file --batch` 抽出兩個版本的檔案樹，不動工作目錄；檔案狀態用 `git diff --name-status -M` |
| Extractor 執行器 | 啟動子 process、設 timeout、讀 stdout、用 schema 驗證；失敗就標成「未分析」，不中斷整份報告 |
| C# extractor | build 重播、走訪 method 本體建立呼叫邊、靜態掃描 DI、找入口點、還原 SQL 字串 |
| Comparator | 用 symbol ID 配對前後的 method，比對內容 hash |
| 影響引擎 | 在 head 的圖上，從改動點往上找入口，再從入口往下展開完整呼叫樹 |
| 報告產生器 | Markdown 摘要、單一 HTML 檔、機器可讀的 JSON |
| Forge adapter | 用 marker 區塊維護同一則 comment，附上 artifact 連結 |

### 兩個關鍵的拆法

1. **`analyze` 和 `publish` 分成兩個子命令**：`analyze` 不需要任何 token，本機也能跑，產出一個報告資料夾；`publish` 才需要 GitLab 或 GitHub 的 token。本機除錯方便，CI 裡的權限也分得清楚
2. **Extractor 是獨立的 process**：靠 JSON 協定溝通（stdin 收 request，stdout 輸出快照，log 一律走 stderr，失敗時 exit code 非 0）。理由：extractor 會載入 SDK 的 Roslyn 和被分析的專案，放在獨立 process 可以避免組件衝突，卡住或 crash 時也能直接砍掉。之後的 SCIP adapter 和其他語言的補充 extractor 都用同一個協定

CI 用法：

```bash
digua analyze --base $MERGE_BASE_SHA --head $HEAD_SHA --out impact/
digua publish --forge gitlab --report impact/ --artifact-url $ARTIFACT_URL
```

## 2. 資料模型

兩份 JSON 都用 JSON Schema 定義，並帶版本號。

### 2-1. 快照（snapshot.json）

Extractor 的輸出，跟語言無關。

```jsonc
{
  "schema_version": 1,
  "revision": "<40 碼 commit sha>",
  "extractor": { "id": "csharp-roslyn", "version": "0.1.0" },
  "projects": [
    { "path": "ControlPanelApi/ControlPanelApi.csproj", "status": "analyzed" },
    { "path": "Legacy/RecCore.csproj", "status": "skipped", "reason": "net462 無法在 Linux build" }
  ],
  "symbols": [{
    "id": "cs:ControlPanelApi:M:ControlPanelApi.Services.CampaignService.Update(System.Int32)",
    "kind": "method",
    "name": "CampaignService.Update",
    "container": "cs:ControlPanelApi:T:ControlPanelApi.Services.CampaignService",
    "location": { "path": "ControlPanelApi/Services/CampaignService.cs", "start_line": 42, "end_line": 88 },
    "body_hash": "sha256:…",
    "entrypoint": null
  }],
  "edges": [{
    "from": "…CampaignController.Put(…)", "to": "…ICampaignService.Update(…)",
    "kind": "calls", "resolution": "exact",
    "evidence": { "path": "…/CampaignController.cs", "line": 31 }
  }],
  "db_access": [{
    "from": "…CampaignRepository.Save(…)",
    "sql": "UPDATE adexchange.campaign SET … WHERE id = @Id",
    "connection_hint": "adExchange",
    "op": "UPDATE", "tables": ["adexchange.campaign"],
    "evidence": { "path": "…", "line": 57 }
  }],
  "unresolved": [{
    "from": "…CrudAdapter.GetAll()", "reason": "dynamic-sql",
    "evidence": { "path": "TestUtils/CrudAdapter.cs", "line": 117 }
  }]
}
```

欄位規則：

- **`id`**：`語言前綴:assembly:DocId`，DocId 來自 Roslyn 的 `GetDocumentationCommentId()`。method 簽章沒變，ID 就不變。之後接 SCIP 時，直接用 SCIP 的 symbol 字串當 ID
- **`body_hash`**：只對 token 計算，忽略空白和註解，單純改排版不算改動
- **`edges.kind`**：
  - `calls`：呼叫
  - `implements`：介面方法 → 實作方法
  - `overrides`：父類別方法 → 子類別覆寫
  - `di-binds`：DI 註冊的介面 → 實作
- **`edges.resolution`**：
  - `exact`：Roslyn 直接解析出來的
  - `via-interface`：經過介面，接到唯一的實作
  - `via-di`：靠 DI 註冊判斷
  - `ambiguous`：有多個實作，全部連上，但標成不確定
- **`entrypoint`**：標在 symbol 上，例如 `{ "kind": "http", "verb": "PUT", "route": "/api/campaign/{id}" }`；`kind` 可以是 `http`、`grpc`、`job`、`consumer`、`main`
- **`db_access`**：`sql`（含佔位符）和 `connection_hint` 由 extractor 填；`op` 和 `tables` 由 Rust 解析後填入
- **`unresolved.reason`**：`dynamic-sql`、`reflection`、`no-implementation`、`external`、`di-unresolved`

### 2-2. 影響結果（impact.json）

比對和追蹤之後的輸出，給報告產生器使用。

```jsonc
{
  "base": "<sha>", "head": "<sha>",
  "files":   [{ "path": "…", "status": "modified" }],
  "changed": [{ "id": "…Update(…)", "change": "body" }],
  "entrypoints": [{
    "id": "…CampaignController.Put(…)",
    "paths": [["…Put", "…ICampaignService.Update", "…CampaignService.Update"]],
    "more_paths": 0
  }],
  "unreached": ["…"],
  "graph": { "nodes": ["…"], "edges": ["…"] },
  "db": [{ "table": "adexchange.campaign", "ops": ["UPDATE"], "via_changed": true }],
  "breakpoints": ["…"],
  "coverage": { "projects_analyzed": 9, "projects_skipped": 1, "truncated": false, "status": "partial" }
}
```

- **`files.status`**：`added`、`modified`、`deleted`、`renamed`
- **`changed.change`**：`added`、`removed`、`body`、`signature`、`di-binding`、`route`
- **`unreached`**：往上追不到任何入口的改動
- **`graph`**：受影響入口的完整呼叫樹，**存成子圖而不是樹**。同一個 method 只出現一次，HTML 報告點開時才即時展開成樹；遇到遞迴就標記「循環」，不再往下展開
- **`db.via_changed`**：`true` 表示從改動點往下也碰得到這張表，是這次 MR 真正可能影響的表，摘要優先列出；`false` 表示只是同一個入口呼叫樹裡其他分支碰到的表

## 3. C# extractor

### 3-1. 取得 Compilation

做法照 Projections 的 .NET helper：

1. 從 `.sln` 或 `.csproj` 找出專案，**測試專案不分析**（有參考 `Microsoft.NET.Test.Sdk` 的都算）
2. 整個 solution 先 `dotnet restore`
3. 每個專案執行：

   ```
   dotnet build <project> --artifacts-path <暫存目錄> --no-restore
     -t:Build -p:ProvideCommandLineArgs=true
     -getItem:CscCommandLineArgs
     -getProperty:RoslynTargetsPath -getProperty:MSBuildProjectDirectory
     -getResultOutputFile:<build.json>
     -p:NuGetAudit=false -p:UseSharedCompilation=false -nodeReuse:false --disable-build-servers
   ```

4. 從 `$(RoslynTargetsPath)/bincore` 載入 SDK 自帶的 Roslyn，用 `CSharpCommandLineParser` 解析 csc 參數，重建 Compilation，並且把 source generator 也跑一遍
5. 跨專案：A 引用 B 時，B 在 A 的 Compilation 裡只是一個 DLL，但 DocId 跟 B 自己的 Compilation 一樣，用 ID 把兩邊接起來

限制：需要 .NET SDK 8.0.100 以上（`-getItem` 需要 MSBuild 17.8）。某個專案 build 失敗時，就標成 `skipped` 並附上錯誤摘要，其他專案照常分析。

### 3-2. 呼叫邊

走訪每個 method、建構子、有實作內容的 property accessor。lambda 和 local function 都算在外層 method 頭上。

| 語法 | 產生的邊 |
|---|---|
| `x.Foo()` | `calls` → Foo |
| `new Foo(...)` | `calls` → Foo 的建構子 |
| 有實作內容的 property `x.Bar` | `calls` → getter／setter（auto-property 不算） |
| extension method、泛型 | 先換回原始定義再連 |
| 呼叫外部套件 | 不往下追；Dapper、EF 交給 DB 那層處理 |

介面和 virtual：呼叫對象是介面方法時，在已分析的專案裡找實作。

- 只有 1 個實作：連過去，標 `via-interface`
- 多個實作：用 DI 註冊挑出實際用的那個，標 `via-di`；挑不出來就全部連上，標 `ambiguous`
- 沒有實作：記進 `unresolved`（`no-implementation`）

### 3-3. DI（靜態掃描）

找出對 `IServiceCollection` 呼叫 `Add{Singleton,Scoped,Transient}` 或 `TryAdd*` 的地方：

- `AddScoped<IFoo, Foo>()`、`AddScoped(typeof(IFoo), typeof(Foo))`：直接記一條 `di-binds`
- `AddScoped<IFoo>(sp => new Foo(...))`：lambda 裡直接 `new` 時，取那個型別
- 比較複雜的 factory、用 Scrutor 掃描組件註冊的：記成 `unresolved`（`di-unresolved`）

### 3-4. 入口點

第一版支援下列種類，PoC 時再用實際 repo 校正：

| 種類 | 判斷方式 | route 來源 |
|---|---|---|
| Controller action | class 繼承 `ControllerBase` 或有 `[ApiController]`，裡面的 public method | class 的 `[Route]` 加上 method 的 `[HttpGet("…")]` 等 attribute，`[controller]`、`[action]` 換成實際值 |
| Minimal API | `app.MapGet("/x", handler)` 這類呼叫 | 第一個參數 |
| gRPC | 繼承產生出來的 `*Base` service class，覆寫的 method | service 名稱加 method 名稱 |
| 背景工作 | `BackgroundService.ExecuteAsync`、`IHostedService.StartAsync`、Quartz `IJob.Execute` | class 名稱 |
| Console 程式 | `Main` | 專案名稱 |

### 3-5. DB 存取

公司內 C# repo 的現況（2026-12-06 用 sourcebot 查詢）：

- Dapper：50 個 repo 有使用，`bwdsp/controlpanelapi` 一個 repo 就有 238 個檔案
- EF Core：11 個 repo
- 直接使用 `MySqlCommand`／`SqlCommand`：9 個 repo
- 沒有找到 stored procedure
- 有跨 schema 的表名（`goodsrec.goods`、`facebook.conversionstat`），也有動態表名（`$"SELECT * FROM {GetTableName(typeof(TDbModel))}"`）

所以第一版以 Dapper 為主。

**找出 DB 呼叫點：**

- Dapper：呼叫 `SqlMapper` 上的 `Query*`、`Execute*`、`QueryMultiple*`
- ADO.NET：`new MySqlCommand(sql, …)`、設定 `CommandText`
- EF：存取 `DbSet<T>` 時，依序用 `[Table]` attribute、`OnModelCreating` 裡的 `ToTable`、DbSet 名稱推出表名；`FromSqlRaw`、`ExecuteSqlRaw` 則照 SQL 字串的方式處理

**把 SQL 參數還原成字串：**

- 用 Roslyn 的 `GetConstantValue` 處理常數，包括其他 class 的 `const`
- local 變數只賦值一次的，追到它的初始值
- 常數之間的字串串接，直接合併
- 字串插值 `$"…{x}…"`：保留字面的部分，`{x}` 換成佔位符
- `StringBuilder`、多次賦值：第一版記成 `unresolved`

**在 Rust 那邊解析 SQL：**

- 用 `sqlparser`（MySQL dialect）解析出操作類型和表名
- 佔位符剛好在表名的位置：那張表記成 `dynamic-sql`，同一句 SQL 裡的其他表照常記錄
- `sqlparser` 解析失敗：改用簡單規則抓 `FROM`、`JOIN`、`INTO`、`UPDATE` 後面的名稱，標成 `heuristic`
- 表名沒寫 schema 前綴：照原樣記錄，連線變數名稱放在 `connection_hint`，報告中當作參考顯示

## 4. 影響引擎

### 4-1. Comparator

用 `id` 配對 base 和 head 兩份快照：

| 情況 | 判定 |
|---|---|
| 兩邊都有，`body_hash` 不同 | `body` |
| 只有 head 有 | `added` |
| 只有 base 有 | `removed` |
| 簽章改了（看起來像一刪一增），但同一個 class、同名，而且候選只有一組 | `signature` |
| `di-binds` 改了 | `di-binding`，標在介面方法上 |
| 入口點的 route 或 HTTP verb 改了 | `route` |

### 4-2. 往上追：找出受影響的入口

1. 在 head 的圖上把邊反過來走，從每個改動的 method 做 BFS，碰到有 `entrypoint` 的節點就記下來，遇到循環就停
2. 每一組「入口 × 改動點」，列出最多 5 條最短路徑，其餘的計入 `more_paths`；計數上限 1,000，超過就顯示「1,000+」
3. 被刪掉的 method 改用 base 的圖往上追，看「原本有誰在使用」
4. 往上追不到任何入口的改動放進 `unreached`。可能的原因：沒在用的程式、只有測試會呼叫，或中間有斷點。報告會單獨列出這一區，**不能把「沒追到入口」當成「沒有影響」**

### 4-3. 往下展開：入口的完整呼叫樹

1. 從每個受影響的入口往下，把可以到達的節點和邊收進 `impact.graph`，多個入口的子圖合併並去除重複
2. 節點標上狀態：`changed`（改動點）、`on-path`（入口到改動點的路徑上）、`normal`
3. 收集子圖裡所有節點的 `db_access`；從改動點往下也碰得到的表，標 `via_changed: true`
4. 節點上限 5,000。超過時，優先砍掉不在路徑上的分支，被砍的地方標成「已截斷」，`coverage.truncated` 設為 `true`

## 5. 錯誤處理

原則：有一份不完整的報告，比沒有報告好；但不完整的地方一定要寫清楚。

| 出錯的地方 | 處理方式 |
|---|---|
| 某個專案 build 失敗 | 標 `skipped`，附錯誤摘要，其他專案照常分析 |
| Extractor crash 或 timeout | 這個語言整個略過，報告照樣產出檔案狀態並說明原因 |
| Extractor 輸出不符合 schema | 當作 extractor 失敗處理 |
| base 編不過、head 編得過 | 無法比對快照，改用退路：把 `git diff` 改動的行號對到 head 快照裡各 method 的行號範圍，標成 `diff-hunk` 判定（較粗，排版改動也會算進去） |
| `publish` 失敗 | 報告仍保留在 CI artifact，`publish` 回傳失敗 |

- 工具只提供資訊，**不擋 merge**：CI template 預設 `allow_failure: true`
- 報告開頭一定先顯示 coverage，例如「分析了 9／10 個專案，1 個略過：`RecCore`（net462 無法在 Linux build）」
- 報告產生器會擋掉「安全」「低風險」「可以 merge」這類字眼

## 6. 專案架構

```
digua/
├── Cargo.toml                  # Rust workspace，含 [workspace.lints]
├── rust-toolchain.toml         # 鎖定 Rust 版本
├── rustfmt.toml                # 格式設定
├── clippy.toml                 # lint 的參數設定
├── deny.toml                   # 套件授權和安全漏洞檢查
├── .editorconfig               # C# 的格式和 analyzer 嚴重度
├── CLAUDE.md                   # 只指路：什麼時候照哪一份 skill、哪一章 arc42
├── .claude/skills/
│   ├── rust-coding/            # Rust 寫程式準則
│   ├── csharp-extractor-coding/ # C# extractor 寫程式準則
│   └── speak-human-tw/         # 給人讀的文字
├── docs/
│   ├── arc42/                  # 長期維護的架構文件（12 章＋README）
│   └── plans/                  # 設計文件和實作計畫
├── xtask/                      # 專案內部工具：cargo xtask lint（自訂規則）
├── crates/
│   ├── core/                   # 純邏輯，不碰 IO
│   │   └── src/
│   │       ├── schema/         # snapshot、impact 的 Rust 型別（serde）
│   │       ├── compare.rs      # Comparator
│   │       ├── impact/         # 往上追入口、往下展開呼叫樹（petgraph）
│   │       └── sql.rs          # SQL 解析（sqlparser）
│   └── cli/                    # 所有 IO 都在這裡
│       └── src/
│           ├── main.rs         # analyze／publish 子命令（clap）
│           ├── git.rs          # bare repo 抽檔、diff
│           ├── runner.rs       # 啟動 extractor、timeout、驗證 schema
│           ├── report/         # summary.md、report.html
│           └── forge/          # gitlab.rs、github.rs
├── extractors/
│   └── csharp/                 # .NET solution
│       ├── src/Digua.Extractor.CSharp/
│       │   ├── Build/          # build 重播、載入 SDK 的 Roslyn
│       │   ├── Graph/          # method、呼叫邊、介面、DI
│       │   ├── EntryPoints/
│       │   └── Db/             # 找 DB 呼叫點、還原 SQL 字串
│       └── tests/
├── schemas/                    # JSON Schema，兩邊型別的唯一依據
│   ├── extractor-request.schema.json
│   ├── snapshot.schema.json
│   └── impact.schema.json
├── fixtures/
│   └── csharp/
│       ├── interface-dispatch/
│       ├── di-registration/
│       ├── dapper-sql/
│       └── controller-routes/
└── ci-templates/
    ├── gitlab/digua.yml
    └── github/action.yml
```

- **命名**：兩個 crate 的套件名稱是 `digua-core` 和 `digua-cli`，cli 編出來的執行檔叫 `digua`。`crates/` 只是 Rust 社群放 workspace 成員的慣例資料夾，實際的成員由根目錄 `Cargo.toml` 的 `members = ["crates/*"]` 決定
- **Rust 只拆 `core` 和 `cli` 兩個 crate**：`core` 全是 JSON 進、JSON 出的純函式；`cli` 負責 git、子 process、檔案和網路。依賴方向固定是 `cli` → `core`，`core` 不可以做 IO
- **JSON Schema 是唯一依據**：Rust 和 C# 的型別都手寫，各自用測試保證符合 schema
- **發布方式**：`digua` 編成 musl 靜態執行檔；C# extractor 發布成依賴 framework 的 DLL，用被分析 repo 自己的 `dotnet` 執行，Roslyn 版本因此跟那個 repo 的 SDK 一致；兩者打包成一個 tarball 放在 release

### 架構文件（arc42）

`docs/plans/` 放的是某個時間點的設計和計畫，寫完就不再改；`docs/arc42/` 是隨程式一起更新的架構文件。格式採用 [arc42](https://arc42.org/) 的 12 章，圖表一律用 Mermaid。

寫法沿用 inspection-management-system 的 arc42：

- **README 的章節索引多一欄「什麼時候看」**，動手前只讀跟這次有關的章
- **第 9 章是單一檔案**，每條決策四段：**決定 → 為什麼 → 代價 → 落點**。沒有代價那一段的決策不算寫完；落點寫檔名加型別或函式名，之後才 grep 得到
- **第 11 章依「撞上時會不會有人知道」排序**，無聲的排前面
- **程式不寫註解**，「為什麼這樣」寫在第 9 章，債和外部系統的怪處寫在第 11 章
- 改一個型別之前，先 `grep -rn <型別名> docs/arc42/`；改到 arc42 講的行為，同一個 commit 一起改 arc42
- 讀到跟程式碼不符的段落，以程式碼為準，並回頭改 arc42

| # | 章節 | 內容 |
|---|---|---|
| 01 | Introduction and Goals | 四個需求、使用者（人類 reviewer）、名字由來 |
| 02 | Architecture Constraints | .NET SDK 8.0.100 以上、Linux CI、執行檔不依賴 runtime、不擋 merge |
| 03 | System Scope and Context | digua 和 CI、GitLab／GitHub、被分析的 repo、extractor 之間的關係 |
| 04 | Solution Strategy | 快照 → 比對 → 影響追蹤 → 報告；extractor 依語言分層 |
| 05 | Building Block View | `digua-core`、`digua-cli`、C# extractor、schemas |
| 06 | Runtime View | `analyze` 和 `publish` 的流程 |
| 07 | Deployment View | tarball、CI template |
| 08 | Cross-cutting Concepts | schema 合約、coverage 和斷點、不下結論、執行 repo 程式碼的信任問題 |
| 09 | Architecture Decisions | 每條決策：決定 → 為什麼 → 代價 → 落點 |
| 10 | Quality Requirements | 準確度、PoC 驗收標準、golden test |
| 11 | Risks and Technical Debt | 靜態分析的限制、舊版 .NET 專案 |
| 12 | Glossary | snapshot、edge、resolution、entrypoint、breakpoint 等名詞 |

第 9 章的第一批決策，依這份設計文件已經做的決定撰寫：

- 9.1 調度程式用 Rust
- 9.2 C# 用 Roslyn extractor，不用 SCIP
- 9.3 extractor 是獨立 process，用 JSON 協定溝通
- 9.4 DI 先做靜態掃描，不執行 app
- 9.5 SQL 解析放在 Rust
- 9.6 呼叫樹存成子圖，不存成樹
- 9.7 取得 Compilation 用 build 重播，不用 `MSBuildWorkspace`
- 9.8 命名照 Rust 慣例，不照 C# 的 Get／Find 規則（見〈程式風格與檢查〉）

### 程式風格與檢查

| 用途 | Rust | C# extractor |
|---|---|---|
| 鎖定工具版本 | `rust-toolchain.toml` | `global.json` |
| 自動排版 | `rustfmt`（`rustfmt.toml`） | `dotnet format`（`.editorconfig`） |
| Lint | `clippy`（`Cargo.toml` 的 `[workspace.lints]`，參數放 `clippy.toml`） | Roslyn analyzer（嚴重度寫在 `.editorconfig`） |
| 警告當錯誤 | CI 跑 `clippy -- -D warnings` | `TreatWarningsAsErrors` |
| 套件檢查 | `cargo-deny`（授權、已知漏洞、重複版本） | NuGet audit |

#### 寫程式準則的來源

規則沿用作者在 inspection-management-system 的後端準則（`.claude/skills/backend-coding/SKILL.md` 與 IMS0001～IMS0021 analyzer），**只沿用概念，在 digua 重新實作**。那是公司專案的程式碼，digua 放在個人 GitHub、之後可能開源，所以不複製任何程式碼。

沿用的核心：

- **不寫註解**：`//`、`/* */` 一律不寫；doc comment（`///`）只寫「是什麼」，一段最多 2 行、160 字。「為什麼」寫進 arc42 第 9 章，債寫第 11 章
- **上層只排步驟**：一個函式最多 15 個陳述式（測試 20 個）、巢狀最多 2 層、圈複雜度最多 10、呼叫最多疊 2 層、跨行 closure 最多疊 2 層、每一步之間空一行
- **名字講內容**：變數取內容的全名，不用 `result`、`data`、`items`、`x`；函式名用動詞開頭，不夾介系詞（`by` 可以）；型別名不用 `Manager`、`Common`、`Info`、`Wrapper` 這類籠統的字
- **同一種意思用同一個動詞**：`find_` 回 `Option`、`load_` 讀檔或跑外部程式、`compute_` 算出來、`parse_` 解析字串、`ensure_` 只檢查、不合格回 `Err`、`validate_` 檢查並回傳問題清單、`resolve_` 補完整再交回；不用 `check_`
- **一個型別一份責任**：一個檔只放一個公開型別，檔名就是型別名（snake_case）；只給這個檔用的非公開小型別可以放同一個檔；一個檔最多 400 行（不算空行）
- **不要多一層轉手**：只把呼叫原樣轉給別人的函式直接刪掉
- **規則只寫一份**：常數有名字、只定義一次；對照表和清單寫成程式碼，不嵌 JSON
- **壞了要看得見**：不吞錯誤；回傳 `None` 時呼叫端分得出「沒有」和「失敗」

跟 C# 不同、改照 Rust 慣例的兩處：

- **取值的命名**：屬性類的 getter 不加前綴（`symbol.name()`），可能沒有的用 `find_xxx` 回 `Option`，用 key 取值的 `get()` 回 `Option`，跟標準庫一致。C# 那套「`Get` 一定拿得到」在 Rust 裡意思剛好相反，開源後會誤導 Rust 使用者
- **依賴注入**：Rust 沒有 DI 容器。對應做法是 IO 邊界在 `core` 定 trait、`cli` 實作，協作者從建構函式（`new`）傳進來，不在型別內部自己建；測試用假的那一端實作同一個 trait，不用 mock 套件

#### 誰來擋

| 規則 | 怎麼擋 |
|---|---|
| `core` 不依賴 `cli` | Cargo 本身：`core` 的 `Cargo.toml` 沒有這個依賴就引用不到 |
| `core` 不做 IO | clippy `disallowed_methods`、`disallowed_types`（寫在 `clippy.toml`）禁止 `std::fs`、`std::process`、`std::net`，作用跟 `BannedSymbols.txt` 一樣 |
| 不准 `unsafe` | `unsafe_code = "forbid"` |
| 不准直接 panic | clippy `unwrap_used`、`expect_used`、`panic` 在非測試程式碼設成 `deny`，錯誤一律用 `Result` 往上傳 |
| 巢狀最多 2 層 | clippy `excessive_nesting`（門檻寫在 `clippy.toml`） |
| 複雜度上限 | clippy `cognitive_complexity`（門檻 10；算法跟圈複雜度不完全一樣） |
| 名字不只一個字母 | clippy `min_ident_chars`（允許清單只有 `_`） |
| 預設 lint 全當錯誤 | `clippy::all = "deny"`；`clippy::pedantic = "warn"`，個別不適用的再關掉 |
| 不寫註解、doc comment 上限、每一步空一行、陳述式上限、呼叫疊層上限、跨行 closure 疊層上限、函式名動詞開頭與禁用介系詞、型別名禁用字、一檔一個公開型別、檔案行數上限 | `cargo xtask lint`：用 rust-analyzer 的語法樹套件 `ra_ap_syntax` 實作。這棵語法樹保留註解和空白，所以看的是語法結構，不是比對原始碼文字。每條規則都有自己的測試（違規的例子會紅、對照組不紅） |

`xtask` 是 Rust 社群放專案內部工具的慣例：一個不發布的 crate，用 `cargo xtask <指令>` 執行，不需要另外安裝。

C# extractor 這邊用 `.editorconfig`、`TreatWarningsAsErrors`、`EnforceCodeStyleInBuild`。上面那些自訂規則在 C# 也要有，用 Roslyn analyzer 在 digua 裡重新實作，第一版先做「不寫註解」「陳述式上限」「巢狀上限」三條，其餘之後補。

`rustfmt.toml` 維持預設值，只設定 `edition`。

CI 的檢查順序：

```bash
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo xtask lint
cargo test --workspace
cargo deny check
dotnet format extractors/csharp --verify-no-changes
dotnet build extractors/csharp -warnaserror
dotnet test extractors/csharp
```

### CLAUDE.md 和 skill

CLAUDE.md 只指路，規則寫在各自的 skill，格式沿用 inspection-management-system：一張「什麼時候｜照哪一份」的表。

| 什麼時候 | 照哪一份 |
|---|---|
| 動手前 | `docs/arc42/README.md` 的「什麼時候看」，只讀有關的章 |
| 寫或改 Rust（`crates/`、`xtask/`），review 也照這份 | `rust-coding` skill |
| 寫或改 C# extractor | `csharp-extractor-coding` skill |
| 寫給人讀的文字（文件、commit 內文、MR 描述） | `speak-human-tw` skill |
| 新的決策、留下的債 | `docs/arc42/` 第 9、11 章，標落點 |

`rust-coding` skill 除了上面的寫程式準則，再加上這幾條讓 AI 少卡在 borrow checker 的規則：

- 不使用 async：子 process 用 `std::process`，並行用 `rayon`
- struct 不放引用，資料一律自己持有（`String`、`Vec`）
- 圖用 `petgraph`，節點之間用 index 連結

## 7. 測試策略

用 fixture 做 golden test。每個 fixture 是一個很小的 C# 專案，專門測一種情況。

| 層級 | 輸入 | 比對 |
|---|---|---|
| C# extractor | fixture 專案 | `expected-snapshot.json` |
| Rust core | 一對快照 | `expected-impact.json` |
| 端到端 | 有兩個 commit 的 fixture git repo，跑 `digua analyze` | `summary.md` |

另外：

- C# 測試會用 schema 驗證產出的快照；Rust 測試會用 schema 驗證讀入的 fixture 和輸出的 impact.json
- 審 AI 寫的程式時，主要確認 fixture 和預期結果是否正確

測試的原則沿用 inspection-management-system：**程式寫錯時會紅，只是換個寫法時不會紅**。

| 做法 | 工具 |
|---|---|
| golden test 的預期結果是快照，快照變了會紅，有人看過 diff 才接受 | `insta`（`cargo insta review`） |
| 講得出普遍性質的規則寫成 property test，例如「快照的 symbol 順序打亂，比對結果不變」「SQL 前後多空白，解析出的表名不變」 | `proptest` |
| 寫完把程式改壞，確認有測試會紅 | `cargo-mutants` 自動把程式改壞一處，列出沒有測試轉紅的地方 |
| 不 mock | IO 邊界在 `core` 定 trait，測試用假的那一端實作 |

- 寫測試前先講得出它擋哪一個錯，講不出來就不寫
- 拒絕的測試配一支對照組，證明擋的是那個條件而不是全部擋
- 不寫「只驗不炸」「期待值用正式程式算」「同一個錯在同一層寫第二支」的測試
- 一個錯只放一層：比對和影響追蹤的規則放 `core` 的單元測試；extractor 抽得對不對放 C# 的 fixture 測試；CLI 接線放端到端測試

## 8. 待定項目

以下細節實作時再決定：

- MR comment 摘要的格式和章節順序
- HTML 報告的互動方式：收合、搜尋、點節點跳到原始碼，以及原始碼連結格式（GitLab 和 GitHub 的 blob URL 不同）
- GitLab CI 和 GitHub Actions template 的細節：怎麼取得 merge-base、artifact 連結怎麼組
- 從 schema 自動產生 Rust／C# 型別是否值得做（第一版先手寫）
- 背景工作入口點的實際寫法，需要先看 `controlpanelapi/ScheduledJobs` 等 repo 確認

## 9. PoC 驗收

1. 挑一個 Dapper 為主、`net8.0` 以上的 C# repo（候選：`bwdsp/controlpanelapi`）
2. 確認 build 重播能在 CI 環境建出所有非測試專案的 Compilation
3. 挑 3～5 個真實的歷史 MR，人工確認：
   - 改動的 method 判斷是否正確
   - 往上追到的 API 入口是否完整，有沒有多出不相關的
   - 碰到的 DB 表是否正確
   - 斷點的數量和原因是否合理
