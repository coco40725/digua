# 4. 解決方案策略

## 三層：extractor、analyzer、render

整個專案分成三層，層與層之間只交換兩種 JSON：Snapshot 和 ViewData。AI 跟 render 讀同一份 ViewData。

```mermaid
flowchart TB
    repo[(被分析的 repo)]
    subgraph L1["① extractor：每種語言一支程式（C#、TypeScript）"]
        reader[reader] --> collectors[collectors] --> builder[SnapshotBuilder]
    end
    subgraph L2["② analyzer：crates/core，不分語言、不碰 IO"]
        mergeStep[merge] --> linkStep[link] --> codeGraph[CodeGraph] --> compareStep[compare] --> traceStep[trace]
        traceStep --> views["view builders：review、architecture、feature<br/>novelty 尚未實作"]
    end
    subgraph L3["③ render 和 AI"]
        viewer[viewer：畫圖]
        summaryOut[summary.md：文字]
        ai[AI：digua query、context、note]
    end
    repo --> reader
    builder -->|"Snapshot JSON（共用格式 1）"| mergeStep
    views -->|"ViewData JSON（共用格式 2）"| viewer
    views -->|ViewData| summaryOut
    views -->|ViewData| ai
```

這張圖跟 `docs/plans/2026-12-10-review-goals.md` 的 ASCII 總覽是同一張，照 README 的維護規則改畫成 Mermaid。`cli`（`digua` 執行檔）不在圖上：它只負責抽版本、啟動 extractor、把快照交給 analyzer、把 ViewData 寫檔或交給 viewer，不放任何比對或追蹤的規則。各層裡面有哪些模組、怎麼擋相依方向，見第 5 章。

### 三條規則

1. **層與層之間只透過 `schemas/` 裡的格式溝通。** extractor 不知道 analyzer 怎麼用快照，viewer 不知道 ViewData 怎麼算出來。
2. **相依只能往下。** ① → ② → ③，下游不能回頭碰上游，cli 只負責串接。extractor 內部也一樣：reader → collectors → snapshot。
3. **人和 AI 看同一份 ViewData。** 畫面上每一個節點、每一條線，在 ViewData 裡都找得到。viewer 可以挑、可以藏、可以排版，但不能自己沿著邊走圖，生出新的節點或線（第 8 章）。

### 為什麼這樣分

- **extractor 跟著語言走，analyzer 不管語言。** 讀程式碼要靠各語言自己的編譯器（Roslyn、TypeScript Compiler API），analyzer 只看快照，加一種語言就是多一支 extractor（9.2、9.3、9.21）。
- **analyzer 是純函式。** 同樣兩份快照永遠算出同一份 ViewData，測試不需要檔案、process 或網路。
- **語意都在 analyzer 算好。** 圖上有哪些節點、哪些線、哪些路徑、怎麼分組、走幾層的上限，都算進 ViewData；viewer 只決定怎麼擺、怎麼畫、現在展開到哪。分界的標準：AI 要知道這件事才能跟人講同一張圖，它就是語意，放 analyzer。原本 viewer 在瀏覽器裡自己從入口往下走、整理審查單元、補 class 之間的線，跟 Rust 的往上追、往下追是兩套實作，AI 說的路徑畫面上不一定畫得出來；2026-12-10 起這些都搬進 core。

### 代價

- ViewData 的型別寫三份：Rust（`crates/core/src/view/view_data.rs`）、`schemas/view-data.schema.json`、viewer 的 `viewer/src/view-data/raw/`，改格式時三邊一起改（第 8 章）。
- ViewData 帶 head 的整張圖和每個 symbol 的說明，`view-data.json` 比原本的 `impact.json` 大（11.32）。
- viewer 想多畫一種關係，要先改 core 和 schema，不能只改前端。

## 品質目標怎麼做到

| 品質目標 | 作法 | 代價 |
|---|---|---|
| 不說謊 | 追不到的呼叫記進 `unresolved`；追不到入口的改動單獨列出；報告開頭先寫分析了幾個專案、略過哪些 | 報告比較長，還要讀斷點和略過清單 |
| 只列事實 | 報告只列改動和路徑，不寫結論（自動擋結論字眼尚未實作） | 讀報告的人要自己下判斷 |
| 本機就能跑 | 執行檔不依賴 runtime；分析、查詢都不需要 token 或伺服器 | 沒有自動貼在 MR 上的報告，要有人在本機跑 |
| 人和 AI 看同一件事 | 規則 3；`digua query` 從 ViewData 重建查詢用的圖，不讀快照 | 見上面的代價 |

## 主要流程

| 步驟 | 層 | 做什麼 |
|---|---|---|
| 1 | cli | 算出 merge-base，用 `git archive` 把 base 和 head 抽到暫存目錄 |
| 2 | ① extractor | 兩個版本各跑一次每個有給的 extractor，各自輸出快照 |
| 3 | ② `merge` | 同一個版本的快照合成一份 |
| 4 | ② `link`、`graph` | 把前端送出的請求接到後端入口（9.19），每個版本建一張 `CodeGraph` |
| 5 | ② `compare` | 用 symbol id 配對兩份快照，找出內容有改的 method、函式和元件；從 diff 算出改到的行碰到哪些下游（9.58） |
| 6 | ② `trace` | 從每個改動往上追到入口、往下收集碰到的 SQL 和表（9.35）；替整個 codebase 算出每個頁面打的 API、每個後端入口往下的呼叫樹，挑出被改動碰到的路徑，刪掉的 method 改用 base 的路線（9.51） |
| 7 | ② `view` | 組成一份 `ViewData`：節點、邊、卡片、審查單元與它們的路徑（`review`）、系統架構（`architecture`）和補充資料 |
| 8 | ③ render | `summary` 把 ViewData 寫成 `summary.md`；cli 寫出 `view-data.json`、內嵌同一份資料的 `report.html` 和兩份快照。之後 viewer 和 agent 都只讀 `view-data.json` |

改動是兩份完整快照比出來的，沒有直接解析 diff。這樣只要寫一種 extractor，而且看得到「A 不再呼叫 B」這種結構上的變化。

## extractor 依語言分兩種

- C#：Roslyn extractor 一手包辦呼叫圖、入口、送給資料庫的 SQL，之後再加 DI（9.2）
- TypeScript／JavaScript：用 TypeScript Compiler API 寫的 Node extractor，呼叫圖、元件、頁面入口、對後端的請求一次產出。框架（React、Vue）在同一個 extractor 裡各寫一組入口規則，第一版只有 React（9.21）
- 之後的語言（Python、Go、Kotlin）：呼叫圖用 SCIP 或該語言的編譯器 API，再加一個小的補充 extractor 處理入口和 DB

不管哪種語言，都輸出同一份快照格式，內部也都分成 reader、collectors、snapshot 三塊（第 5 章）。
