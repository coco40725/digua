# 8. 跨切面概念

## JSON Schema 是格式的依據

三層之間只靠 `schemas/` 的格式溝通（第 4 章規則 1）：extractor request、快照、`ViewData`，加上筆記和畫面選取。每一層用自己的語言手寫一份型別，靠 schema 和測試對齊：

- 快照：Rust 有測試確認快照讀得進來、寫回去欄位不遺失；TypeScript extractor 的測試用 ajv 拿 schema 驗證 fixture 的快照。C# 的輸出用 schema 自動驗證尚未實作。
- `ViewData`：Rust 的 `crates/core/src/view/view_data.rs`、`schemas/view-data.schema.json`、viewer 的 `viewer/src/view-data/raw/` 三份。`crates/core/tests/view_schema.rs` 用一個只認 `type`、`required`、`properties`、`additionalProperties`、`items`、`enum`、`const`、`anyOf`、`$ref` 的小驗證器，對測試組出的資料和 `viewer/demo/report.json` 各驗一次；Rust 型別多了欄位、schema 沒跟上，測試就會紅。viewer 那邊靠 `vue-tsc` 和用 demo 資料跑的測試。改格式時三邊要一起改。

`ViewData` 有兩種，用 `kind` 分：`review` 是 `analyze` 寫的 `view-data.json`，`feature` 是 `digua view feature` 寫的 `views/<名稱>.json`。功能子圖用同一份格式，只是節點、邊、卡片和補充資料都篩成子圖的部分，審查單元和系統架構是空的，另外多一個 `feature`。舊報告的 `view-data.json` 沒有 `kind`，讀的時候當成 `review`，所以 `version` 不用換。

`review` 那份是一份檔案裝全部：圖、審查單元、系統架構，加上資料表結構、碰到的欄位、外部呼叫、diff、symbol 說明、原始碼連結這些補充資料。補充資料由 `compose_report_extensions` 組出、`build_view_data` 攤平到最上層；空的集合和沒給的 `source_url` 不輸出，viewer 看到欄位不存在就當成沒有資料。`source_url` 是 `digua analyze --source-url` 原樣傳下去的樣板，viewer 只代換 `{revision}`、`{path}`、`{line}`；`external_calls` 多帶 extractor 給的 `location`。只有一份，是因為 `report.html` 只嵌一份 JSON，agent 查詢也只讀一份（原 9.45）。`version` 跟這版 digua 不同時要重新分析。

## 畫面上的每個節點和線都在 ViewData 裡

這是第 4 章規則 3 在每個地方的意思：

- **analyzer**：圖上可能出現的節點、邊、卡片、每條審查路徑畫哪些邊、卡片在第幾層、誰收在誰底下、系統地圖的 `uses`、架構頁每個入口的路線，都由 core 算好放進 ViewData。走幾層、最多幾條這種上限也定在 core。
- **viewer**：只能挑（深度、只看改動、搜尋）、藏（收合、眼睛）、排版、上色、翻譯。需要上下層或鄰居時，查 ViewData 給的欄位，不從邊一層一層往外找；點一張卡只看它直接相連的那一跳。
- **agent**：`digua query` 從同一份 ViewData 重建查詢用的圖，回答的 symbol 都是 ViewData 的節點。AI 自己不產生節點或線，只寫筆記和挑起點：`digua view feature` 只收起點字串，子圖由 core 的 `build_feature_view` 從 ViewData 算出來，連每個節點離起點幾跳、往上還是往下都算好放進 `feature`，viewer 不用再走圖。
- **`summary.md`**：也從 ViewData 寫出來。

擋法見第 5 章：core 的 `view_review.rs`、`view_query.rs`、`architecture_projection.rs` 測試，viewer 的 `view-data/raw/` 型別切分、dependency-cruiser 和 `graphRules.test.ts`。viewer 想多畫一種關係，先在 core 算出來、加進 schema。

## 斷點與涵蓋範圍

- 報告開頭先寫分析了幾個專案、略過哪些、原因是什麼
- 追不到的呼叫、還原不出來的 SQL 記進 `unresolved`，附原因；報告目前只列總數
- 前端送出的請求有幾個、幾個對不上後端入口；對不上的逐一列在 `<details>` 裡
- 往上追不到任何入口的改動單獨列成一段
- 某個專案 build 失敗，只略過那個專案，其他照常分析
- 功能子圖往上走不到任何入口的起點，列在 `coverage.unreached`；每個方向收滿上限就停，停在哪些節點列在 `coverage.feature.cut_at`，路徑超過上限的條數列在 `omitted_paths`；重新分析之後對不到節點的起點列在 `coverage.feature.unresolved_seeds`。`digua view feature` 的輸出也直接寫 `truncated`，不會悄悄截掉

## 不下結論

報告只列改動和路徑，不寫「安全」「低風險」「可以 merge」。自動擋這類字眼尚未實作，目前靠報告的固定格式。

## 執行 repo 的程式碼

C# extractor 會跑被分析 repo 的 `dotnet build`，等於執行那個 repo 的 MSBuild 設定和 source generator。只對信任的 repo 跑，不要放在帶有高權限憑證的 CI job 裡。TypeScript extractor 只讀檔，不執行 repo 的程式碼，也不跑 `npm install`。

### 終端機面板

`digua serve` 的 `/api/terminal`（9.80）把鍵盤輸入直接寫進使用者的 `claude` 或 shell，誰連得上它，誰就能用使用者的身分在這台機器上執行任何指令。所以這個入口一層一層擋，任何一層不過就回錯誤、不升級：

1. **只聽本機**：伺服器只綁 `127.0.0.1`，別台機器連不進來（9.55）。
2. **Host**：不是 `127.0.0.1` 或 `localhost` 就回 403，擋 DNS rebinding。
3. **Origin**：一定要有，而且要剛好是 `http://127.0.0.1:<port>` 或 `http://localhost:<port>`，`<port>` 是這個 serve 真正在聽的 port；沒有 Origin、別的網站、別的 port、`https`、`null` 都回 403。瀏覽器的 WebSocket 不受同源政策限制，別的網站可以直接對 `ws://127.0.0.1:5310` 開連線，只能靠伺服器自己看 Origin 擋。
4. **token**：`digua serve` 啟動時從 `/dev/urandom` 讀 32 個位元組，轉成 64 個十六進位字元。token 只寫在 `GET /`（和 `/start`）回的 HTML 裡（`<script id="digua-terminal-token" type="text/plain">`），沒有任何 JSON API 給它。升級請求要帶 `?token=`，沒帶或不對都回 403；比對時不提早結束，不會因為前幾個字對了就比較慢。別的網站讀不到這頁 HTML（同源政策，加上 Host 擋住 rebinding），所以就算偽造得了 Origin 也拿不到 token；本機其他程式偽造得了 Origin，但讀這頁一樣要先連上 serve，這一層防的是瀏覽器裡的網站，不是本機上已經能執行程式的人。
5. **握手**：要是 `GET`、`Upgrade: websocket`、`Connection` 含 `upgrade`，不是就回 400；版本不是 13 或沒有金鑰回 426。

token 每次啟動 `digua serve` 都不一樣，伺服器重開之後舊頁面要重新載入才連得上。直接打開 `report.html` 時沒有伺服器，也沒有 token，終端機一律顯示不能用。這幾條拒絕的路都有測試：`terminal_upgrade.rs` 的單元測試一條一條擋，並附一支會通過的對照組；`crates/cli/tests/terminal.rs` 的 `only_the_served_page_with_the_token_may_open_the_terminal` 對真正跑起來的 `digua serve` 再走一次。

落點：`crates/cli/src/terminal_upgrade.rs` 的 `ensure_terminal_upgrade`、`terminal_token.rs` 的 `TerminalToken`、`report.rs` 的 `render_serve_page`、`http_exchange.rs` 的 `is_local_host`、`LOCAL_HOSTS`。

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

Rust 的規則寫在 `.claude/skills/rust-coding/SKILL.md`，C# extractor 的寫在 `.claude/skills/csharp-extractor-coding/SKILL.md`。擋得住的都交給機器，不靠 review：Rust 靠 Cargo、clippy、`cargo xtask lint`；extractor 靠各自的架構測試；viewer 靠 ESLint、dependency-cruiser、vitest 規則測試和 `vue-tsc`（9.33）。各層的相依方向怎麼擋，整理在第 5 章。
