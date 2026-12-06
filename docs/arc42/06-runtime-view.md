# 6. 執行時期視圖

## analyze

```mermaid
sequenceDiagram
    participant User as CI 或本機
    participant digua
    participant Git as git
    participant Ext as extractor
    User->>digua: analyze --repo --base --head --extractor --out
    digua->>Git: merge-base，再用 git archive 抽出兩個版本
    digua->>Ext: base 的 request JSON
    Ext-->>digua: base 快照
    digua->>Ext: head 的 request JSON
    Ext-->>digua: head 快照
    digua->>digua: 比對，從每個改動往上追到入口
    digua-->>User: summary.md、impact.json
```

`analyze` 不需要任何 token。

## publish（尚未實作）

```mermaid
sequenceDiagram
    participant CI
    participant digua
    participant Forge as GitLab／GitHub
    CI->>digua: publish --forge --report --artifact-url
    digua->>Forge: 找出帶 marker 的既有 comment
    digua->>Forge: 建立，或原地更新那一則 comment
```

`publish` 才需要 GitLab 或 GitHub 的 token。
