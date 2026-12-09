> 2026-12-09：已被取代。TypeScript extractor 已完成；`publish` 和 CI 範本由 `2026-12-08-agent-cli.md` 拿掉；還沒處理的技術債以 `docs/arc42/11-risks-and-technical-debt.md` 為準，接下來要做的事看 `2026-12-09-handoff.md`。

# digua 後續待辦（2026-12-07）

上一輪做完了 DB 影響、報告可讀性、`digua publish` 與 CI 範本（見 `2026-12-06-digua-next.md`）。這份記錄接下來要做的事，照順序。

## 一、TypeScript／React extractor（2026-12-07 完成）

做完的結果：第 1 到 8 項都已 commit，決策寫在 arc42 9.19–9.23，技術債 11.15–11.19。跟原本計畫不同的地方：

- `graphql` 用 16 版，不是最新的 17：17 版要 Node 22，GitLab 範本在 .NET SDK image 用 apt 裝到的是 Node 20
- 沒有 tsconfig 的 JavaScript 專案（`package.json` 資料夾）也會分析，`.jsx` 也算
- 端對端測試標成 `#[ignore]`，要先 build 好兩個 extractor 才能跑；GitHub Actions 的 `e2e` job 會跑，用的是 Node 20

### 已經決定的

- **一個 TypeScript extractor，裡面再分框架的轉接層**，不是每個框架各寫一個 extractor。import 解析、型別推導、呼叫指向哪個函式這些難的部分靠 TypeScript Compiler API，React、Vue 共用；框架之間不同的只有「什麼算元件」「元件之間怎麼引用」「route 怎麼宣告」，各寫一個小轉接層。第一版只做 React
- **前後端放在同一個 repo（monorepo）**：一次 `analyze` 同時跑 C# 和 TypeScript 兩個 extractor，快照合併後在同一張圖上接起來
- **前端呼叫後端的方式**：GraphQL（Apollo 的 `gql`、`useQuery`、`useMutation`）和 REST（`fetch`、`axios`）
- **TypeScript 用 6.0.3**：npm 上最新的 7.0.2 是 Go 寫的原生版本，套件沒有 `main`，沒有 JavaScript 的 Compiler API。6.0.3 是最後一個有 API 的版本（寫進 arc42 第 9 章）
- 本機已有 Node v24.12.0

### 要做的

1. **快照格式擴充**（`schemas/snapshot.schema.json`、`crates/core/src/schema/`）
   - 入口種類加 `page`（前端的 route）
   - 邊的種類加 `renders`（父元件 → 子元件）、`requests`（前端 symbol → 後端入口）
   - symbol 種類加 `function`、`component`、`operation`（GraphQL 文件）
   - 新增 `outbound_requests`：`from`、`protocol`（`graphql`／`http`）、GraphQL 的 `operation`（query／mutation）與根欄位、HTTP 的 `method` 與 `path`、`evidence`
2. **C# extractor：GraphQL resolver 的 route 改用 GraphQL 型別名**
   - 從建構子裡的 `Name = "Query"` 取型別名，沒有就用 class 名去掉結尾的 `Type`
   - route 從 `QueryType.campaigns` 改成 `Query.campaigns`，前端的根欄位才對得上
   - 要一起改 `EntrypointTests` 的期待值
3. **TypeScript extractor**（`extractors/typescript/`，用 TypeScript 寫，esbuild 打包成單一 JS 檔，`node` 執行）
   - 找出所有 `tsconfig.json`（跳過 `node_modules`），每個建一個 Program
   - symbol：function、method、指定給 const 的 arrow function；id 格式 `ts:<相對路徑>:<名稱>`
   - body hash：用 scanner 只取 token，忽略空白與註解
   - 邊：呼叫（`getResolvedSignature`）、把函式當參數傳（delegate）、JSX 元件（`renders`，import 要用 `getAliasedSymbol` 解開）
   - 入口：react-router 的 `<Route path element>`（含巢狀路徑相接）和 `createBrowserRouter([{ path, element, children }])`
   - 對外請求：`gql` 文件解析出 operation 種類與根欄位（文件本身是 `operation` symbol，引用它的函式連一條邊過去）；`fetch(url, { method })`、`axios.get/post/put/delete/patch(url)`，URL 能還原就還原，算不出來的部分當成萬用段
   - 測試：`node --test`，fixture 放 `fixtures/typescript/`
4. **Rust：合併快照與前後端接線**
   - `merge_snapshots`：把多個 extractor 的快照合成一份
   - 新模組 `core::link`（登記在 `xtask/src/module_layers.rs`，放在 `impact` 下面一層）：
     - GraphQL：operation 是 query 對 `Query.<欄位>`、mutation 對 `Mutation.<欄位>`
     - HTTP：method 相同，path 逐段比對，`{id}`、萬用段都算對上，允許前端多一個前綴（例如 `/api`）
     - 對不上的請求計數，寫進報告的涵蓋範圍
   - 第一版只對根欄位；巢狀欄位（`campaign { adGroups }`）要知道欄位的型別才對得上，記成技術債
5. **CLI**：`--extractor` 拆成 `--csharp-extractor`（`dotnet` 執行）與 `--typescript-extractor`（`node` 執行），至少給一個；報告的入口種類加「頁面」
6. **端對端 fixture**：`fixtures/monorepo/`，後端一個 GraphQL `orders` 查詢和一個 `PUT /orders/{id}`，前端 `/orders` 頁面 → 元件 → hook → `gql`、編輯頁 → `axios.put`。改後端的 service，報告要追到前端的 `/orders` 頁面
7. **release 與 CI 範本**：release 加上打包 TypeScript extractor；GitLab 範本裝 `nodejs`，兩個 extractor 都傳（repo 裡沒有對應語言的專案時，extractor 回傳空快照）
8. **文件**：README、arc42（新決策：TypeScript 6.0.3、一個 extractor 加框架轉接層、只對根欄位；新技術債：巢狀 GraphQL 欄位、動態 URL）

## 二、需要使用者處理的

- 確認 GitHub Actions 是綠的：https://github.com/coco40725/digua/actions
- 在真的 GitLab 上試 `publish`：推 `v*` tag 產出 tarball，放到公司 CI 下載得到的地方（repo 是私人的，CI 沒辦法直接從 GitHub release 下載），建一個有 `api` 權限的 project access token 設成 `DIGUA_GITLAB_TOKEN`
- 確認英文歷史沒問題後，刪掉本機的備份 branch `backup/pre-english-history`
- 開源前：`docs/plans/` 裡有公司 repo 名稱，要決定改成匿名，或整個 `docs/plans/` 不公開（2026-12-09 已改成匿名的寫法）

## 三、技術債裡優先處理的（見 `docs/arc42/11-risks-and-technical-debt.md`）

- 11.12 每個專案都 Rebuild，一個版本約 3 分鐘：改成整個 solution build 一次，再對每個專案只跑 `CoreCompile`、關掉實際編譯
- 11.2 介面有多個實作時會多報：掃 DI 註冊（`AddScoped<I, T>()`）分出實際用的實作
- 11.5 每個入口只列一條最短路徑：改成最多 5 條，其餘給數量
- 11.13 `digua` 等 extractor 沒有時間上限
