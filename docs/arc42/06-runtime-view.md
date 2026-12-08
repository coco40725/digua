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

## query、note、context

```mermaid
sequenceDiagram
    participant Agent as agent
    participant digua
    participant Folder as 報告資料夾
    Agent->>digua: query impact OrderRepository.SaveAsync --report
    digua->>Folder: 讀 head-snapshot.json
    digua-->>Agent: JSON；名稱對到好幾個時結束碼 2，附候選
    Agent->>digua: context --report
    digua->>Folder: 讀 context.json（沒有就回 mode: null）
    Agent->>digua: note add --target --text --report
    digua->>Folder: 讀 head-snapshot.json 找掛點，寫 notes.json（先寫暫存檔再改名）
```

每次查詢都重讀快照、重建圖，不留常駐的狀態。筆記的目標依序認 `table:`、`card:`、頁面或 API 的 route，最後才當 symbol 名稱找（9.56）。

## serve

```mermaid
sequenceDiagram
    participant Browser as 瀏覽器
    participant serve as digua serve
    participant Folder as 報告資料夾
    Browser->>serve: GET /（範本裡的資料換成 __DIGUA_SERVE__）
    Browser->>serve: GET /api/report
    serve->>Folder: 讀 impact.json
    loop 每 2 秒
        Browser->>serve: GET /api/notes
        serve->>Folder: 讀 notes.json（沒有就回 []）
    end
    Browser->>serve: POST /api/context（模式、頁面或 API、選取，停 500 ms 後才送）
    serve->>Folder: 寫 context.json，補上伺服器時間
```

只聽 `127.0.0.1`，一次處理一個連線。Host 不是 `127.0.0.1` 或 `localhost` 的請求回 403；`/api/context` 只收 `application/json`（9.55）。
