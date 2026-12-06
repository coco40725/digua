# 3. 系統範圍與脈絡

虛線是尚未實作的部分。

```mermaid
flowchart LR
    ci[CI 或本機] -->|base、head| digua[digua]
    digua -->|git archive 抽出兩個版本| repo[(被分析的 repo)]
    digua -->|request JSON| extractor[C# extractor]
    extractor -->|快照 JSON| digua
    extractor -->|dotnet build| repo
    digua -->|summary.md、impact.json| out[(輸出資料夾)]
    digua -.->|comment 摘要| forge[GitLab／GitHub MR]
    digua -.->|HTML 報告| artifact[(CI artifact)]
```

## 對外介面

| 介面 | 方向 | 內容 |
|---|---|---|
| 命令列 | 進 | `digua analyze --repo --base --head --extractor --out` |
| 被分析的 repo | 讀 | 用 `git archive` 把兩個版本抽到暫存目錄，不動工作目錄（9.14） |
| extractor | 雙向 | stdin 送 request JSON，stdout 收快照 JSON（9.3） |
| 輸出資料夾 | 出 | `summary.md`、`impact.json` |
| GitLab／GitHub | 出 | `digua publish` 建立或更新同一則 MR comment（尚未實作） |
