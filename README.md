# digua

[English](README.en.md)

digua 讀一個 MR 的兩個版本（C# 後端加 TypeScript／React 前端），把每個改動往上追到會走到它的 API、排程和前端頁面，往下找出它會讀寫的資料庫表和外部服務，在瀏覽器裡畫成互動的影響圖；AI agent 也可以用 digua 的指令查同一份資料。看 diff 只看得到改了哪幾行，改了 `OrderRepository.SaveAsync` 之後哪些頁面和 API 會走到它、最後寫了哪張表，原本要自己一路 grep 回去。digua 把這段交給編譯器（Roslyn、TypeScript Compiler API）做，同一個版本每次算出來都一樣。

報告只列事實，不下「安全」「低風險」這種結論，判斷留給 reviewer。

## 會看到什麼

- **受影響的頁面和 API**：react-router 的頁面，以及 ASP.NET Controller、Minimal API、GraphQL resolver、`Main`、`BackgroundService` 這些後端入口。前後端在同一個 repo 時，前端的請求會接到後端入口，改了後端的 service 也追得到用到它的頁面。
- **改動和中間的呼叫鏈**：改動分新增、修改、刪除；只改排版或註解不算改動。
- **讀寫的資料表**：每張表標出 `SELECT`、`INSERT`、`UPDATE`、`DELETE`。SQL 從 Dapper、`*Command`、EF Core 的寫法還原。
- **外部服務**：`HttpClient`、`fetch`、`axios` 打到寫死主機的網址、gRPC client，以及 GCS、Azure Blob、Redis、Kafka、Sentry、Stripe.js、Firebase Storage 這些認得的 SDK。Elasticsearch／OpenSearch 的索引跟資料表放在一起。

靜態分析追不到 reflection、event、跨服務的呼叫、動態註冊的 DI，這些不會出現在圖上。「追不到入口」只代表 digua 沒找到，不代表沒有影響。

## 怎麼用

### 1. 準備環境、取得 digua

| 要做的事 | 需要 |
|---|---|
| 跑 `digua` | git；release 只編 Linux x64 |
| 分析 C# | .NET SDK 8.0.100 以上，而且 `dotnet restore` 連得到被分析的 repo 用的 NuGet feed |
| 分析 TypeScript／JavaScript | Node 20 以上；不需要被分析 repo 的 `node_modules` |
| 從原始碼 build | Rust 1.100.1（`rust-toolchain.toml` 會自動指定）、.NET SDK 10.0.100 以上、Node 22.18 以上 |

**下載 release**：推 `v*` tag 時，GitHub Actions 會在 release 放一個 `digua-linux-x64.tar.gz`。解開後有靜態連結的 `digua` 執行檔，和放兩個 extractor 的 `extractor/` 資料夾：

```bash
mkdir -p ~/tools/digua
tar -xzf digua-linux-x64.tar.gz -C ~/tools/digua
# ~/tools/digua/digua
# ~/tools/digua/extractor/digua-extractor-csharp.dll
# ~/tools/digua/extractor/digua-extractor-typescript.cjs
```

**從原始碼 build**（還沒有 release，或想用最新的 main）：

```bash
cargo build --release
dotnet build extractors/csharp/Digua.Extractor.CSharp.sln -c Release
npm ci --prefix extractors/typescript && npm run build --prefix extractors/typescript
# ./target/release/digua
# extractors/csharp/src/Digua.Extractor.CSharp/bin/Release/net8.0/digua-extractor-csharp.dll
# extractors/typescript/dist/digua-extractor-typescript.cjs
```

### 2. 最簡單的用法：在起始頁挑一個 MR

不給 `--report` 直接跑 `digua serve`，會先開一個起始頁。在畫面上選專案和 MR，digua 自己抓 branch、跑分析、開影響圖，不用記 `analyze` 的參數：

```bash
~/tools/digua/digua serve
```

第一行印出網址（預設 `http://127.0.0.1:5310/`），用瀏覽器打開。

1. **選專案**：起始頁左邊是用過的 repo，最近用的排前面，打開時自動選好最上面那個；專案多了可以用上面的「找專案」篩。左下角是分析環境，列出 C#、TypeScript 的 extractor 和 dotnet、node 有沒有找到。第一次用就按「從資料夾加入專案」，從家目錄一層一層點進去，標著 git 的資料夾就是 repo，按「選這個」加入；也可以展開「直接貼路徑」貼上完整路徑，資料夾要在 git repo 裡面。用過的 repo 記在 `~/.config/digua/projects.json`（有設 `XDG_CONFIG_HOME` 就放在那底下）。
2. **要看什麼**：右邊是選中的專案。右邊欄「最近開過的報告」列出這個專案做過的報告，MR 報告標出新增、修改、刪除幾個，點了直接打開，不用重跑。左下的「專案概況」拿最近一份系統架構，畫出前端、後端、資料庫、外部服務各有多少。中間切「MR 審核」或「系統架構」，上次選的會記住。只想看專案長什麼樣子，切到系統架構、挑一個 branch（預設是 repo 的預設 branch）按「打開架構」：digua 只讀這個 branch 一次、不做比對，做好直接用系統架構模式打開。要審 MR 的話，最快的是在右上角直接貼 MR 連結（GitLab 的 `…/-/merge_requests/12` 或 GitHub 的 `…/pull/12`）。digua 從記住的專案裡找 origin 對得上的 repo，head 從 origin 的 `refs/merge-requests/12/head`（GitHub 是 `refs/pull/12/head`）抓，所以來源 branch 刪掉了、或是從 fork 開的都能分析；已經合併的 MR 會拿合併前的 base 來比。有裝 `glab` 或 `gh` 就順便查出標題和目標 branch，沒裝就先用預設 branch 當 base，畫面上可以改。不貼連結的話，origin 在 GitHub 時用 `gh` 列出開著的 PR，在 GitLab 時用 `glab` 列出 MR。沒裝、沒登入或列不出來，畫面會寫出原因，改成從 branch 挑。有沒有 MR 清單都可以自己挑 head 和 base 兩個 branch，base 預設是 `origin/HEAD` 指的 branch。
3. **等分析跑完**：按「分析」之後，digua 先 `git fetch origin` 這兩個 branch，再在背景分析，畫面顯示跑到哪一步。報告存在 `~/.cache/digua/reports/` 底下（有設 `XDG_CACHE_HOME` 就放在那底下）。下次挑同一個 MR，base 和 head 都沒有新的 commit，就直接打開上次的報告。
4. **看影響**：做好之後畫面換成影響圖，怎麼看見第 4 節。頂列左邊的「回起始頁」回到起始頁。

要先準備的：

- 想看到 MR 清單，要先裝好 `gh` 或 `glab` 並登入（`gh auth login`、`glab auth login`）。digua 只呼叫這兩個工具，自己不存 token。沒有的話照樣能從 branch 挑。
- extractor 不用自己指定。digua 依序找環境變數 `DIGUA_CSHARP_EXTRACTOR`、`DIGUA_TYPESCRIPT_EXTRACTOR`，`digua` 執行檔旁邊的 `extractor/`（release 解開就是這個位置），最後找 digua repo 裡的 build 輸出。起始頁會列出找到哪幾個，一個都沒找到就不能分析。
- 跟 `analyze` 一樣會跑 C# extractor，等於執行那個 repo 的 MSBuild 設定，所以只對你信任的 repo 用（見下一節）。

目前的限制：fork 來的 PR 抓不到 branch，會分析失敗；同一時間只能跑一個分析；`gh`、`glab` 列清單的時候，伺服器要等它們跑完才回其他請求；快取的報告不會自己清，要自己刪 `~/.cache/digua/reports/` 底下的資料夾。

### 3. 自己跑 `analyze` 分析一個 MR

想自己指定參數、把報告放在別的地方，或讓 agent 跑，就直接用 `analyze`。先把兩個 branch 抓到本機，再用 `--repo` 指向被分析的 repo。在哪個目錄下跑都可以：

```bash
git -C ~/work/shop fetch origin

~/tools/digua/digua analyze \
  --repo ~/work/shop \
  --base origin/main \
  --head origin/feature/xyz \
  --csharp-extractor ~/tools/digua/extractor/digua-extractor-csharp.dll \
  --typescript-extractor ~/tools/digua/extractor/digua-extractor-typescript.cjs \
  --out ~/digua-reports/feature-xyz
```

- `--base` 可以填目標 branch。digua 比的是它跟 `--head` 的 merge-base，所以結果跟 MR 頁面上的 diff 一致。
- 兩個 extractor 至少給一個。只有後端的 repo 只給 `--csharp-extractor`，只有前端的只給 `--typescript-extractor`。C# extractor 用 `dotnet` 執行，TypeScript extractor 用 `node` 執行。dotnet 不在 PATH 上也沒關係，digua 會再找 `$DOTNET_ROOT`、`~/.dotnet`（官方安裝腳本的預設位置）、`/usr/share/dotnet`、`/usr/lib/dotnet`、`/usr/local/share/dotnet`；裝在別的地方，設 `DIGUA_DOTNET`、`DIGUA_NODE` 指定執行檔路徑。起始頁會列出找到的是哪一個。
- 兩個版本都用 `git archive` 抽到暫存目錄，不會動到 repo 的工作目錄。
- 選用的參數：`--schema-dump <檔案>` 傳入匯出的資料表結構，優先於 SQL migration 和 EF Core；`--source-url <樣板>` 讓畫面上的原始碼連到 GitLab 或 GitHub，例如 `https://host/group/repo/-/blob/{revision}/{path}#L{line}`。

C# extractor 會對每個專案跑一次 `dotnet build`（只跑到產生編譯參數，不實際編譯），等於執行那個 repo 的 MSBuild 設定，所以只對你信任的 repo 跑。TypeScript extractor 只讀檔，不執行 repo 的程式。

`--out` 資料夾裡會有：

| 檔案 | 內容 |
|---|---|
| `summary.md` | 文字摘要：改了哪些方法、影響哪些入口、碰到哪些表 |
| `report.html` | 互動的影響圖，資料內嵌在檔案裡 |
| `impact.json` | 同樣的內容，給程式讀 |
| `base-snapshot.json`、`head-snapshot.json` | 兩個版本的完整快照，`digua query` 和 `digua note` 讀這兩份 |

### 4. 開畫面看影響

已經用 `analyze` 做好報告時，用 `--report` 指定那個資料夾，就不會經過起始頁：

```bash
~/tools/digua/digua serve --report ~/digua-reports/feature-xyz
```

第一行印出網址（預設 `http://127.0.0.1:5310/`），用瀏覽器打開。digua 不會自己開瀏覽器，也只聽 `127.0.0.1`；port 被占用時加 `--port <號碼>`，`--port 0` 讓系統挑一個空的。

畫面上這樣看：

1. **選頁面或 API**：頂列切到「MR 審核」，左邊列出這次受影響的頁面或 API，每一列標出走到幾個改動。點一個，畫布從頁面、前端元件、後端一路畫到資料表。
2. **勾要畫的路徑**：一個頁面打的每一支 API 是一條路徑，列在選中那一列底下。預設只勾第一條（碰到最多改動的那條），勾別條就一起畫；滑過一條路徑，只有那條會亮。
3. **點卡片追上下游**：一張卡是一個類別或檔案，掛著「修改」「新增」「刪除」的那一列是這次改到的方法。點方法或卡片，畫出它上下游一層；左邊「畫布」分頁可以替每個選取切「下游」「上游」「全部」。收起的卡片寫著「底下還有 N 個」，點了打開。畫布預設「只看改動」，標題列可以切成「全部卡片」。按 `Esc` 取消選取。
4. **看細節**：按卡片標題或方法右邊的 ⓘ，方法看 diff、SQL 和碰到的欄位，資料表看欄位；點「資料庫」標題看完整的資料表結構。左邊「檔案」分頁是資料夾樹，點檔案會移到那張卡。
5. **看整個系統**：頂列切到「系統架構」，畫的是整個專案的頁面、API、資料表，跟這次 MR 無關。勾左邊的入口就畫出它的路徑；選了卡片，右邊會滑出只有它和直接相連類別的焦點圖。

`/` 搜尋，`F` 收起左右兩邊，頂列的「說明」有完整的操作說明。

### 5. 把報告分享給沒裝 digua 的人

把 `report.html` 這一個檔案傳給對方，用瀏覽器直接打開就能看，不用連網、不用安裝任何東西。單獨打開的 `report.html` 看不到 agent 寫的筆記，也沒有「筆記」分頁。

報告裡有被分析 repo 的方法名稱、diff 和 SQL，只傳給本來就能看那個 repo 的人。

### 6. 跟 AI agent 一起審

讓 agent 跑 `analyze` 和 `serve`（`serve` 放背景），你看畫面、在終端機問 agent。agent 用這些指令查資料，結論寫成筆記釘回畫面：

| 指令 | 用途 |
|---|---|
| `digua context --report <dir>` | 你現在在畫面上看哪個頁面或 API、選了哪些方法 |
| `digua query symbol\|impact\|table\|route <名稱> --report <dir>` | 一個方法的說明與上下游、改它會影響哪些入口和表、誰讀寫某張表、某個頁面或 API 的路線 |
| `digua note add --report <dir> --target <目標> --text "…"` | 把筆記掛在方法、`table:<表名>`、`card:<卡片 id>` 或頁面、API 的 route 上，畫面每 2 秒讀一次 |
| `digua note list --report <dir>`、`digua note remove --report <dir> <id>` | 列出、刪掉筆記 |

`query`、`context`、`note list` 預設輸出 JSON，加 `--format text` 是給人看的格式。給 agent 的完整說明在 [`docs/agent-guide.md`](docs/agent-guide.md)，可以叫 agent 先讀這份。

## Repo 結構

| 路徑 | 內容 |
|---|---|
| `crates/core` | 比對、往上追、SQL 解析、查詢，不做 IO |
| `crates/cli` | `digua` 指令、`serve` 的本機伺服器；`assets/report-template.html` 是打包好的 viewer |
| `xtask` | `cargo xtask lint` 和模組分層表 |
| `extractors/csharp` | C# extractor（Roslyn） |
| `extractors/typescript` | TypeScript extractor（TypeScript Compiler API） |
| `viewer` | 影響圖的畫面（Vue 3、Vite），打包成單一 HTML |
| `schemas` | 快照、extractor request、筆記、畫面選取的 JSON Schema |
| `fixtures` | 測試和示範用的小專案，`demo` 是虛構商店 |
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

extractor：

```bash
dotnet build extractors/csharp/Digua.Extractor.CSharp.sln
dotnet test extractors/csharp/Digua.Extractor.CSharp.sln --no-build

cd extractors/typescript
npm ci
npm run check
npm test
npm run build
```

改了 `viewer/` 之後要重新打包，並把 `crates/cli/assets/report-template.html` 一起 commit（CI 會比對兩邊是否一致）：

```bash
cd viewer
npm ci
npm run check
npm run lint
npm run lint:deps
npm test
npm run build
```

前後端同一個 repo 的端對端測試，要先 build 好兩個 extractor：

```bash
DIGUA_E2E_CSHARP_EXTRACTOR=$PWD/extractors/csharp/src/Digua.Extractor.CSharp/bin/Debug/net8.0/digua-extractor-csharp.dll \
DIGUA_E2E_TYPESCRIPT_EXTRACTOR=$PWD/extractors/typescript/dist/digua-extractor-typescript.cjs \
cargo test --package digua-cli --test monorepo -- --ignored
```

`cargo xtask lint` 是這個 repo 自己的規則：不寫註解、函式名用動詞開頭、呼叫最多疊兩層、模組只往下 import 等等，說明在 `.claude/skills/rust-coding/SKILL.md`。

## 設計決策在哪

程式不寫註解，「為什麼這樣」都寫在 [`docs/arc42/`](docs/arc42/README.md)。從目錄的「什麼時候看」挑跟你有關的章；每個決定的理由和代價在第 9 章，已知的技術債在第 11 章，驗證過的數字在第 10 章。`docs/plans/` 是當時的設計推導和實作計畫，`CLAUDE.md` 是給在這個 repo 寫程式的 AI agent 的指路表。

## 名字

digua 是「地瓜」。地瓜的藤長在地面上，地瓜埋在土裡，抓住藤一拉，底下一串跟著出來。MR 的 diff 是看得到的藤，受影響的呼叫鏈、入口和資料表是埋在下面的地瓜。
