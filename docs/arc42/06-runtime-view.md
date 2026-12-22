# 6. 執行時期視圖

資料只往一個方向走：被分析的 repo → Snapshot → ViewData → viewer、`summary.md`、agent。`analyze` 跑完前兩段，之後的 viewer 和 agent 都只讀報告資料夾裡的 `view-data.json`，不會回頭讀快照或重跑分析。

## analyze：repo → Snapshot → ViewData

```mermaid
sequenceDiagram
    participant User as 使用者或 agent
    participant cli as cli（digua）
    participant Git as git
    participant Ext as ① extractor（C#、TypeScript）
    participant Core as ② analyzer（digua-core）
    participant Folder as 報告資料夾
    User->>cli: analyze --repo --base --head --csharp-extractor --typescript-extractor --out
    cli->>Git: merge-base，再用 git archive 抽出兩個版本
    loop 每個有給的 extractor，base 和 head 各一次
        cli->>Ext: ExtractorRequest（stdin）
        Ext->>Ext: reader 讀專案，collectors 收集，SnapshotBuilder 組快照
        Ext-->>cli: Snapshot（stdout）
    end
    cli->>Git: 整個 repo 的 diff；另外讀 schema dump、migration
    cli->>Core: 兩份 Snapshot 和補充資料
    Core->>Core: merge，link，CodeGraph，compare，trace
    Core->>Core: view：組出 ViewData；summary：ViewData 寫成文字
    Core-->>cli: ViewData、summary.md 的內容
    cli->>Folder: view-data.json、summary.md、report.html（內嵌壓縮的 ViewData）、兩份快照
    cli-->>User: summary.md 的路徑
```

`analyze` 不需要任何 token。cli 只負責讀檔、跑 git、跑 extractor、寫檔，中間的計算全部在 core。

邊界規則由 TypeScript extractor 在讀前端專案時一起讀（9.127），跟著快照的 `boundary_configs` 進 core；core 把每一對檔案的判斷彙整到相依地圖的線上，cli 不另外讀設定檔。

## ViewData → agent：query、note、context

```mermaid
sequenceDiagram
    participant Agent as agent
    participant cli as cli（digua）
    participant Core as core 的 query
    participant Folder as 報告資料夾
    Agent->>cli: query impact OrderRepository.SaveAsync --report
    cli->>Folder: 讀 view-data.json
    cli->>Core: ViewData
    Core->>Core: build_view_graph_index 重建查詢用的 CodeGraph，再回答
    Core-->>cli: 答案
    cli-->>Agent: JSON；名稱對到好幾個時結束碼 2，附候選
    Agent->>cli: context --report
    cli->>Folder: 讀 context.json（沒有就回 mode: null）
    Agent->>cli: note add --target --text --report
    cli->>Folder: 讀 view-data.json，由 core 找掛點，寫 notes.json（先寫暫存檔再改名）
```

每次查詢都重讀 `view-data.json`，用裡面 head 這邊的節點、程式之間的邊和 SQL 重建查詢用的圖（`build_view_graph_index`），不留常駐的狀態。刪掉的 symbol 和只在 base 才有的邊（`from_base`）不算。`view-data.json` 的 `version` 跟這版 digua 不同時，請使用者重新分析。筆記的目標依序認 `table:`、`card:`、頁面或 API 的 route，最後才當 symbol 名稱找（9.56）。

`digua query deps [<單元>]` 不重建圖，直接交出 `architecture.dependencies` 裡的一層：沒給單元是最上層，給了就找 id 或名稱一樣的單元（名稱對到好幾個時結束碼 2，附候選；對到類別時結束碼 1，請 agent 改用 `query symbol`）。回答裡有這層的單元與建議的列、線另一端的單元和外部群組、這層所有的線（`edges`）、每條線的引用數與關係種類、循環、違反邊界規則的線、沒畫進來的測試和根目錄檔案數，以及邊界規則（`boundary_rules`）和規則設定檔讀得怎樣（`boundary_configs`），跟畫面要畫的是同一份（9.87）。

查詢用的圖跟 analyzer 追蹤用的是同一種 `CodeGraph`、同一套往上往下的函式，所以 agent 說「這條路徑會經過 X」，viewer 畫得出同一條（第 8 章）。

## ViewData → 焦點：query search、focus

使用者在對話裡說「我想看報表相關的架構」。agent 先找起點，再請 digua 算出要看哪些卡；AI 只決定起點和想直接看的卡，走到哪裡由 core 算，線由畫面照 ViewData 畫。

```mermaid
sequenceDiagram
    participant Agent as agent
    participant cli as cli（digua）
    participant Core as core（query、view/feature）
    participant Folder as 報告資料夾
    opt 還沒有只看架構的報告
        Agent->>cli: analyze --base <branch> --head <branch> --out
    end
    Agent->>cli: query search report --report
    cli->>Folder: 讀 view-data.json
    cli->>Core: list_seed_candidates
    Core-->>Agent: symbol、入口的 route、table:<表名>、card:<卡片>，每類最多 20 個加總數
    Agent->>cli: focus --seed … --show … --expand … --select … --name reporting --report
    cli->>Folder: 讀 view-data.json
    cli->>Core: 每個目標照筆記目標的規則對到節點（resolve_focus_target）
    alt 有一個目標對不到
        cli-->>Agent: 結束碼 1，stderr 寫是哪一個，什麼都不寫
    else 有一個目標對到好幾個 symbol
        cli-->>Agent: 結束碼 2，附那個目標、用途和候選，什麼都不寫
    else 全部對到
        cli->>Core: build_focus（起點交給 walk_feature_subgraph）
        Core-->>cli: Focus：卡片 key、節點 id、選取、沒對到的、被截掉的
        cli->>Folder: 寫 focus.json（先寫暫存檔再改名）
        cli-->>Agent: 卡、成員、選取的數量，沒對到的、走不到入口的、有沒有被截掉
    end
    Agent->>cli: focus --clear --report
    cli->>Folder: 刪掉 focus.json
```

`walk_feature_subgraph` 對每個起點各走兩次：往下沿著每種邊走，走到資料表、`DbSet`、外部服務；往上沿著反方向走，走到入口就停，經過後端入口時只沿著前端的 `requests` 邊繼續走到頁面，起點本身是入口時照樣往上（跟 `trace` 的往上追同一條規則，9.79）。每個方向最多收 300 個起點以外的節點（`FEATURE_NODE_LIMIT`），收滿時停下的節點寫進 `cut_at`，往上走不到任何入口的起點寫進 `unreached`。

`build_focus` 把結果換成 `focus.json` 的幾個清單：起點走到的節點和 `--expand` 的節點是 `members`；它們所在的卡、`--show` 的卡、選取的卡是 `cards`；`--select` 給了就選它們，沒給就選起點，`card:` 目標選整張卡，其他目標選卡上那個成員。agent 給的目標字串原樣存在 `request`。

焦點只有一份。`digua analyze` 寫報告時（起始頁的分析也是走這一段），寫完 `view-data.json` 會用 `request` 裡的字串重新對一次、重新算一次，`created_at` 換成這次的時間，畫面的輪詢就會看到它變了。新的 head 已經對不到、或對到好幾個 symbol 的目標不會被丟掉：它留在 `request` 裡，寫進 `unresolved`（附它原本是起點、顯示、展開還是選取），下次重新分析還會再對一次。讀不進來或寫不出去時，只在 stderr 說焦點沒重算，不讓整個分析失敗。

焦點跟 MR 無關，讀的是報告資料夾裡那份 `view-data.json` 的 head。最適合的是只看架構的報告：`digua analyze` 的 `--base` 和 `--head` 給同一個 branch，就只跑一次 extractor、不做比對，跟起始頁的「只看架構」一樣（9.71）。

## ViewData → viewer：serve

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
        Browser->>serve: GET /api/focus
        serve->>Folder: 讀 focus.json（沒有就回 null）
    end
    Browser->>serve: POST /api/context（模式、頁面或 API、選取、正在顯示的聚焦，停 500 ms 後才送）
    serve->>Folder: 寫 context.json，補上伺服器時間
```

只聽 `127.0.0.1`。每條連線在自己的執行緒讀請求，讀完才排隊給主執行緒，一次處理一個（終端機的 WebSocket 例外，見下一節）；開著卻還沒送資料的連線不會擋住別的（9.55）。Host 不是 `127.0.0.1` 或 `localhost` 的請求回 403；`/api/context` 只收 `application/json`（9.55）。`/api/focus` 的路徑是寫死的，讀不到報告資料夾裡別的檔案。畫面要知道 agent 剛寫了焦點，跟筆記一樣靠每 2 秒輪詢，內容跟上次不同才重新解碼（11.42）。

瀏覽器拿到 ViewData 之後，viewer 由 `view-data` 解碼、轉成畫面用的型別，`filter` 照現成欄位挑出要顯示的卡片和線，`layout` 交給 ELK 排版（在 Web Worker 裡跑），最後由 Vue 元件畫出來。這一路不會從邊再走出新的節點或線（第 5 章的 viewer 擋法）。agent 的焦點也走 `filter`：`buildAgentFocusPlan` 把 `focus.json` 的卡片 key 和節點 id 查表換成系統架構局部圖的起點、要整張展開的卡和要放的卡與列，`buildFocusStructure` 只放這些、只畫它們之間的 `uses`，不從邊往外找。`useServeBridge` 讀到新的焦點就交給 `useAgentRestriction`，切到系統架構、換掉局部圖的起點、套上限制（9.82）。畫面停在哪裡（模式、相依地圖的層和標出的卡、局部圖的起點、agent 聚焦、資料表結構圖）寫進網址的 hash，值都換成數字，再帶一個這份報告的記號（`report`），記號對不上就落到最上層；每換一處推一筆瀏覽器歷史，上一頁、下一頁一次退一層（9.92、9.94）。選取清單、筆記、搜尋要「定位」一張卡時，照 ViewData 的 `parent` 和 `service_groups` 查出它在相依地圖的哪一層，換到那一層再把卡標出來，不從邊往外找（9.94）。直接打開 `report.html` 時沒有伺服器，資料改從頁面裡內嵌的那份 ViewData 解開（9.47），筆記、選取和焦點都沒有。

## 終端機面板：serve 的 WebSocket

```mermaid
sequenceDiagram
    participant Browser as 瀏覽器
    participant Main as serve 主執行緒
    participant Conn as 連線執行緒
    participant Session as TerminalSession
    participant Reader as 輸出執行緒
    participant PTY as PTY 裡的 claude 或 shell
    Browser->>Main: GET /，頁面裡有 digua-terminal-token
    Browser->>Main: GET /api/terminal?token=…（Origin、Upgrade: websocket）
    Main->>Main: 檢查 Host、Origin、token、握手（第 8 章）
    alt 有一項不過
        Main-->>Browser: 403、400 或 426，關掉連線
    else 都過
        Main-->>Browser: 101 Switching Protocols
        Main->>Conn: 把 socket 交出去，回頭接下一個請求
        Conn->>Session: attach
        opt 第一次接上
            Session->>PTY: 在 repo 或啟動目錄開 PTY、啟動程式
            Session->>Reader: 開一條執行緒讀 PTY
        end
        Conn-->>Browser: attached（指令、目錄、結束狀態）
        Conn-->>Browser: 二進位：最近 256 KiB 的重播
        loop 每 10 ms 輪流
            Browser->>Conn: input、resize、restart
            Conn->>Session: 寫進 PTY、改大小、重新啟動
            Reader->>Session: 新的輸出，存進重播、發給每個接上的連線
            Conn-->>Browser: 二進位輸出、started、exited
        end
    end
```

一般請求還是照 9.55 在主執行緒一個一個處理，終端機的連線各自一條執行緒，所以終端機開著時畫面照常能讀報告、送選取。工作階段整個 serve 只有一個：關掉分頁、重新整理只斷掉連線執行緒，程式照跑，重新接上會先收到重播。程式結束時，輸出執行緒讀到 PTY 關閉，等程式結束拿到結束碼，送 `exited` 給每個接上的連線；工作階段停在這裡，等畫面送 `restart`。直接打開 `report.html` 時頁面裡沒有 token，畫面不會去連。訊息格式和這些選擇的理由見 9.80。

## ViewData → `summary.md`

`analyze` 的最後一步由 core 的 `render_summary` 把 ViewData 寫成文字，語言照終端機的 locale（9.78）。它跟 viewer 讀同一份 ViewData，不另外讀快照或 analyzer 中間的資料。

## serve 的起始頁（沒給 `--report`）

```mermaid
sequenceDiagram
    participant Browser as 瀏覽器
    participant serve as digua serve
    participant Git as git
    participant Forge as gh 或 glab
    participant Job as 分析執行緒
    participant Check as 比對 origin 的執行緒
    participant Cache as 快取資料夾
    Browser->>serve: GET / 或 /start
    Browser->>serve: GET /api/session
    serve-->>Browser: start_page: true，還沒開報告時 report 是 null，畫面顯示起始頁
    Browser->>serve: GET /api/projects
    serve-->>Browser: projects.json 記的 repo，與找到的 extractor、dotnet、node
    Browser->>serve: POST /api/reports（選中的 repo）
    serve->>Cache: 這個 repo 的報告資料夾裡，有 source.json 和 view-data.json 的
    serve-->>Browser: 最近 8 份報告的資料夾名稱、標題、是不是只看架構、時間、是不是舊版 digua 做的、重新分析要送的內容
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
    Browser->>serve: POST /api/analysis（repo、base、head、MR 編號、標題；只看架構時 base 和 head 是同一個 branch，帶 architecture_only；重新分析時帶 force）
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
    alt 沒帶 force，source.json 記的兩個 commit 和 analyzer 指紋都跟這次一樣
        Job->>Cache: 直接用舊的報告
    else 沒有舊報告、有新的 commit、換了 digua 或 extractor，或帶了 force
        Job->>Cache: 跑 run_analyze，要寫報告之前才刪掉舊的 source.json，寫完報告再寫新的 source.json（兩個 commit、這次的 branch 與 MR、digua 版本、analyzer 指紋）
    end
    Job->>serve: finished，伺服器改服務這份報告
    loop 每秒，直到不是 running
        Browser->>serve: GET /api/analysis
        serve-->>Browser: state、stage、canceling，失敗時附 message
    end
    opt 按「取消分析」（狀態列上是「取消」）
        Browser->>serve: POST /api/analysis/cancel
        serve->>Job: 標成取消，停掉正在跑的 git 或 extractor，連同它開的子程式
        serve-->>Browser: 目前的狀態；還沒停完是 running 加 canceling: true
        Job->>serve: 停下來之後狀態改成 canceled，原本開著的報告不變（9.147）
    end
    Browser->>serve: 轉到 /，畫面換成 viewer
    Browser->>serve: GET /api/report、/api/notes、POST /api/context，都對到這份報告
    loop 打開時、視窗拿回焦點時（最多 10 秒一次），之後照間隔，最慢一分鐘問一次
        Browser->>serve: POST /api/freshness
        opt 離上次檢查超過 --freshness-interval（預設 300 秒；上次失敗就提早，15 秒起每次加倍），沒有分析在跑
            serve->>Check: 開一條執行緒，checking 改成 true
            Check->>Git: git fetch origin 報告的 branch；貼連結的 MR 另抓 MR 的 ref
            Check->>Git: 重算 head 和 merge-base，跟 source.json 記的比，不同就數多了幾個 commit
            Check->>serve: fresh、behind（哪個 branch、幾個）或 unknown（git 的訊息）
        end
        serve-->>Browser: state、checking、branch、new_commits、checked_at、error、failures、retry_in_seconds、outdated、rerun
    end
    opt 按狀態列或最近的報告上的「重新分析」
        Browser->>serve: POST /api/analysis（rerun 的內容，force: true），等它跑完重新載入
    end
    Browser->>serve: 按「回起始頁」回到 GET /start
```

起始頁和 viewer 是同一個伺服器、同一份範本：`/api/session` 回 `start_page: true` 時，路徑是 `/start` 或還沒開報告就顯示起始頁，否則顯示 viewer；開著的報告會一起帶標題、專案名和比的兩個 branch（9.116）。接請求的部分照 9.55 維持單執行緒，所以列 MR 時伺服器要等 gh、glab 跑完才回其他請求；多開的只有分析那一條執行緒，它跟伺服器共用一份狀態（目前的分析、開著的報告），每換一步就更新 stage：`fetch`、`resolve`、`extract_base`、`extract_head`、`compose`。讀程式的兩步另外帶 `steps` 和 `step`：`steps` 是這次讀一個版本要做的子步驟，先 `export`（從 git 匯出這個版本的檔案），再依序是這次會跑的 extractor（`csharp`、`typescript`，repo 用不到的不列）；`step` 是正在做的那一個。起始頁把子步驟縮排列在正在跑的那一步底下（`analyze_arguments.rs` 的 `extract_revision`、`analysis_progress.rs` 的 `AnalysisProgress`；`viewer/src/start/start-page.ts` 的 `listExtractSteps`）。C# extractor 會先 build 專案，拆開列才看得出時間花在哪：讀 IMS 的系統架構時，匯出約 1 秒，C# extractor 約 5 分鐘。還沒開報告時，報告的 API 回 409。

報告開著的時候，畫面會請伺服器在背景跟 origin 比對（9.93）。比對跟分析一樣在另一條執行緒跑，接請求的主執行緒只看狀態、決定要不要開執行緒，不等 git。兩條執行緒的 `git fetch` 共用一把鎖，不會同時寫同一個 repo 的 ref。fetch 只更新 `origin/` 開頭的 remote-tracking ref 和 digua 自己的 `refs/digua/`，跟分析時一樣，不動使用者的工作目錄、本機 branch 和設定。換了一份報告（包括重新分析完），比對的結果就清掉；之前還在跑的那次比完也不會寫回來。比對失敗時，下一次提早到 15 秒後，連續失敗就每次加倍，最多等到原本的間隔；畫面照伺服器給的 `retry_in_seconds` 再問。`digua serve --report` 打開的報告，只要 `source.json` 記了 repo 和 branch，也走同一段比對，只是沒有「重新分析」。

origin 主機名稱含 `github` 就用 gh，含 `gitlab` 就用 glab，都不是就不列 MR（`unsupported`）。base 預設是 `origin/HEAD` 指的 branch，沒設的話依序找 `origin/main`、`origin/master`、`main`、`master`。報告放在快取資料夾的 `reports/<repo 名稱>-<路徑雜湊>/<mr-編號 或 branch-名稱>/`，只有 `view-data.json` 和 `source.json` 都在、兩個 commit 都沒變、做它的 digua 和 extractor 也一樣（9.93 的 `analyzer_fingerprint`）才直接重用；改版前留下來、只有 `impact.json` 的舊資料夾會重新分析，也不會列在最近的報告裡。為什麼這樣設計，以及 fork 的 PR、一次只跑一個分析這些限制，見 9.65。
