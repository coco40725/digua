# 3. 系統範圍與脈絡

```mermaid
flowchart LR
    ci[CI 或本機] -->|base、head| digua[digua]
    digua -->|git archive 抽出兩個版本| repo[(被分析的 repo)]
    digua -->|request JSON| extractor[C# extractor]
    extractor -->|快照 JSON| digua
    extractor -->|dotnet build| repo
    digua -->|request JSON| tsextractor[TypeScript extractor]
    tsextractor -->|快照 JSON| digua
    tsextractor -->|讀 tsconfig 與原始檔| repo
    digua -->|summary.md、impact.json| out[(報告資料夾、CI artifact)]
    digua -->|curl：建立或更新 comment| forge[GitLab MR／GitHub PR]
```

## 對外介面

| 介面 | 方向 | 內容 |
|---|---|---|
| 命令列 | 進 | `digua analyze --repo --base --head --csharp-extractor --typescript-extractor --out`（兩個 extractor 至少給一個）、`digua publish --forge --report --artifact-url` |
| 被分析的 repo | 讀 | 用 `git archive` 把兩個版本抽到暫存目錄，不動工作目錄（9.14） |
| extractor | 雙向 | stdin 送 request JSON，stdout 收快照 JSON（9.3）；C# 用 `dotnet`（`DIGUA_DOTNET`）執行，TypeScript 用 `node`（`DIGUA_NODE`）執行 |
| 報告資料夾 | 出 | `summary.md`、`impact.json`、`report.html`（資料內嵌，瀏覽器直接打開） |
| GitLab | 出 | Notes API：讀 `CI_API_V4_URL`、`CI_PROJECT_ID`、`CI_MERGE_REQUEST_IID`、`DIGUA_GITLAB_TOKEN` |
| GitHub | 出 | Issue comments API：讀 `GITHUB_REPOSITORY`、`GITHUB_TOKEN`，PR 編號從 `GITHUB_REF` 或 `DIGUA_PR_NUMBER` |
