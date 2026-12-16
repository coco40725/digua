# 3. 系統範圍與脈絡

```mermaid
flowchart LR
    user[審 MR 或想看架構的人]
    agent[AI agent]
    repo[(被分析的 repo)]
    out[(報告資料夾)]
    subgraph digua
        cli[cli：digua 執行檔]
        ext[① extractor<br/>C#、TypeScript]
        core[② analyzer<br/>digua-core]
        viewer[③ viewer]
    end
    user -->|請 agent 分析、問問題| agent
    user -->|看圖、點選| viewer
    agent -->|analyze、query、note、context、focus| cli
    cli -->|git archive 抽出兩個版本| repo
    cli -->|ExtractorRequest JSON| ext
    ext -->|讀原始碼、dotnet build| repo
    ext -->|Snapshot JSON| cli
    cli -->|兩份 Snapshot| core
    core -->|ViewData、summary.md 的文字| cli
    cli -->|view-data.json、summary.md、report.html、兩份快照、筆記、焦點| out
    viewer <-->|ViewData、筆記、焦點、目前的選取（digua serve）| cli
    shell[使用者的 claude 或 shell]
    viewer <-->|終端機面板的輸入和輸出（WebSocket）| cli
    cli <-->|PTY| shell
    shell -->|在 repo 裡跑 digua 指令| cli
```

digua 自己分三層（第 4 章），層與層之間交換的東西都在對外介面上看得到：extractor 交出 Snapshot，analyzer 交出 ViewData。viewer 和 agent 讀的都是 ViewData，不讀快照，也不讀 analyzer 中間的資料。

viewer 和 agent 之間另外有兩份很小的狀態檔，方向剛好相反：`context.json` 是 viewer 寫給 agent 的「人現在在看哪裡」，`focus.json` 是 agent 寫給 viewer 的「請把架構圖聚焦到這裡」。兩份都只放 ViewData 裡的 id，不帶圖的資料。

## 對外介面

| 介面 | 方向 | 內容 |
|---|---|---|
| 命令列 | 進 | `digua analyze --repo --base --head --csharp-extractor --typescript-extractor --out`（兩個 extractor 至少給一個；`--base` 和 `--head` 給同一個 branch 就是只看架構的報告）；`digua focus --report --seed … --show … --expand … --select …` 從 agent 挑的起點算出焦點，`--clear` 拿掉；查詢、筆記、畫面伺服器的指令見第 6 章 |
| 被分析的 repo | 讀 | 用 `git archive` 把兩個版本抽到暫存目錄，不動工作目錄（9.14） |
| 被分析的 repo 的邊界規則 | 讀 | TypeScript extractor 從每個前端專案的資料夾往上找 `.dependency-cruiser.cjs`、`.js`、`.json`，在 Node `vm` 裡執行（不給 `require`、`process`），讀出 `forbidden` 規則，逐一判斷每個 import 有沒有被檢查、有沒有違反，寫進快照的 `boundary_configs`（9.127）。讀不出來的設定檔標 `unreadable`，分析照常做完 |
| cli 和 extractor | 雙向 | stdin 送 `ExtractorRequest`（`schemas/extractor-request.schema.json`），stdout 收快照（`schemas/snapshot.schema.json`）（9.3）；C# 用 `dotnet`（`DIGUA_DOTNET`，沒設就自己找，見 9.70）執行，TypeScript 用 `node`（`DIGUA_NODE`）執行 |
| analyzer 交給 render 和 agent | 出 | `ViewData`（`schemas/view-data.schema.json`），寫成 `view-data.json`。viewer、`summary.md`、`digua query` 都讀這一份。它取代了原本的 `impact.json`；只有 `impact.json` 的舊報告資料夾要重新分析 |
| 報告資料夾 | 出 | `summary.md`、`view-data.json`、`report.html`（同一份 ViewData 壓縮後內嵌，瀏覽器直接打開，見 9.47）、`base-snapshot.json`、`head-snapshot.json`；`digua note` 寫 `notes.json`（`schemas/notes.schema.json`），`digua serve` 寫 `context.json`（`schemas/context.schema.json`），`digua focus` 寫 `focus.json`（`schemas/focus.schema.json`），重新分析時照原本的目標字串重算 |
| 使用者快取的 serve 登記 | 雙向 | 每個 `digua serve` 在 `~/.cache/digua/serve/` 持有 `<pid>.lock`、在 `<pid>/` 寫 `state.json`（pid、port、畫面開著的報告資料夾）；沒給 `--report` 的 `digua query`、`context`、`note`、`focus` 讀它（9.86） |
| viewer 和 `digua serve` | 雙向 | 只聽 `127.0.0.1` 的 HTTP：`GET /api/report` 回 `view-data.json`，`GET /api/notes` 回筆記，`GET /api/focus` 回 `focus.json`（沒有就回 `null`），`POST /api/context` 寫畫面目前的選取（9.55），`POST /api/mechanism` 收 `{"seeds": "…"}`、回跟 `digua query mechanism` 一樣的機制 JSON（9.144）；起始頁另有選 repo、選 MR、跑分析的 API；在背景跟 origin 比對開著的報告的 `GET`、`POST /api/freshness`，起始頁和 `--report` 都有（第 6 章、9.93）。`GET /api/terminal` 升級成 WebSocket，接上終端機面板（9.80）：Origin 要是 serve 自己，還要帶頁面裡的 token（第 8 章） |
| `digua serve` 和使用者的 `claude` 或 shell | 雙向 | serve 在 PTY 裡啟動 `--terminal-command`、`PATH` 上的 `claude` 或 `$SHELL`，工作目錄是分析的 repo 或 serve 啟動的目錄；鍵盤輸入寫進 PTY，輸出原樣轉給畫面（9.80）。程式拿到 `DIGUA_SERVE_STATE` 和只放這支 `digua` 的 `PATH`，是 `claude` 時多一個 `--plugin-dir` 載入 digua skill（9.86） |
