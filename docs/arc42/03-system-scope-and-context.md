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
    agent -->|analyze、query、note、context、view| cli
    cli -->|git archive 抽出兩個版本| repo
    cli -->|ExtractorRequest JSON| ext
    ext -->|讀原始碼、dotnet build| repo
    ext -->|Snapshot JSON| cli
    cli -->|兩份 Snapshot| core
    core -->|ViewData、summary.md 的文字| cli
    cli -->|view-data.json、summary.md、report.html、兩份快照、功能子圖| out
    viewer <-->|ViewData、功能子圖、筆記、目前的選取（digua serve）| cli
    shell[使用者的 claude 或 shell]
    viewer <-->|終端機面板的輸入和輸出（WebSocket）| cli
    cli <-->|PTY| shell
    shell -->|在 repo 裡跑 digua 指令| cli
```

digua 自己分三層（第 4 章），層與層之間交換的東西都在對外介面上看得到：extractor 交出 Snapshot，analyzer 交出 ViewData。viewer 和 agent 讀的都是 ViewData，不讀快照，也不讀 analyzer 中間的資料。

## 對外介面

| 介面 | 方向 | 內容 |
|---|---|---|
| 命令列 | 進 | `digua analyze --repo --base --head --csharp-extractor --typescript-extractor --out`（兩個 extractor 至少給一個；`--base` 和 `--head` 給同一個 branch 就是只看架構的報告）；`digua view feature --report --seed …` 從 agent 挑的起點算功能子圖；查詢、筆記、畫面伺服器的指令見第 6 章 |
| 被分析的 repo | 讀 | 用 `git archive` 把兩個版本抽到暫存目錄，不動工作目錄（9.14） |
| cli 和 extractor | 雙向 | stdin 送 `ExtractorRequest`（`schemas/extractor-request.schema.json`），stdout 收快照（`schemas/snapshot.schema.json`）（9.3）；C# 用 `dotnet`（`DIGUA_DOTNET`，沒設就自己找，見 9.70）執行，TypeScript 用 `node`（`DIGUA_NODE`）執行 |
| analyzer 交給 render 和 agent | 出 | `ViewData`（`schemas/view-data.schema.json`），寫成 `view-data.json`。viewer、`summary.md`、`digua query` 都讀這一份。它取代了原本的 `impact.json`；只有 `impact.json` 的舊報告資料夾要重新分析 |
| 報告資料夾 | 出 | `summary.md`、`view-data.json`、`report.html`（同一份 ViewData 壓縮後內嵌，瀏覽器直接打開，見 9.47）、`base-snapshot.json`、`head-snapshot.json`；`digua note` 寫 `notes.json`（`schemas/notes.schema.json`），`digua serve` 寫 `context.json`（`schemas/context.schema.json`），`digua view feature` 寫 `views/<名稱>.json`（`kind` 是 `feature` 的 ViewData） |
| viewer 和 `digua serve` | 雙向 | 只聽 `127.0.0.1` 的 HTTP：`GET /api/report` 回 `view-data.json`，`GET /api/notes` 回筆記，`GET /api/views` 列出功能子圖、`GET /api/views/<名稱>` 回其中一份，`POST /api/context` 寫畫面目前的選取（9.55）；起始頁另有選 repo、選 MR、跑分析的 API（第 6 章）。`GET /api/terminal` 升級成 WebSocket，接上終端機面板（9.80）：Origin 要是 serve 自己，還要帶頁面裡的 token（第 8 章） |
| `digua serve` 和使用者的 `claude` 或 shell | 雙向 | serve 在 PTY 裡啟動 `--terminal-command`、`PATH` 上的 `claude` 或 `$SHELL`，工作目錄是分析的 repo 或 serve 啟動的目錄；鍵盤輸入寫進 PTY，輸出原樣轉給畫面（9.80） |
