# digua

[English](README.md) ・ [快速開始](#快速開始) ・ [目前支援](#目前支援)

digua 把一個 repo 從頁面、API 一路到資料表和外部服務的路線畫成圖，在瀏覽器裡點開來看。可以看整個專案的架構，也可以打開一個 MR，看它的改動會走到哪裡。在本機跑，支援 C# 和 TypeScript／React。

![起始頁：左邊是用過的專案，右邊是選中專案的 MR、系統架構和最近開過的報告](docs/images/zh-TW/start-page.png)

> [!NOTE]
> 截圖和動畫裡的專案、MR、資料表都是 `fixtures/demo` 的虛構商店，不是真的系統。

## 目錄

- [用途](#用途)
  - [審 MR](#審-mr)
  - [看系統架構](#看系統架構)
  - [跟 AI agent 一起審](#跟-ai-agent-一起審)（coming soon）
- [目前支援](#目前支援)
  - [追不到的地方](#追不到的地方)
- [快速開始](#快速開始)
  - [準備](#準備)
  - [安裝](#安裝)
  - [啟動](#啟動)
  - [檢查與更新](#檢查與更新)
  - [第一次使用](#第一次使用)
- [進階用法](#進階用法)
  - [用指令分析](#用指令分析)
  - [分享報告](#分享報告)
  - [給 agent 用的指令](#給-agent-用的指令)（coming soon）
- [Repo 結構](#repo-結構)

## 用途

### 審 MR

看 diff 只看得到改了哪幾行。改了 `OrderRepository.SaveAsync` 之後，哪些頁面和 API 會走到它、最後寫了哪張表，原本要自己一路 grep 回去。

digua 讀 MR 的兩個版本，把每個改動往上追到會走到它的頁面、API 和排程，往下找出它讀寫的資料表和呼叫的外部服務。

![MR 審核：從頁面一路畫到後端，點一個改到的方法，畫出它的上下游](docs/images/zh-TW/trace.gif)

### 看系統架構

不比對改動，只讀一個 branch，畫出分層的相依地圖：專案、資料夾一層層點進去到類別，再打開局部圖看它跟誰相連；也看得到每個頁面和 API 一路走到哪些資料表、外部服務。搜尋類別會直接跳到列著它的那一層。接手陌生的專案，或想知道「改這個 service 會經過哪些頁面」時用。

![系統架構：分層的相依地圖](docs/images/zh-TW/architecture.png)

勾左邊的入口，局部圖會把那條路線排成頁面、API、後端、資料表四欄：

![勾一條路線，局部圖排出頁面 → API → 後端 → 資料表](docs/images/zh-TW/route.gif)

### 跟 AI agent 一起審

> [!NOTE]
> **Coming soon**：還在做，指令和筆記在畫面上的樣子都可能再改。

你看畫面，agent 在終端機用 `digua query`、`digua context` 查同一份資料，結論寫成筆記釘回畫面。指令見[給 agent 用的指令](#給-agent-用的指令)。

## 目前支援

| 語言 | 怎麼分析 | 認得的入口 |
|---|---|---|
| C#（.NET） | Roslyn；要能 `dotnet restore` 那個 repo | ASP.NET Controller、Minimal API、GraphQL resolver、`Main`、`BackgroundService` |
| TypeScript／JavaScript（React） | TypeScript Compiler API；不需要那個 repo 的 `node_modules` | react-router 的頁面 |

畫面有英文和繁體中文兩種，預設跟著瀏覽器的語言，右上角的按鈕可以切換。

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
| 跑 digua | Linux（x64、arm64）、macOS（Apple Silicon、Intel）或 Windows x64，加上 git |
| 分析 C# | .NET SDK 8.0.100 以上；`dotnet restore` 要連得到那個 repo 用的 NuGet feed |
| 分析 TypeScript／JavaScript | Node 20 以上；不需要那個 repo 的 `node_modules` |
| 列出 MR 清單（選用） | `glab` 或 `gh`，而且登入過 |

少了什麼不用自己對表，裝好之後跑一次 `digua doctor`（見[檢查與更新](#檢查與更新)）。dotnet 不在 PATH 上也沒關係，digua 會再找 `$DOTNET_ROOT`、`~/.dotnet`（官方安裝腳本的預設位置）、`/usr/share/dotnet`、`/usr/lib/dotnet`、`/usr/local/share/dotnet`，Windows 是 `C:\Program Files\dotnet`。

### 安裝

macOS、Linux 在終端機貼這一行：

```bash
curl -fsSL https://raw.githubusercontent.com/coco40725/digua/main/install.sh | sh
```

裝在 `~/.local/share/digua/`，`~/.local/bin/digua` 指過去；`~/.local/bin` 不在 PATH 上的話，腳本最後會印出要加進 shell 設定的那一行。

Windows 在 PowerShell 貼這一行：

```powershell
irm https://raw.githubusercontent.com/coco40725/digua/main/install.ps1 | iex
```

裝在 `%LOCALAPPDATA%\digua\`，這個資料夾會加進你的 PATH，開新的終端機就能打 `digua`。

兩支腳本都會先比對 `SHA256SUMS` 才換掉舊版。不想跑腳本的話，也可以到 [Releases](https://github.com/coco40725/digua/releases/latest) 下載自己平台的壓縮檔（Windows 是 `digua-windows-x64.zip`，其他是 `digua-<系統>-<架構>.tar.gz`）自己解開；裡面有 `digua` 執行檔、放兩個 extractor 的 `extractor/` 資料夾，和點兩下用的啟動檔。extractor 不用另外指定，digua 會在執行檔旁邊的 `extractor/` 找。

> [!NOTE]
> macOS 從瀏覽器下載的壓縮檔沒有簽章，會被 Gatekeeper 擋下來。先跑 `xattr -dr com.apple.quarantine <解開的資料夾>`，或改用上面的安裝指令（`curl` 下載的不會被擋）。

<details>
<summary>或從原始碼 build</summary>

需要 Rust（`rust-toolchain.toml` 會自動指定版本）、.NET SDK 10.0.100 以上、Node 22.18 以上和 pnpm。在 repo 根目錄跑：

```bash
cargo build --release
dotnet build extractors/csharp/Digua.Extractor.CSharp.sln -c Release
pnpm --dir extractors/typescript install --frozen-lockfile
pnpm --dir extractors/typescript run build
```

執行檔在 `./target/release/digua`，digua 會在這個 repo 的 build 輸出裡找 extractor。頁面已經包在 `crates/cli/assets/report-template.html` 裡，只是要跑 digua 的話不用 build `viewer`。先確認兩個 extractor 都找得到，再啟動：

```bash
./target/release/digua doctor    # 「C# extractor」和「TypeScript extractor」兩行要指到 extractors/ 底下的檔案
./target/release/digua serve
```

執行檔和兩個 extractor 是分開 build 的，pull 新的 commit 之後，上面四行 build 指令都要重跑。

</details>

### 啟動

**點兩下**：打開安裝資料夾，點啟動檔。

| 系統 | 啟動檔 | 第一次要注意 |
|---|---|---|
| macOS | `digua.command`（在 `~/.local/share/digua/`，Finder 按「前往 > 前往檔案夾」） | 被擋的話按右鍵「打開」 |
| Windows | `digua.bat`（在 `%LOCALAPPDATA%\digua\`） | SmartScreen 跳警告時按「其他資訊 > 仍要執行」 |
| Linux | `digua.desktop` | 檔案管理員可能要先按右鍵「允許啟動」；想放進應用程式選單，照安裝腳本最後印的那一行做 |

會開一個終端機視窗，第一行寫「關掉這個視窗就會停止 digua」，接著自動打開瀏覽器。用完把視窗關掉就好。

**用指令**：

```bash
digua serve        # 從原始碼 build 的話：./target/release/digua serve
```

一樣會自己打開瀏覽器，網址也會印在第一行，預設是 `http://127.0.0.1:5310/`。不想開瀏覽器就加 `--no-open`（或設環境變數 `DIGUA_NO_OPEN=1`）；在背景跑、在 CI 裡、或沒有圖形介面時不會開。digua 只聽本機；port 被占用時加 `--port <號碼>`。

### 檢查與更新

```bash
digua doctor             # git、.NET SDK、Node、gh、glab、快取資料夾、port、extractor：找到什麼、拿來做什麼，找不到的寫怎麼裝
digua self-update        # 換成最新版；--check 只看有沒有新版
```

`digua doctor` 只列出來，不判斷過不過，結束碼都是 0。起始頁最上面也有同一份清單，平常收成一行，只點名找不到的項目。真正要分析的 repo 用到缺的東西時（有 `.csproj` 卻沒有 .NET SDK，或有 `package.json`、`tsconfig.json`、`jsconfig.json` 卻沒有 Node.js），`digua analyze` 和起始頁會在抽取之前就停下來，說缺哪一個、是哪個檔案用到、怎麼裝。repo 用不到的那一個缺著沒關係，那個 extractor 會略過。`digua self-update` 會先比對 `SHA256SUMS`，有任何一步失敗就把舊版換回去；更新完重新開 `digua serve` 才會用到新版。

### 第一次使用

1. **加入專案**：按左邊的「從資料夾加入專案」，點進資料夾找到標著 `git` 的 repo，按「選這個」。WSL 的 C 槽、D 槽在上面的捷徑。之後左邊會記住用過的專案。
2. **選要看什麼**：
   - **審 MR**：在右上角貼 MR 連結（GitLab 的 `…/-/merge_requests/12` 或 GitHub 的 `…/pull/12`），已經合併的也可以；或從 MR 清單挑，或自己填兩個 branch。
   - **看系統架構**：切到「系統架構」，挑一個 branch，按「打開架構」。
3. **等它跑完**：畫面會顯示跑到哪一步。C# 專案要先 build，第一次可能要幾分鐘。做好之後直接換成圖；做過的報告會列在「最近開過的報告」，下次點了就開，不用重跑。

報告開著的時候，digua 每 5 分鐘在背景 `git fetch` 一次（切回這個視窗時也會），這個 MR 或 branch 在 origin 上有新的 commit，底下的狀態列就會寫「origin/develop 有 3 個新的 commit」，按旁邊的「重新分析」用最新的 commit 重做。升級 digua 之後想重做同一份報告，也是按這顆，或按「最近開過的報告」那一列右邊的按鈕；舊版 digua 做的報告會標出來，下次分析時自動重跑。fetch 只更新 `origin/` 開頭的 ref，不動你的工作目錄和本機 branch。間隔用 `--freshness-interval <秒>` 調，`0` 是不檢查。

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

### 畫面裡的終端機

用 `digua serve` 打開時，畫面右邊有一塊終端機面板，裡面跑的是你自己的 `claude`，你的 skill、CLAUDE.md 和設定照常有效；`PATH` 上找不到 `claude` 就開 `$SHELL`。想換成別的指令，用 `--terminal-command`（或環境變數 `DIGUA_TERMINAL_COMMAND`）：

```bash
~/tools/digua/digua serve --terminal-command "claude --model opus"
```

指令用空白切開，不支援引號，參數裡有空白就包成一支 script。程式在分析的那個 repo 裡跑（`--report` 模式則是下 `digua serve` 的目錄），第一次打開面板才啟動，重新整理頁面會接回同一個工作階段。

面板裡的 `claude` 已經會用 digua：`digua serve` 用 `--plugin-dir` 替這次工作階段載入一份 digua skill，不會改你的 `~/.claude` 或專案設定。問它「我想看報表相關的架構」，它會自己讀 agent 說明、下指令。面板裡的 `digua` 指令也不用給 `--report`，讀的是畫面開著的那份報告，你在起始頁換一份，它就跟著換。

面板標題列的按鈕可以改停在右邊或下面、收起來，程式結束後也從這裡重新啟動；左邊圖示列最下面的按鈕或 `` Ctrl+` `` 再打開。位置、大小和收合都會記住。`digua serve` 重開過的話，舊的頁面要重新載入才連得上。直接打開的 `report.html` 沒有終端機。

### 分享報告

報告資料夾裡的 `report.html` 單獨就能用瀏覽器打開，不用連網，對方不用裝 digua。

> [!CAUTION]
> `report.html` 裡有那個 repo 的程式碼片段和 SQL，只傳給本來就能看那個 repo 的人。

### 給 agent 用的指令

> [!NOTE]
> **Coming soon**：還在做，指令可能再改。

| 指令 | 用途 |
|---|---|
| `digua context` | 你現在在畫面上看哪裡、選了什麼 |
| `digua query symbol\|impact\|table\|route <名稱>` | 查一個方法、改它的影響、誰讀寫某張表、某個頁面或 API 的路線 |
| `digua query search <關鍵字>` | 用關鍵字找焦點的起點：symbol、route、資料表、類別 |
| `digua query deps [<單元>]` | 分層相依地圖的一層：單元、前後端各自由上往下的列、所有的線、循環，以及違反專案邊界規則（dependency-cruiser）的線 |
| `digua query mechanism "<起點>"` | 從起點長出一個前端機制：用到的儲存和事件、觸發後一路做什麼、誰會寫進來、靜態讀不準的地方 |
| `digua focus --seed <目標> [--show card:<key>] [--expand …] [--select …] [--name <名稱>]` | 讓架構圖聚焦：digua 從起點往下找到資料表、往上找到頁面和 API，也可以直接列出要看的卡、成員和選取 |
| `digua focus --clear` | 回到完整的架構圖 |
| `digua note add --target <目標> --text "…"` | 把筆記釘到畫面上 |

`--report <dir>` 可以不給：在終端機面板裡，這些指令讀畫面開著的那份報告；在別的地方，本機只有一個 `digua serve` 開著報告時就用那份，一個都沒有或有好幾個時會請你加上 `--report`。`digua context` 會印出這次讀的資料夾。

想讓自己終端機裡的 `claude` 也有同一份 skill，跑一次 `digua skill install`（寫到 `~/.claude/skills/digua/SKILL.md`；加 `--dir .claude/skills` 就只裝在某個專案）。

完整說明在 [`docs/agent-guide.md`](docs/agent-guide.md)，`digua guide` 也印得出來。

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
| `skills/digua` | 給 Claude Code 的 skill，`digua serve` 載入終端機面板，`digua skill install` 也是寫這一份 |
| `docs` | 架構文件、agent 說明、設計計畫 |
