# 6. 執行時期視圖

## analyze

```mermaid
sequenceDiagram
    participant User as CI 或本機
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
    digua-->>User: summary.md、impact.json、report.html
```

`analyze` 不需要任何 token。

## publish

```mermaid
sequenceDiagram
    participant CI
    participant digua
    participant Forge as GitLab／GitHub
    CI->>digua: publish --forge --report --artifact-url
    digua->>Forge: 分頁讀出既有的 comment（每頁 100 則，最多 20 頁）
    digua->>Forge: 有帶 marker 的就原地更新，沒有就新增
```

`publish` 才需要 GitLab 或 GitHub 的 token。token 寫在暫存的 header 檔交給 curl，不會出現在命令列。報告超過平台的上限（GitHub 65,536 字）時會截斷，結尾附上 artifact 連結。
