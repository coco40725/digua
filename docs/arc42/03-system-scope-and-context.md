# 3. 系統範圍與脈絡

```mermaid
flowchart LR
    ci[GitLab CI／GitHub Actions] -->|base sha、head sha| digua[digua]
    digua -->|抽出兩個版本的檔案| repo[(被分析的 repo)]
    digua -->|request JSON| extractor[語言 extractor]
    extractor -->|快照 JSON| digua
    extractor -->|dotnet build| repo
    digua -->|comment 摘要| forge[GitLab／GitHub MR]
    digua -->|HTML 報告| artifact[(CI artifact)]
    forge -->|連結| artifact
```

## 對外介面

| 介面 | 方向 | 內容 |
|---|---|---|
| CI | 進 | `digua analyze --base <sha> --head <sha> --out <資料夾>` |
| 被分析的 repo | 讀 | git 物件（bare repo 抽檔，不動工作目錄） |
| extractor | 雙向 | stdin 送 request JSON、stdout 收快照 JSON（9.3） |
| GitLab／GitHub | 出 | `digua publish`：建立或更新同一則 MR comment |
| CI artifact | 出 | `summary.md`、`report.html`、`impact.json` |
