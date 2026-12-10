# 8. 跨切面概念

## JSON Schema 是格式的依據

快照、extractor request 和 `ViewData` 的格式定義在 `schemas/`。`ViewData`（`schemas/view-data.schema.json`）由 `crates/core/tests/view_schema.rs` 用一個只認 `type`、`required`、`properties`、`additionalProperties`、`items`、`enum`、`const`、`anyOf`、`$ref` 的小驗證器，對測試組出的資料和 `viewer/demo/report.json` 各驗一次；Rust 型別多了欄位、schema 沒跟上，測試就會紅。Rust、C#、TypeScript 的型別各自手寫：Rust 有測試確認快照讀得進來、寫回去欄位不遺失；TypeScript extractor 的測試用 ajv 拿 schema 驗證 fixture 的快照。C# 的輸出用 schema 自動驗證尚未實作。

## 斷點與涵蓋範圍

- 報告開頭先寫分析了幾個專案、略過哪些、原因是什麼
- 追不到的呼叫、還原不出來的 SQL 記進 `unresolved`，附原因；報告目前只列總數
- 前端送出的請求有幾個、幾個對不上後端入口；對不上的逐一列在 `<details>` 裡
- 往上追不到任何入口的改動單獨列成一段
- 某個專案 build 失敗，只略過那個專案，其他照常分析

## 不下結論

報告只列改動和路徑，不寫「安全」「低風險」「可以 merge」。自動擋這類字眼尚未實作，目前靠報告的固定格式。

## 執行 repo 的程式碼

C# extractor 會跑被分析 repo 的 `dotnet build`，等於執行那個 repo 的 MSBuild 設定和 source generator。只對信任的 repo 跑，不要放在帶有高權限憑證的 CI job 裡。TypeScript extractor 只讀檔，不執行 repo 的程式碼，也不跑 `npm install`。

## 圖上的線

系統架構頁、局部圖、MR 頁的線都照同一套規則畫，前端後端一樣：

1. **方向**：A 用到 B，就畫 A → B。只畫直接用到的那一層，不跳層。
2. **資源接在寫出它身分的地方**：資料表、後端 API、外部服務，接在程式裡寫出它名字或對應關係的那一層，不是持有連線的那一層。EF Core 的實體和資料表在 DbContext 的 DbSet 對應，所以表接在 DbSet（`ImsDbContext.FormCells → form_instance_value`）；直接寫 SQL 字串的方法，表名在它自己身上，就接它自己。前端的網址、GraphQL 欄位名寫在哪個函式或文件常數，請求就接在哪；`fetch`、共用的 `gql()` 這種送出函式不當成中繼站，不然所有 API 都會掛在同一個函式上。
3. **動作標在使用的那條線上**：呼叫、讀、寫標在 A → B；B 之後那段是 B 自己的關係（例如 DbSet 對應到資料表）。
4. **樣式分關係種類，顏色只分追蹤方向**：呼叫、渲染、實作、引用、讀、寫、對應各用不同的線條樣式；顏色只表示追蹤中的下游（藍）和上游（紫）。

| 情況 | 畫法 |
|---|---|
| 方法呼叫方法、元件用 hook、hook 呼叫函式 | `A ─呼叫→ B` |
| 父元件畫出子元件、route 畫出頁面 | `A ─渲染→ B` |
| 透過介面呼叫 | `呼叫者 ─呼叫→ 介面方法 ─實作→ 實作方法` |
| 用到一個值（常數、GraphQL 文件常數、設定物件） | `A ─引用→ B` |
| EF Core 查表 | `方法 ─讀／寫→ DbContext.DbSet ─對應→ 資料表` |
| 直接寫 SQL 字串 | `方法 ─讀／寫→ 資料表` |
| 前端打後端 | `請求（文件常數或傳網址的函式）─請求→ 後端入口` |
| 打外部服務 | `寫出網址或 SDK 呼叫的方法 → 外部服務` |

MR 報告的「改動碰到哪些表、哪些欄位」照舊算在寫查詢的方法上；第 2 條只決定圖怎麼畫，不改影響範圍怎麼算。

線的樣式定在 `viewer/src/layout/edge-style.ts` 的 `EDGE_LINES`，畫布和圖例都讀這一張表：呼叫是實線、引用值是點劃線、前端打後端是較粗的實線、渲染是長虛線、實作和覆寫是點線、讀取是虛線、寫入是粗實線、`DbSet` 對應資料表是細點線。

前端的「引用」：引用到 GraphQL 文件常數，或初始值不是函式的模組常數（`const FORMS = ...`），又沒有呼叫它，記成 `references`；函式被當成 callback 傳出去（`ids.map(formatOrder)`），之後會被執行，仍然是 `calls`。追蹤影響時 `references` 跟 `calls` 一樣往下走，只是畫法不同。C# 讀常數、欄位目前不記邊（11.36），所以後端沒有引用線。

## 寫法規則交給機器擋

規則寫在 `.claude/skills/rust-coding/SKILL.md`。擋得住的都交給 Cargo、clippy、`cargo xtask lint`，不靠 review。
