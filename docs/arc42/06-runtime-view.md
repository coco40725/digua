# 6. 執行時期視圖

## analyze

```mermaid
sequenceDiagram
    participant CI
    participant digua
    participant Git as bare repo
    participant Ext as extractor
    CI->>digua: analyze --base --head --out
    digua->>Git: 抽出 merge-base 與 head 的檔案樹
    digua->>Ext: base 的 request JSON
    Ext-->>digua: base 快照
    digua->>Ext: head 的 request JSON
    Ext-->>digua: head 快照
    digua->>digua: 比對、往上追入口、往下展開到 DB
    digua-->>CI: summary.md、report.html、impact.json
```

## publish

```mermaid
sequenceDiagram
    participant CI
    participant digua
    participant Forge as GitLab／GitHub
    CI->>digua: publish --forge --report --artifact-url
    digua->>Forge: 找出帶 marker 的既有 comment
    digua->>Forge: 建立或原地更新那一則 comment
```

`analyze` 不需要任何 token；`publish` 才需要。
