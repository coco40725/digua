# 6. 執行時期視圖

## analyze

```mermaid
sequenceDiagram
    participant User as 使用者或 agent
    participant digua
    participant Git as git
    participant Ext as extractor（C#、TypeScript）
    User->>digua: analyze --repo --base --head --csharp-extractor --typescript-extractor --out
    digua->>Git: merge-base，再用 git archive 抽出兩個版本
    loop 每個有給的 extractor
        digua->>Ext: base 的 request JSON
        Ext-->>digua: base 快照
    end
    loop 每個有給的 extractor
        digua->>Ext: head 的 request JSON
        Ext-->>digua: head 快照
    end
    digua->>digua: 同一個版本的快照合成一份，把前端請求接到後端入口
    digua->>digua: 比對，往上追到入口（經過後端入口後沿著請求追到前端頁面），往下收集 SQL 碰到的表
    digua-->>User: summary.md、impact.json、report.html、兩份快照
```

`analyze` 不需要任何 token。

## query、note、context、serve

尚未實作，照 `docs/plans/2026-12-08-agent-cli.md` 做完再補流程圖。
