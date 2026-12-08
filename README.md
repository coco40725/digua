# digua

digua 讀一個 MR 的改動，往上追到會呼叫它的 API、排程入口和前端頁面，往下找出它會碰到的資料庫表，整理成一份給人看的報告，貼在 MR 上。

看 diff 只看得到改了哪幾行。改了 `OrderRepository.SaveAsync` 之後，哪些 API 會走到它、中間經過哪些 class、最後寫了哪張表，要自己一路 grep 回去。digua 把這段 grep 交給編譯器做，報告的開頭長這樣（示意）：

```
| 改動 | 種類 | 受影響的入口 | 碰到的表 |
|---|---|---|---|
| `OrderRepository.SaveAsync` | 內容修改 | HTTP 1、Main 1 | `shop.orders`（UPDATE）、另讀 1 張 |

- HTTP（1）：`PUT /orders/{id}`
- Main（1）：`Shop.Jobs`

- `PUT /orders/{id}`：OrderController.UpdateAsync → OrderService.UpdateAsync → IOrderRepository.SaveAsync → OrderRepository.SaveAsync
```

報告只列事實，不下「安全」「低風險」這種結論，判斷留給 reviewer。

## 名字

digua 是「地瓜」。地瓜的藤長在地面上，地瓜埋在土裡，抓住藤一拉，底下一串跟著出來。MR 的 diff 是看得到的藤，受影響的呼叫鏈、入口和資料表是埋在下面的地瓜。

台灣的黑冠麻鷺也叫「地瓜」，牠常站在草地上一動也不動，然後把蚯蚓從土裡整條拉出來。

## 目前做得到什麼

目前支援 C# 後端和 TypeScript／JavaScript 的 React 前端，前後端可以放在同一個 repo。

C#：

- 找出兩個版本之間內容有改的 method（只改排版不算）
- 從改動往上追：一般呼叫、介面到實作、覆寫、把方法當參數傳（`Load(repo.GetAsync)` 這種），追到入口為止
- 認得的入口：ASP.NET Controller action、Minimal API（`MapGet`、`MapPost`……含 `MapGroup` 前綴）、GraphQL.NET 的 resolver lambda、HotChocolate 的 resolver（根型別、型別擴充、`[ObjectType]`、code-first 的 `Resolve`）、`Main`（含 top-level statements 寫的 `Program.cs`）、`BackgroundService.ExecuteAsync`
- HotChocolate 的 DataLoader：呼叫 `LoadAsync` 會接到自己寫的批次方法
- 從改動往下追到送給資料庫的 SQL，列出會碰到的表和操作（`SELECT`、`INSERT`、`UPDATE`、`DELETE`）。認得 Dapper、`*Command` 建構子、`CommandText`，以及 EF Core 的 `DbSet` 查詢、`Add`／`Update`／`Remove`、`ExecuteUpdate`／`ExecuteDelete`；SQL 是字面字串、常數串接、插值字串或只賦值一次的變數都還原得出來

TypeScript／React：

- 讀 repo 裡每個 tsconfig、jsconfig（含 project references）；沒有設定檔的 `package.json` 資料夾當成 JavaScript 專案分析。不需要 `node_modules`
- 找出內容有改的函式、元件、class 方法和 `gql` 文件
- 往上追：一般呼叫、JSX 元件（`<OrderTable />`）、把函式當參數傳、`lazy(() => import(...))`
- 認得的入口：react-router 的 `<Route>`（含巢狀、`index`、用設定陣列 `map` 出來的）和 `createBrowserRouter`、`useRoutes` 的 route 物件；頁面元件裡再寫的 `<Routes>` 會接上外層 route 的路徑
- 認得的後端請求：Apollo 這類 `gql` 文件的 query、mutation 根欄位；`fetch`、`axios` 和 `axios.create` 建出來的 client，包括自己包一層的 `request(path, options)`（網址從呼叫端算），網址裡算不出來的段當成萬用段

前後端在同一個 repo 時，前端的請求會接到後端的入口：GraphQL 的 `query { orders }` 接 `Query.orders` resolver，巢狀欄位用欄位名接到型別上的 resolver，`axios.put('/api/orders/' + id)` 接 `PUT /orders/{id}`。改了後端的 service，報告會一路追到用到它的前端頁面。

報告：

- 開頭一張總覽表；每個改動的入口依種類分組，路徑收在可展開的區塊裡
- `report.html`：互動式的分層影響圖。預設只畫改動、受影響的入口和寫入的表，中間的呼叫鏈點了才展開；也可以找節點、追路徑、看每個節點的詳細資料
- 前端送出的請求有幾個對不上後端入口，逐一列出
- 貼到 GitLab MR 或 GitHub PR，同一個 MR 只維護一則 comment，重跑時原地更新

在一個有 7 個專案的內部 C# 後端上，拿歷史 MR 人工核對過，數字和發現的問題記在 `docs/arc42/10-quality-requirements.md`。TypeScript 的部分目前只在 `fixtures/` 的小專案上測過，還沒拿真實的前端 repo 核對。

還沒做的：

- Vue 等 React 以外的前端框架
- C#、TypeScript 以外的語言

靜態分析有它追不到的地方：reflection、event、跨服務的 HTTP 或 Kafka 呼叫、用反射或 Scrutor 動態註冊的 DI、用 `StringBuilder` 組出來的 SQL、前端用 class 包起來的 HTTP client。這些不會出現在報告的路徑和表裡。報告裡「追不到入口」只代表 digua 沒找到，不代表沒有影響。

## 需要什麼

- 被分析的 C# repo 要用 .NET SDK 8.0.100 以上才 build 得起來，而且 `dotnet restore` 要連得到它用的 NuGet feed
- 跑 TypeScript extractor：Node 20 以上
- 從原始碼 build：Rust 1.100.1（`rust-toolchain.toml` 會自動指定版本）、.NET SDK 10.0.100 以上、Node 22.18 以上（測試直接跑 `.ts` 檔）

## 在 CI 上用

推一個 `v*` tag，GitHub Actions 會編出 `digua-linux-x64.tar.gz` 放到 release。裡面有靜態連結的 `digua` 執行檔（不需要任何 runtime）和 `extractor/` 資料夾，C# 的 `digua-extractor-csharp.dll` 和 TypeScript 的 `digua-extractor-typescript.cjs` 都在裡面。範本兩個 extractor 都會傳，repo 裡沒有那種語言的專案時，那個 extractor 回傳空的結果。把這個檔放到 CI 下載得到的地方，再照平台加 job。

### GitLab

把 `ci-templates/gitlab/digua.yml` 的內容加進 `.gitlab-ci.yml`，再到專案的 CI/CD 變數設定：

| 變數 | 內容 |
|---|---|
| `DIGUA_DOWNLOAD_URL` | `digua-linux-x64.tar.gz` 的下載網址 |
| `DIGUA_GITLAB_TOKEN` | 有 `api` 權限的 project access token，用來貼 comment；`CI_JOB_TOKEN` 沒有這個權限 |

job 只在 MR pipeline 跑，失敗也不會擋 merge（`allow_failure: true`），報告同時留在 job 的 artifact。

### GitHub

把 `ci-templates/github/digua.yml` 放到 `.github/workflows/`，再到 repo 的 Actions variables 設定 `DIGUA_DOWNLOAD_URL`。貼 comment 用的是 workflow 自帶的 `GITHUB_TOKEN`，不用另外設。

## 在本機用

```bash
cargo build --release
dotnet build extractors/csharp/Digua.Extractor.CSharp.sln -c Release
npm ci --prefix extractors/typescript && npm run build --prefix extractors/typescript

./target/release/digua analyze \
  --repo /path/to/your-repo \
  --base origin/main \
  --head HEAD \
  --csharp-extractor extractors/csharp/src/Digua.Extractor.CSharp/bin/Release/net8.0/digua-extractor-csharp.dll \
  --typescript-extractor extractors/typescript/dist/digua-extractor-typescript.cjs \
  --out impact/
```

兩個 extractor 至少給一個；只有後端或只有前端的 repo，給對應的那一個就好。

`--base` 可以填目標 branch，digua 實際比的是它跟 `--head` 的 merge-base，跟 MR 頁面上看到的 diff 一致。兩個版本都用 `git archive` 抽到暫存目錄，不會動到你 repo 的工作目錄。

跑完 `impact/` 底下有三個檔：

- `summary.md`：給人看的摘要，`publish` 貼到 MR 的就是它
- `report.html`：互動式的影響圖，用瀏覽器直接打開，不用連網。左邊是改到的檔案樹，點檔案或改動，右邊由上到下畫出受影響的頁面、API、改動和會寫入的表。虛線代表中間還有程式，點了才展開；`/` 找節點、`R` 點兩個節點追出中間的路徑、`+`／`-`／方向鍵縮放平移、`?` 打開說明
- `impact.json`：同樣的內容加上完整的 symbol id 和影響圖，給程式讀

要貼到 MR，再跑 `digua publish --forge gitlab --report impact/`。它讀 GitLab CI 內建的 `CI_API_V4_URL`、`CI_PROJECT_ID`、`CI_MERGE_REQUEST_IID`，加上 `DIGUA_GITLAB_TOKEN`；GitHub 則讀 `GITHUB_REPOSITORY`、`GITHUB_TOKEN`，PR 編號從 `GITHUB_REF` 或 `DIGUA_PR_NUMBER` 取得。

C# extractor 會對每個專案跑一次 `dotnet build`（只跑到產生編譯參數，不實際編譯），等於執行那個 repo 的 MSBuild 設定。只對你信任的 repo 跑。TypeScript extractor 只讀檔，不執行 repo 的程式碼。

## 開發

送出前跑這五個：

```bash
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo xtask lint
cargo test --workspace
cargo deny check
```

extractor 的測試：

```bash
dotnet test extractors/csharp/Digua.Extractor.CSharp.sln

cd extractors/typescript
npm ci
npm run check
npm test
```

改了 `viewer/` 之後要重新打包 HTML 報告的範本，並把 `crates/cli/assets/report-template.html` 一起 commit：

```bash
cd viewer
npm ci
npm run check
npm run build
```

前後端同一個 repo 的端對端測試要先 build 好兩個 extractor：

```bash
DIGUA_E2E_CSHARP_EXTRACTOR=$PWD/extractors/csharp/src/Digua.Extractor.CSharp/bin/Debug/net8.0/digua-extractor-csharp.dll \
DIGUA_E2E_TYPESCRIPT_EXTRACTOR=$PWD/extractors/typescript/dist/digua-extractor-typescript.cjs \
cargo test --package digua-cli --test monorepo -- --ignored
```

`cargo xtask lint` 是這個 repo 自己的規則：不寫註解、函式名用動詞開頭、呼叫最多疊兩層、模組只往下 import 等等。規則的完整說明在 `.claude/skills/rust-coding/SKILL.md`。

## 文件在哪

- `docs/arc42/`：架構文件，從 `README.md` 的「什麼時候看」挑跟你有關的章讀
- `docs/arc42/09-architecture-decisions.md`：每個決定為什麼這樣選、付了什麼代價
- `docs/plans/`：設計當時的完整推導與實作計畫
- `CLAUDE.md`：給 AI agent 的指路表
