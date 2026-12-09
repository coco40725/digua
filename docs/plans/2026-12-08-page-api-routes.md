> 2026-12-09：已過時。這份停在 CI 轉向之前，後續由 `2026-12-08-agent-cli.md` 和 `2026-12-09-handoff.md` 取代（見交接筆記第 7 項）。

# 頁面與 API 路線 實作計畫

> **執行指示：** 使用 executing-plans 技能逐任務執行此計畫。

**目標：** 先算出整個 codebase「每一頁打了哪些 API、每支 API 一路走到哪些表」，MR 頁只列出這次改動碰到的頁面與路徑，一支 API 一條路徑，畫面用 ELK 排、線不跑出區塊框。

**架構：** Rust 的 `impact` 模組在 head（和 base）的 `TracedGraph` 上，替每個頁面入口算出它的 API 路線（前端子圖 + 後端呼叫樹 + 資料表），再拿改動的 method 去比對，挑出被碰到的路徑寫進 `impact.json`。viewer 依這份資料組出頁面單位與 API／排程單位，畫布改成路徑子圖，依深度收起，交給 ELK 排版。系統架構頁改成純 codebase 地圖，不標 MR。

**技術棧：** Rust（`digua-core`、`insta`、`proptest`）、Vue 3 + Vue Flow、elkjs、vitest

---

## 已經和使用者確定的決定

| 題目 | 決定 |
|---|---|
| 路徑的單位 | 一支 API 一條路徑：頁面 → 前端元件、hook → 發請求的函式 → 後端入口 → 後端呼叫樹 → 資料表 |
| 怎樣算「被 MR 碰到」 | 改動的 **method** 落在路線上（前端段或後端段都算），不是看檔案 |
| 只在畫面元件、沒落在任何 API 路線上的改動 | 每頁多一條「畫面（不打 API）」路徑，畫出頁面到那個元件的元件鏈 |
| 沒有頁面呼叫的後端入口（排程、`Main`、只給外部打的 API） | 保留「API／排程」分頁，一個入口一條路徑，一樣畫到資料表 |
| 系統架構頁 | 整個 codebase 的地圖，**完全不標** MR 的改動 |
| 線與區塊框 | 區塊框依內容撐大，線在框內繞，不跑出框外 |
| 深度收起 | 沿用 9.34 的規則：每區從入口算層數，預設第 1 層，外殼自動展開 |

## 名詞

- **頁面路線（page route）**：一個前端頁面入口和它打的所有 API。
- **API 路徑（api path）**：頁面路線裡的一支 API。前端段是「從頁面走得到、而且走得到發請求那個 symbol」的所有節點；後端段是那支 API 的後端呼叫樹。
- **畫面路徑（screen path）**：頁面走得到、但不在任何 API 路徑前端段上的改動，從頁面到改動的最短元件鏈。
- **入口路徑（entry path）**：沒有任何頁面呼叫的後端入口，它自己的後端呼叫樹。
- **後端呼叫樹（backend tree）**：從後端入口往下走 `calls`／`implements`／`overrides`，到送出 SQL 的 symbol 再接到資料表；同一個入口只算一次，所有頁面共用。

---

## 階段 A：Rust 算路線

所有新型別放在 `crates/core/src/impact/` 底下，一檔一型別；函式放在 `crates/core/src/impact.rs` 新增的子模組 `route_trace`。`impact` 已在 `xtask/src/module_layers.rs` 登記，子模組不用另外登記。

### 任務 1：前端段 — 頁面打了哪些 API

**檔案：**
- 建立：`crates/core/src/impact/api_path.rs`、`crates/core/src/impact/page_route.rs`、`crates/core/src/impact/route_trace.rs`
- 修改：`crates/core/src/impact.rs`（加 `mod`、`pub use`）
- 測試：`crates/core/tests/page_routes.rs`

**步驟 1：型別**

```rust
/// 頁面打的一支 API：前端段的節點與邊，接到哪個後端入口。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ApiPath {
    pub entry_id: String,
    pub route: String,
    pub request_ids: Vec<String>,
    pub frontend_edges: Vec<GraphEdge>,
}

/// 一個前端頁面入口與它打的所有 API。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct PageRoute {
    pub page_id: String,
    pub route: String,
    pub api_paths: Vec<ApiPath>,
}
```

**步驟 2：演算法（`route_trace::trace_page_routes(graph: &TracedGraph) -> Vec<PageRoute>`）**

1. 對每個 `EntrypointKind::Page` 入口 P，沿 `callees` 往下 BFS，只走前端節點（id 以 `ts:` 開頭），得到 `reachable_from_page` 和 BFS 走過的邊。
2. 走到的邊裡，`kind == Requests` 的 `(s, E)`：s 是發請求的前端 symbol，E 是後端入口。依 E 分組。
3. 每支 API E：從它的 `request_ids` 沿 `callers` 往回走，只留在 `reachable_from_page` 裡的節點，得到前端段節點集合；前端段的邊 = 第 1 步的邊裡兩端都在集合內的那些。
4. `route` 取 E 的 `entrypoint.route`；`api_paths` 依 route 排序，結果要穩定。

**步驟 3：測試（先寫、先紅）**

fixture 用程式組一份小 `Snapshot`（同 `crates/core/tests/` 現有測試的寫法）：

```
page:/orders → OrdersPage → OrderTable → useOrders → ORDERS_QUERY ─requests→ Query.orders
                         └→ Toolbar → useExport → EXPORT_MUTATION ─requests→ Mutation.export
                         └→ Footer（不打 API）
```

- `page_route_lists_one_api_path_per_backend_entry`：`/orders` 有兩條，route 是 `Mutation.export`、`Query.orders`。
- `api_path_frontend_part_holds_only_nodes_leading_to_its_request`：`Query.orders` 的前端段有 `OrderTable`、`useOrders`，沒有 `Toolbar`、`Footer`。
- 對照組 `component_reached_by_two_branches_is_on_both_api_paths`：兩支 API 共用的 hook 在兩條路徑上都有。

執行：`cargo test -p digua-core --test page_routes`，預期先紅、實作後綠。把第 3 步改成只取最短鏈，確認對照組會紅。

**步驟 4：提交**

```bash
git add crates/core/src/impact crates/core/src/impact.rs crates/core/tests/page_routes.rs
git commit -m "feat(core): trace which APIs each page calls"
```

### 任務 2：後端呼叫樹，所有頁面共用

**檔案：**
- 建立：`crates/core/src/impact/backend_tree.rs`
- 修改：`crates/core/src/impact/route_trace.rs`
- 測試：`crates/core/tests/page_routes.rs`

**步驟 1：型別與演算法**

```rust
/// 一個後端入口往下的呼叫樹，走到資料表為止；超過上限時 `truncated` 為 true。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct BackendTree {
    pub entry_id: String,
    pub edges: Vec<GraphEdge>,
    pub tables: Vec<TableImpact>,
    pub truncated: bool,
}
```

`trace_backend_tree(entry_id, graph)`：從 E 沿 `callees` BFS，只走後端節點；有 SQL 的 symbol 用 `parse_table_accesses` 接上 `table:<名稱>` 的 `reads`／`writes` 邊；外部呼叫照 `ImpactGraph` 現有作法接 `external:` 節點。節點數上限 `MAX_TREE_SYMBOLS = 400`，超過就停並標 `truncated`。同一個入口只算一次（`BTreeMap<entry_id, BackendTree>`）。

**步驟 2：測試**

- `backend_tree_reaches_the_tables_its_sql_touches`：`Query.orders → OrderService → OrderRepository`（SQL `SELECT * FROM orders`）→ 樹裡有 `table:orders` 的 `reads` 邊。
- `backend_tree_stops_at_the_symbol_limit_and_says_so`：造一條 500 個節點的直線，`truncated == true`、節點數 = 400。
- `two_pages_calling_one_api_share_one_tree`：兩頁都打 `Query.orders`，`backend_trees` 只有一份。

**步驟 3：提交** `feat(core): trace each backend entry down to its tables`

### 任務 3：MR 碰到哪些路徑

**檔案：**
- 建立：`crates/core/src/impact/touched_path.rs`、`crates/core/src/impact/touched_path_kind.rs`
- 修改：`crates/core/src/impact/route_trace.rs`
- 測試：`crates/core/tests/touched_paths.rs`

**步驟 1：型別**

```rust
pub enum TouchedPathKind { Api, Screen, Entry }

/// 一條被這次改動碰到的路徑：屬於哪一頁（入口路徑沒有）、哪支 API、碰到哪些改動。
pub struct TouchedPath {
    pub kind: TouchedPathKind,
    pub page_id: Option<String>,
    pub entry_id: Option<String>,
    pub change_ids: Vec<String>,
    pub frontend_edges: Vec<GraphEdge>,
    pub from_base: bool,
}
```

**步驟 2：演算法（`trace_touched_paths(changes, base, head) -> Vec<TouchedPath>`）**

1. 新增、修改的 method 拿 head 的路線比；刪除的拿 base 的路線比，`from_base = true`，前端段的邊放進 `frontend_edges`（head 裡已經沒有）。
2. API 路徑：改動落在前端段節點，或落在那支 API 的後端呼叫樹節點裡，就算碰到。
3. 畫面路徑：改動在頁面走得到的節點裡，但不在這頁任何一條 API 路徑的前端段，就幫這頁開一條 `Screen`，前端段 = 頁面到改動的最短鏈（沿用 `walk_callers`／`collect_entrypoint_paths` 的作法）。同一頁的畫面改動併成一條。
4. 入口路徑：沒有任何頁面的 API 路徑接到的後端入口（`Http`、`Graphql`、`Grpc`、`Job`、`Main`），改動在它的呼叫樹裡就開一條 `Entry`。
5. 結果依 `(page route, api route)` 排序。

**步驟 3：測試**

- `change_in_backend_service_touches_every_page_calling_that_api`：改 `OrderService.Load`，`/orders` 的 `Query.orders` 路徑被碰到，`Mutation.export` 沒有。
- `frontend_only_change_still_draws_the_api_path_down_to_tables`：改 `useOrders`，碰到的是 `Query.orders` 這條 API 路徑（不是畫面路徑）。
- `ui_component_off_every_api_path_becomes_one_screen_path`：改 `Footer`，`/orders` 只多一條 `Screen`。
- `removed_method_is_matched_on_the_base_routes`：base 有、head 沒有的 hook，`from_base == true`。
- `backend_entry_no_page_calls_becomes_an_entry_path`：排程改動開 `Entry`。

**步驟 4：提交** `feat(core): pick the page and API paths a change touches`

### 任務 4：寫進 impact.json

**檔案：**
- 修改：`crates/core/src/impact/impact_report.rs`、`crates/core/src/impact.rs`（`trace_impact`）、`crates/core/src/impact/impact_graph.rs`（後端樹與前端段的節點要帶 `GraphNode` 給 viewer 畫卡片）
- 修改：`crates/cli/tests/monorepo.rs`
- 修改：`crates/core/src/summary.rs`（暫不改內容，只確認編得過）

**步驟 1：** `ImpactReport` 加三個欄位：`page_routes: Vec<PageRoute>`（整個 codebase，給系統架構頁）、`backend_trees: Vec<BackendTree>`、`touched_paths: Vec<TouchedPath>`。`graph.nodes` 補上這些路線用到的節點（只補 `GraphNode` 的 id、name、layer、kind、location，不帶 `docs`）。

**步驟 2：** 端到端測試 `backend_change_reaches_the_frontend_pages_in_the_same_repository` 補一段：`touched_paths` 裡 `/orders/:id/edit` 有 `PUT /orders/{id}` 這條 API 路徑。

**步驟 3：量大小。** 對驗證的 repo 的三個歷史 MR（下面叫 MR A、B、C）各跑一次，記下 `impact.json`、`report.html` 大小與分析時間；`report.html` 超過 5 MB 就把 `page_routes` 改成只帶 API 的 route 名稱，前端段留給 `touched_paths`。

**步驟 4：** 本機跑 CLAUDE.md 列的五個指令，提交 `feat(report): carry page routes, backend trees and touched paths`。

### 任務 5：arc42

- 新增 9.51「MR 頁以頁面打的 API 為路徑，路線先對整個 codebase 算好」：決定、為什麼（使用者要的是「這頁打哪些 API、改動在哪支 API 的哪一段」；原本從改動往上追只看得到上游，前端改動的後端段只剩一條虛線）、代價（後端樹有上限 400；最短鏈只代表畫面路徑；`impact.json` 變大）、落點。
- 第 1 章：第 4 題「受影響的 API 從入口往下的完整呼叫樹」改成已實作。
- 11 章：新增「後端樹超過 400 個節點會截斷」的債。

提交：`docs(arc42): record page and API routes`

---

## 階段 B：viewer

### 任務 6：讀進新欄位

**檔案：** `viewer/src/lib/report-model.ts`（`PageRoute`、`ApiPath`、`BackendTree`、`TouchedPath` 型別）、`viewer/src/lib/parse-report.ts`、`viewer/demo/report.json`（`npm run demo:data` 重產）

測試：`parse-report.test.ts` 補一支「新欄位讀得進來，沒有時是空陣列」。

### 任務 7：單位改成頁面與 API／排程

**檔案：** 改寫 `viewer/src/lib/review-units.ts`（`buildReviewUnits`），`viewer/src/lib/unit-summary.ts`、`viewer/src/components/UnitList.vue`、`PathList.vue`、`PathEntryRow.vue`

- 頁面分頁：每個被碰到的頁面一個單位，路徑 = 它被碰到的 API 路徑 + 至多一條畫面路徑。路徑列顯示 API 的 route（`Query.reportChains`、`PUT /orders/{id}`），後面寫碰到幾個改動；畫面路徑寫「畫面（不打 API）」。
- API／排程分頁：每個 `Entry` 路徑一個單位。
- 原本「依路徑終點的改動所在檔案分群組」拿掉，路徑數本來就少了。

測試：`review-units.test.ts` 改寫——demo 的 `/orders/:id/edit` 有 `PUT /orders/{id}` 一條；畫面改動多一條畫面路徑；`Entry` 進 API 分頁。

### 任務 8：路徑子圖轉成卡片與線

**檔案：** 改寫 `viewer/src/lib/review-links.ts`（改名 `review-path-graph.ts`）、`review-canvas.ts`

- 一條路徑的邊 = 前端段的邊 + `requests` 邊 + 後端樹的邊（含資料表）。不再有「從改動拉虛線到表」。
- 卡片照舊依類別或檔案分組（`groupCards`）；改動的那一列照舊標改動種類。

測試：`review-canvas.test.ts`——前端改動的 API 路徑畫得到後端區和資料表；兩條路徑勾選切換時卡片跟著變。

### 任務 9：深度收起改吃子圖

**檔案：** `viewer/src/lib/review-depth.ts`、`review-depth.test.ts`

- 層數 = 從區塊入口（頁面元件或後端入口）沿邊 BFS 的最短距離。
- 收起：從入口開始，沒展開的卡片之後、同一區的節點都併進它。一個節點被好幾張收起的卡片蓋住時，連到區外的線從每一張都畫；兩端都被收起的邊不畫，避免把兄弟卡片接在一起。
- 外殼自動展開、單張開關、整區 − ＋ 照舊。

把現有 12 支測試改成吃邊，再補「兩端都被收起的邊不畫」。

### 任務 10：ELK 排版，線不出框

**檔案：** `viewer/src/composables/useElkLayout.ts`（改成吃通用的 `LayoutStructure { groups, cards, edges }`）、`viewer/src/lib/elk-graph.ts`、新增 `viewer/src/lib/review-layout.ts`、`viewer/src/composables/useCanvasModel.ts`

- 前端、後端、資料庫、外部服務各是一個 ELK 群組節點，卡片放在裡面，`hierarchyHandling = INCLUDE_CHILDREN`、`edgeRouting = ORTHOGONAL`，群組 padding 至少 `[top=64,left=40,bottom=40,right=40]`，線一律走群組內。
- `impact-layout.ts` 的 `placeCards` 只剩系統架構頁沒在用的部分，確認沒人用就刪。
- 排版在 worker 裡跑，有快取（沿用 `useElkLayout`）。

測試：`review-layout.test.ts`——對 demo 的一頁跑真的 ELK，每條線的每個轉折點都在它兩端所屬群組的聯集框內（照 `architecture.test.ts` 的「線不穿過卡片」寫法）。

### 任務 11：系統架構頁不標 MR

**檔案：** `viewer/src/lib/architecture-canvas.ts`、`architecture-cards.ts`、`architecture-folders.ts`、`affected-cards.ts`（刪）、`EntryCatalog.vue`、`useEntryCatalog.ts`

- 拿掉改動色、「間接影響」、「這次有改到／沒改到」篩選；資料夾預設展開改成只展開專案根。
- 入口清單改用 `page_routes`：頁面底下列它打的 API。

### 任務 12：收尾

- `npm run demo:data` 重產 demo、`npm run build` 重產 `report-template.html`。
- arc42 9.34 依新的單位與排版改寫；11.35 檢查是否還成立。
- 用驗證的 repo 的 MR A、B、C 在 dev 模式截圖：MR B 的報表頁要畫得到後端與資料表；MR C 每頁一條畫面路徑；MR A 後端改動接回前端頁面。

---

## 不在這次範圍

- MR comment（`summary.md`）的格式：先維持「每個改動影響的入口」，等 viewer 這邊定案後另外改成頁面／API 的寫法。
- 後端樹的上限要不要讓使用者調。

---

## 執行時的調整（2026-12-08）

- API 路徑改成依「請求」分組，不是依後端入口：一份 GraphQL 查詢會接到根欄位和每個巢狀欄位的 resolver，依入口分組時 30 個頁面拆出 1185 條。
- 寫進報告的後端樹只帶被碰到的入口，並修剪到走得到資料表或改動的邊（維持 9.6）；比對仍用完整的樹。
- 外部呼叫沒有在 Rust 接成節點，照舊由 viewer 依 `external_calls` 接。
- MR 頁預設只勾第一條路徑；一次全勾時，真實報告的一頁有 70 幾張卡、200 多條線。
- 前端打到後端的線接到卡片本身，不接到被打的那一列，一份查詢打到同一張卡的多個巢狀欄位時只畫一條。
- 排版後頂層區塊拉成一樣高，跨區的線走在等高欄位之間。
- 任務 11 只拿掉系統架構頁的 MR 標示和「這次有改到」篩選；入口清單沿用系統地圖往下走的路徑，沒有改成用 `page_routes` 列「頁面打哪些 API」。

## 進度與交接（2026-12-08）

分支 `feat/page-api-routes` 已經整個合進 `main`，兩者在同一個 commit。下面的 commit 編號是改寫歷史（見「還沒做的」第 5 點）之後的編號。

### 這輪做完的

- **GraphQL 巢狀欄位照型別接**（`e2f106a`，arc42 9.28、11.15）：C# extractor 輸出 `graphql_fields`，core 從根欄位的回傳型別一層層走，只接走得到的 resolver；查不到型別才退回看欄位名。
- **後端樹保留打外部服務的分支**（`d2a4a52`，arc42 第 9 章頁面路線那節）：修剪時，`external_calls` 的呼叫者也算要留，打 Elasticsearch 的路徑不再被剪掉。
- **MR 頁的線**（arc42 9.34）：
  - 平常只畫卡片；點卡片或方法才畫線，可以複選，每個選取各自選下游、上游、全部、隱藏。
  - 只畫一層，點下一張卡再多一層。線一律指到類別，同一對卡片合成一條；鏈上經過的方法那一列會亮。下游藍、上游紫。
  - 選取清單在左邊「畫布」tab，點卡片時左邊自動打開並切過去。
  - 展開出來的卡片和它的父卡片圈在同一個框，框的標題列是唯一的「收起」。
- **點擊時固定位置**：展開、收起、點卡片、點方法都會把被點的卡留在螢幕原處，焦點圖重新排版也一樣。
- **系統架構頁效能**（`55e10f8`，arc42 11.34）：凍住頁面的是 viewer 自己逐列掃描所有節點、逐張卡線性搜尋，不是 ELK。改成索引查表後，845 張卡展開一次從約 21 秒降到約 3 秒。
- **系統架構頁的焦點圖**（`68afdeb`、`37d35d6`，arc42 9.34）：
  - 在地圖上選東西時，地圖不動，右邊滑出焦點圖窗格；× 或 Esc 關掉。
  - 焦點圖只畫選取的東西和直接相連的類別、資料表、外部服務，由左到右分層，線匯到目標旁的主幹。

### 還沒做的（建議順序）

1. **TypeScript extractor 的兩個斷點**：做完了（2026-12-08，arc42 9.22、9.25、11.16、11.17）。
   - 內建工具型別用內嵌的虛擬 `.d.ts` 補上（`utility-types.ts`），透過 `Pick`、`Partial`、`Readonly`、`Omit`、`Record` 呼叫介面方法接得到介面。
   - GraphQL 建構函式：`陣列.join(sep)`（含參數陣列由呼叫端代入）、參數預設值、數字常數都算得出來；有插值的 template 只看開頭的 operation 和大括號；引數值算不出來時補 `null` 再解析。
   - 驗證的 repo 的 MR B 對照（改動前 → 改動後）：前端請求 69 → 87，沒有少掉任何一個；`unresolved` 12 → 13（多的那個是選取集整段由 `aliases.map(...).join` 組出來，算不出來是對的）；請求目標 70 → 88，對不上的維持 0；API 路徑 252 → 416；碰到的資料表 30 → 39；「API／排程」的入口路徑 40 → 30（10 個 mutation 接回前端頁面）。報表頁兩頁被碰到的 API 路徑，接到資料表的從 17 條變 23 條。
   - **要處理**：`report.html` 從 4.6 MB 變 6.3 MB、`impact.json` 從 35 MB 變 67 MB，超過任務 4 步驟 3 定的 5 MB。照當時的決定，下一步是把 `page_routes` 改成只帶 API 的 route 名稱，前端段留給 `touched_paths`；`touched_paths` 自己就從 16 MB 變 37 MB，也要看要不要再瘦。
2. **ES 的 index 名稱**：驗證的 repo 的別名是「設定檔的別名」加上 index 定義類別的後綴，執行時才組出來，靜態讀不到。還沒決定要不要做、怎麼做（例如讓使用者給一份對照，或認 index 定義類別的常數）。
3. **系統架構焦點圖的後續**：用到同一張表的類別很多時，左邊那一欄會很長；地圖展開到上千張卡還是慢，目前沒有上限保護。
4. **實作、覆寫的線跟呼叫長得一樣**：改成不同樣式並加進圖例。線改成點了才畫之後，這件的急迫性降低了。
5. **歷史紀錄裡的公司名稱**：這一輪加的已經清掉了：從 `e2f106a` 開始的 commit 訊息和每一版 arc42 都改成不點名的寫法，並 force push 了 `main` 和這個分支。更早就有的還在：設計文件寫沿用了哪個公司專案的 arc42、後端準則，計畫文件寫驗證 repo 的 MR 編號，arc42 9.x 路由那幾節的例子，以及測試資料裡的頁面名、資料夾名。這些照 `2026-12-07-digua-next-steps.md` 的計畫，開源前再一起清。2026-12-09 已清掉 `docs/` 裡的公司名稱和 MR 編號；測試資料和 git 歷史沒有動。

### 換電腦接著做

- 取分支：`git fetch && git checkout feat/page-api-routes`。
- 建置：
  - Rust：`cargo build --release`（cargo 在 `~/.cargo/bin`，不在 PATH 時要自己加）。
  - C# extractor：`dotnet build -c Release extractors/csharp/src/Digua.Extractor.CSharp`。
  - TypeScript extractor：在 `extractors/typescript` 跑 `npm ci && npm run build`。
  - viewer：在 `viewer` 跑 `npm ci`；改完要跑 `npm run build`，才會更新 `crates/cli/assets/report-template.html`。
- 用真的 MR 看畫面：`digua analyze --repo <repo> --base <base> --head <head> --csharp-extractor extractors/csharp/src/Digua.Extractor.CSharp/bin/Release/net8.0/digua-extractor-csharp.dll --typescript-extractor extractors/typescript/dist/digua-extractor-typescript.cjs --out <dir>`，把 `<dir>/impact.json` 複製成 `viewer/demo/local-report.json`（已列在 `.gitignore`），再在 `viewer` 跑 `npx vite --port 5199`。一個大 repo 分析約 6 到 10 分鐘。
- 送出前照 `CLAUDE.md` 跑一輪檢查；viewer 另外跑 `npx vitest run`、`npx vue-tsc -b`、`npx eslint .`、`npm run lint:deps`。這台機器沒裝 `cargo deny`。
