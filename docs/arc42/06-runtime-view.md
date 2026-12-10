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
    digua-->>User: summary.md、view-data.json、report.html、兩份快照
```

`analyze` 不需要任何 token。

## query、note、context

```mermaid
sequenceDiagram
    participant Agent as agent
    participant digua
    participant Folder as 報告資料夾
    Agent->>digua: query impact OrderRepository.SaveAsync --report
    digua->>Folder: 讀 view-data.json
    digua-->>Agent: JSON；名稱對到好幾個時結束碼 2，附候選
    Agent->>digua: context --report
    digua->>Folder: 讀 context.json（沒有就回 mode: null）
    Agent->>digua: note add --target --text --report
    digua->>Folder: 讀 view-data.json 找掛點，寫 notes.json（先寫暫存檔再改名）
```

每次查詢都重讀 `view-data.json`，用裡面 head 這邊的節點、程式之間的邊和 SQL 重建查詢用的圖（`build_view_graph_index`），不留常駐的狀態。刪掉的 symbol 和只在 base 才有的邊（`from_base`）不算。`view-data.json` 的 `version` 跟這版 digua 不同時，請使用者重新分析。筆記的目標依序認 `table:`、`card:`、頁面或 API 的 route，最後才當 symbol 名稱找（9.56）。

## serve

```mermaid
sequenceDiagram
    participant Browser as 瀏覽器
    participant serve as digua serve
    participant Folder as 報告資料夾
    Browser->>serve: GET /（範本裡的資料換成 __DIGUA_SERVE__）
    Browser->>serve: GET /api/report
    serve->>Folder: 讀 view-data.json
    loop 每 2 秒
        Browser->>serve: GET /api/notes
        serve->>Folder: 讀 notes.json（沒有就回 []）
    end
    Browser->>serve: POST /api/context（模式、頁面或 API、選取，停 500 ms 後才送）
    serve->>Folder: 寫 context.json，補上伺服器時間
```

只聽 `127.0.0.1`，一次處理一個連線。Host 不是 `127.0.0.1` 或 `localhost` 的請求回 403；`/api/context` 只收 `application/json`（9.55）。

## serve 的起始頁（沒給 `--report`）

```mermaid
sequenceDiagram
    participant Browser as 瀏覽器
    participant serve as digua serve
    participant Git as git
    participant Forge as gh 或 glab
    participant Job as 分析執行緒
    participant Cache as 快取資料夾
    Browser->>serve: GET / 或 /start
    Browser->>serve: GET /api/session
    serve-->>Browser: start_page: true，還沒開報告時 report 是 null，畫面顯示起始頁
    Browser->>serve: GET /api/projects
    serve-->>Browser: projects.json 記的 repo，與找到的 extractor、dotnet、node
    Browser->>serve: POST /api/reports（選中的 repo）
    serve->>Cache: 這個 repo 的報告資料夾裡，有 source.json 和 view-data.json 的
    serve-->>Browser: 最近 8 份報告的資料夾名稱、標題、是不是只看架構、時間
    opt 點最近開過的報告
        Browser->>serve: POST /api/reports/open（repo、資料夾名稱）
        serve->>serve: 名稱要是剛才列得出來的那幾個，改服務這份報告
    end
    opt 加入新的 repo
        loop 點進一層資料夾，直到看到 repo
            Browser->>serve: POST /api/folders（path，第一次是 null，從家目錄開始）
            serve-->>Browser: 這一層、上一層、底下沒藏起來的子資料夾，有 .git 的標成 repo
        end
        Browser->>serve: POST /api/projects
        serve->>Git: rev-parse --show-toplevel
        opt git 因為擁有者不同拒絕讀它
            serve-->>Browser: 409，要信任的 repo 根目錄
            Browser->>serve: 使用者按「信任並加入」後 POST /api/trusted-repositories
            serve->>Git: config --global --add safe.directory
        end
        serve->>serve: 根目錄排到 projects.json 最前面，最多留 12 個
    end
    opt 貼 MR 連結
        Browser->>serve: POST /api/merge-request-link
        serve->>Git: 每個記住的專案的 origin，找出跟連結同一個 repo 的
        serve->>Forge: gh pr view 或 glab mr view，查標題和目標 branch（沒裝就跳過）
        serve-->>Browser: repo、MR 編號、origin 上的 ref、本機的 ref、base 或沒查到的原因
    end
    Browser->>serve: POST /api/changes
    serve->>Git: origin 的網址、origin 和本機的 branch、origin/HEAD
    serve->>Forge: gh pr list 或 glab mr list，等它跑完
    serve-->>Browser: MR 清單、branch、預設的 base、列 MR 的結果（listed、missing、failed、unsupported）
    Browser->>serve: POST /api/analysis（repo、base、head、MR 編號、標題；只看架構時 base 和 head 是同一個 branch，帶 architecture_only）
    serve->>Job: 開一條執行緒，狀態改成 running（fetch）
    serve-->>Browser: 202；已經有一個在跑就回 409
    Job->>Git: git fetch origin 兩個 origin/ 開頭的 branch
    opt 貼連結的 MR
        Job->>Git: git fetch origin +refs/merge-requests/N/head:refs/digua/merge-requests/N/head
    end
    Job->>Git: head 的 commit、跟 base 的 merge-base
    opt merge-base 就是 head（MR 已經合併）
        Job->>Git: rev-list --ancestry-path --merges 找出把 head 合進 base 的 merge commit，改用它的第一個 parent 算 merge-base
    end
    alt source.json 記的兩個 commit 跟這次一樣
        Job->>Cache: 直接用舊的報告
    else 沒有舊報告，或有新的 commit
        Job->>Cache: 刪掉 source.json，跑 run_analyze 寫報告，最後寫 source.json
    end
    Job->>serve: finished，伺服器改服務這份報告
    loop 每秒，直到不是 running
        Browser->>serve: GET /api/analysis
        serve-->>Browser: state、stage，失敗時附 message
    end
    Browser->>serve: 轉到 /，畫面換成 viewer
    Browser->>serve: GET /api/report、/api/notes、POST /api/context，都對到這份報告
    Browser->>serve: 按「換一個 MR」回到 GET /start
```

起始頁和 viewer 是同一個伺服器、同一份範本：`/api/session` 回 `start_page: true` 時，路徑是 `/start` 或還沒開報告就顯示起始頁，否則顯示 viewer。接請求的部分照 9.55 維持單執行緒，所以列 MR 時伺服器要等 gh、glab 跑完才回其他請求；多開的只有分析那一條執行緒，它跟伺服器共用一份狀態（目前的分析、開著的報告），每換一步就更新 stage：`fetch`、`resolve`、`extract_base`、`extract_head`、`compose`。還沒開報告時，報告的 API 回 409。

origin 主機名稱含 `github` 就用 gh，含 `gitlab` 就用 glab，都不是就不列 MR（`unsupported`）。base 預設是 `origin/HEAD` 指的 branch，沒設的話依序找 `origin/main`、`origin/master`、`main`、`master`。報告放在快取資料夾的 `reports/<repo 名稱>-<路徑雜湊>/<mr-編號 或 branch-名稱>/`，只有 `view-data.json` 和 `source.json` 都在、兩個 commit 都沒變才直接重用；改版前留下來、只有 `impact.json` 的舊資料夾會重新分析，也不會列在最近的報告裡。為什麼這樣設計，以及 fork 的 PR、一次只跑一個分析這些限制，見 9.65。
