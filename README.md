# digua

[English](README.en.md) ・ [快速開始](#快速開始) ・ [目前支援](#目前支援)

digua 在本機讀一個 repo，畫出程式從頁面、API 一路走到資料表和外部服務的路線，在瀏覽器裡點開來看。用在審 MR，也用在搞懂一個陌生的專案。

![起始頁：左邊是用過的專案，右邊是選中專案的 MR、系統架構和最近開過的報告](docs/images/start-page.png)

> [!NOTE]
> 截圖和動畫裡的專案、MR、資料表都是 `fixtures/demo` 的虛構商店，不是真的系統。

## 目錄

- [用途](#用途)
  - [審 MR](#審-mr)
  - [看系統架構](#看系統架構)
  - [跟 AI agent 一起審](#跟-ai-agent-一起審)
- [目前支援](#目前支援)
  - [追不到的地方](#追不到的地方)
- [快速開始](#快速開始)
  - [準備](#準備)
  - [下載](#下載)
  - [啟動](#啟動)
  - [第一次使用](#第一次使用)
- [進階用法](#進階用法)
  - [用指令分析](#用指令分析)
  - [分享報告](#分享報告)
  - [給 agent 用的指令](#給-agent-用的指令)
- [Repo 結構](#repo-結構)
- [開發](#開發)
  - [發版](#發版)
- [名字的由來](#名字的由來)

## 用途

### 審 MR

看 diff 只看得到改了哪幾行。改了 `OrderRepository.SaveAsync` 之後，哪些頁面和 API 會走到它、最後寫了哪張表，原本要自己一路 grep 回去。

digua 讀 MR 的兩個版本，把每個改動往上追到會走到它的頁面、API 和排程，往下找出它讀寫的資料表和呼叫的外部服務。

![MR 審核：從頁面一路畫到後端，點一個改到的方法，畫出它的上下游](docs/images/trace.gif)

### 看系統架構

不比對改動，只讀一個 branch，畫出專案、資料夾、類別，以及每個頁面和 API 一路走到哪些資料表、外部服務。接手陌生的專案，或想知道「改這個 service 會經過哪些頁面」時用。

![系統架構：專案、資料夾、類別的地圖](docs/images/architecture.png)

勾左邊的入口，局部圖會把那條路線排成頁面、API、後端、資料表四欄：

![勾一條路線，局部圖排出頁面 → API → 後端 → 資料表](docs/images/route.gif)

### 跟 AI agent 一起審

你看畫面，agent 在終端機用 `digua query`、`digua context` 查同一份資料，結論寫成筆記釘回畫面。指令見[給 agent 用的指令](#給-agent-用的指令)。

## 目前支援

| 語言 | 怎麼分析 | 認得的入口 |
|---|---|---|
| C#（.NET） | Roslyn；要能 `dotnet restore` 那個 repo | ASP.NET Controller、Minimal API、GraphQL resolver、`Main`、`BackgroundService` |
| TypeScript／JavaScript（React） | TypeScript Compiler API；不需要那個 repo 的 `node_modules` | react-router 的頁面 |

前端和後端在同一個 repo 時，前端打的請求會接到後端的入口，改了後端的 service 也追得到用到它的頁面。

| 圖上的東西 | 怎麼認 |
|---|---|
| 改動 | 分新增、修改、刪除，只改排版或註解不算 |
| 資料表 | SQL 從 C# 的 Dapper、`*Command`、EF Core 寫法還原，每張表標出 `SELECT`、`INSERT`、`UPDATE`、`DELETE`；Elasticsearch／OpenSearch 的索引也放在這裡 |
| 外部服務 | `HttpClient`、`fetch`、`axios` 打到寫死主機的網址、gRPC client，以及 GCS、Azure Blob、Redis、Kafka、Sentry、Stripe.js、Firebase Storage 這些認得的 SDK |

### 追不到的地方

追蹤交給編譯器做（Roslyn、TypeScript Compiler API），同一個版本每次算出來都一樣。報告只列事實，不下「安全」「低風險」這種結論。

靜態分析追不到 reflection、event、跨服務呼叫和動態註冊的 DI，這些不會出現在圖上。一個改動沒列出入口，只代表 digua 沒追到，不代表沒有影響。

## 快速開始

### 準備

| 要做的事 | 需要 |
|---|---|
| 跑 digua | Linux x64、git |
| 分析 C# | .NET SDK 8.0.100 以上；`dotnet restore` 要連得到那個 repo 用的 NuGet feed |
| 分析 TypeScript／JavaScript | Node 20 以上；不需要那個 repo 的 `node_modules` |
| 列出 MR 清單（選用） | `glab` 或 `gh`，而且登入過 |

dotnet 不在 PATH 上也沒關係，digua 會再找 `$DOTNET_ROOT`、`~/.dotnet`（官方安裝腳本的預設位置）、`/usr/share/dotnet`、`/usr/lib/dotnet`、`/usr/local/share/dotnet`。

### 下載

到 [Releases](https://github.com/coco40725/digua/releases/latest) 下載 `digua-linux-x64.tar.gz`，解開後有 `digua` 執行檔，和放兩個 extractor 的 `extractor/` 資料夾。

```bash
mkdir -p ~/tools/digua
tar -xzf digua-linux-x64.tar.gz -C ~/tools/digua
```

extractor 不用另外指定，digua 會在執行檔旁邊的 `extractor/` 找。

<details>
<summary>或從原始碼 build</summary>

需要 Rust（`rust-toolchain.toml` 會自動指定版本）、.NET SDK 10.0.100 以上、Node 22.18 以上。

```bash
cargo build --release
dotnet build extractors/csharp/Digua.Extractor.CSharp.sln -c Release
npm ci --prefix extractors/typescript && npm run build --prefix extractors/typescript
```

執行檔在 `./target/release/digua`，digua 會在這個 repo 的 build 輸出裡找 extractor。

</details>

### 啟動

```bash
~/tools/digua/digua serve        # 從原始碼 build 的話：./target/release/digua serve
```

第一行會印出網址，預設是 `http://127.0.0.1:5310/`，用瀏覽器打開。digua 只聽本機；port 被占用時加 `--port <號碼>`。

### 第一次使用

1. **加入專案**：按左邊的「從資料夾加入專案」，點進資料夾找到標著 `git` 的 repo，按「選這個」。WSL 的 C 槽、D 槽在上面的捷徑。之後左邊會記住用過的專案。
2. **選要看什麼**：
   - **審 MR**：在右上角貼 MR 連結（GitLab 的 `…/-/merge_requests/12` 或 GitHub 的 `…/pull/12`），已經合併的也可以；或從 MR 清單挑，或自己填兩個 branch。
   - **看系統架構**：切到「系統架構」，挑一個 branch，按「打開架構」。
3. **等它跑完**：畫面會顯示跑到哪一步。C# 專案要先 build，第一次可能要幾分鐘。做好之後直接換成圖；做過的報告會列在「最近開過的報告」，下次點了就開，不用重跑。

圖怎麼看，按畫面右上角的「?」看說明。

> [!WARNING]
> C# 分析會執行那個 repo 的 MSBuild 設定，只對你信任的 repo 用。

## 進階用法

### 用指令分析

想自己指定參數，或讓 agent 跑，用 `analyze` 做報告，再用 `serve --report` 打開，不經過起始頁。

```bash
git -C ~/work/shop fetch origin

~/tools/digua/digua analyze \
  --repo ~/work/shop \
  --base origin/main \
  --head origin/feature/xyz \
  --csharp-extractor ~/tools/digua/extractor/digua-extractor-csharp.dll \
  --typescript-extractor ~/tools/digua/extractor/digua-extractor-typescript.cjs \
  --out ~/digua-reports/feature-xyz

~/tools/digua/digua serve --report ~/digua-reports/feature-xyz
```

`--base` 填目標 branch 就好，digua 比的是它跟 `--head` 的 merge-base，結果跟 MR 頁面上的 diff 一致。兩個 extractor 至少給一個；從原始碼 build 的話，路徑換成 `extractors/csharp/src/Digua.Extractor.CSharp/bin/Release/net8.0/digua-extractor-csharp.dll` 和 `extractors/typescript/dist/digua-extractor-typescript.cjs`。

### 分享報告

報告資料夾裡的 `report.html` 單獨就能用瀏覽器打開，不用連網，對方不用裝 digua。

> [!CAUTION]
> `report.html` 裡有那個 repo 的程式碼片段和 SQL，只傳給本來就能看那個 repo 的人。

### 給 agent 用的指令

| 指令 | 用途 |
|---|---|
| `digua context --report <dir>` | 你現在在畫面上看哪裡、選了什麼 |
| `digua query symbol\|impact\|table\|route <名稱> --report <dir>` | 查一個方法、改它的影響、誰讀寫某張表、某個頁面或 API 的路線 |
| `digua note add --report <dir> --target <目標> --text "…"` | 把筆記釘到畫面上 |

完整說明在 [`docs/agent-guide.md`](docs/agent-guide.md)。

## Repo 結構

| 路徑 | 內容 |
|---|---|
| `crates/core` | 比對、往上追、SQL 解析、查詢，不做 IO |
| `crates/cli` | `digua` 指令和 `serve` 的本機伺服器；`assets/report-template.html` 是打包好的 viewer |
| `extractors/csharp` | C# extractor（Roslyn） |
| `extractors/typescript` | TypeScript extractor（TypeScript Compiler API） |
| `viewer` | 畫面（Vue 3、Vite），打包成單一 HTML |
| `xtask` | `cargo xtask lint` 和模組分層表 |
| `schemas` | 快照、筆記、畫面選取的 JSON Schema |
| `fixtures` | 測試和示範用的小專案 |
| `docs` | 架構文件、agent 說明、設計計畫 |

## 開發

送出前本機跑：

```bash
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo xtask lint
cargo test --workspace
cargo deny check
```

改了 `viewer/` 之後，在 `viewer/` 跑 `npm run check`、`npm run lint`、`npm test`、`npm run build`，並把重新打包的 `crates/cli/assets/report-template.html` 一起 commit，CI 會比對兩邊是否一致。

程式不寫註解，「為什麼這樣」都寫在 [`docs/arc42/`](docs/arc42/README.md)；每個決定的理由和代價在第 9 章。

### 發版

版本號和 release 交給 [release-please](https://github.com/googleapis/release-please)，照 commit 的 Conventional Commits 前綴決定：

| commit | 版本（1.0 之前） |
|---|---|
| `fix:` | `0.1.0` → `0.1.1` |
| `feat:` | `0.1.0` → `0.2.0` |
| `feat!:` 或內文有 `BREAKING CHANGE` | `0.1.0` → `0.2.0` |
| `docs:`、`chore:`、`build:`、`test:` | 不升版 |

1. 每次 push main，release-please 會開一個「chore(main): release x.y.z」的 PR，或更新已經開著的那個。PR 裡是新的版本號（`Cargo.toml`、`Cargo.lock`）和 `CHANGELOG.md`。
2. 要發版時 merge 這個 PR。
3. merge 後自動打 `vx.y.z` tag、建立 GitHub release，再 build 出 `digua-linux-x64.tar.gz` 附上去。

不用自己打 tag。設定在 `release-please-config.json` 和 `.github/workflows/release.yml`。

## 名字的由來

digua 是「地瓜」。藤長在地面上，地瓜埋在土裡，抓住藤一拉，底下一串跟著出來。MR 的 diff 是看得到的藤，受影響的呼叫鏈、入口和資料表是埋在下面的地瓜。
