# 3. 系統範圍與脈絡

```mermaid
flowchart LR
    user[審 MR 的人] -->|請 agent 分析、問問題| agent[AI agent]
    agent -->|analyze、query、note、context| digua[digua]
    user -->|看圖、點選| viewer[viewer（digua serve）]
    viewer <-->|報告、筆記、目前的選取| digua
    digua -->|git archive 抽出兩個版本| repo[(被分析的 repo)]
    digua -->|request JSON| extractor[C# extractor]
    extractor -->|快照 JSON| digua
    extractor -->|dotnet build| repo
    digua -->|request JSON| tsextractor[TypeScript extractor]
    tsextractor -->|快照 JSON| digua
    tsextractor -->|讀 tsconfig 與原始檔| repo
    digua -->|summary.md、view-data.json、快照| out[(報告資料夾)]
```

## 對外介面

| 介面 | 方向 | 內容 |
|---|---|---|
| 命令列 | 進 | `digua analyze --repo --base --head --csharp-extractor --typescript-extractor --out`（兩個 extractor 至少給一個）；查詢、筆記、畫面伺服器的指令見第 6 章 |
| 被分析的 repo | 讀 | 用 `git archive` 把兩個版本抽到暫存目錄，不動工作目錄（9.14） |
| extractor | 雙向 | stdin 送 request JSON，stdout 收快照 JSON（9.3）；C# 用 `dotnet`（`DIGUA_DOTNET`，沒設就自己找，見 9.70）執行，TypeScript 用 `node`（`DIGUA_NODE`）執行 |
| 報告資料夾 | 出 | `summary.md`、`view-data.json`（畫面、`summary.md`、`digua query` 共用的資料，格式見 `schemas/view-data.schema.json`）、`report.html`（同一份資料內嵌，瀏覽器直接打開）、`base-snapshot.json`、`head-snapshot.json`；`digua note` 寫 `notes.json`，`digua serve` 寫 `context.json` |
