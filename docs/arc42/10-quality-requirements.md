# 10. 品質需求

## PoC 驗收標準

1. 挑一個真實的 C# repo，確認 build 重播能建出所有非測試專案的 Compilation
2. 挑 3～5 個歷史 MR，人工確認：
   - 改動的 method 判斷得對不對
   - 往上追到的入口齊不齊，有沒有多出不相關的
   - 追不到入口和斷點的原因說不說得通

DB 的部分在 PoC 之後補上，驗證結果在最後一節。

## 量到的數字（2026-12-06）

驗證的 repo 是一個公司內部的 C# 後端：GraphQL.NET 為主、少數 ASP.NET Controller、Dapper 存取 MySQL，共 7 個非測試專案，跑在 .NET 8。

### build 重播與快照

| 項目 | 結果 |
|---|---|
| 非測試專案 | 7／7 分析成功，沒有略過 |
| 一個版本的分析時間 | 約 3 分鐘（PoC 當時每個專案都 Rebuild；之後改成不編譯，見 9.14） |
| symbol | 7,699 個，其中 GraphQL resolver 1,232 個 |
| 入口 | GraphQL 1,232、HTTP 25、`Main` 4、背景工作 1 |
| 邊 | 13,680 條，其中把方法當參數傳的 601 條 |
| 斷點 | 4 處，全部是 `dynamic` |

### 四個歷史 MR

一個 MR 要分析兩個版本，約 3.5 分鐘。

| MR 的內容 | 改動的 method | 追到的入口 | 人工確認 |
|---|---|---|---|
| 共用的 singleflight 工具修正（1 個檔） | 2 | 20 個：HTTP 4、GraphQL 14、背景工作 1、`Main` 1 | 正確。diff 只有一個小檔，最長的路徑有 18 層 |
| 外部呼叫移出 transaction（1 個檔） | 7（含改名造成的一刪一增） | 每個改動 1～2 個 GraphQL mutation | 正確 |
| 限制帳號 email 字元（3 個檔） | 3 | 註冊 API 與一個 GraphQL mutation | 正確，兩條路徑都是 reviewer 該看的 |
| 新增商品分類查詢（6 個檔） | 16 | 新的 resolver 與 repository 方法都追到 | 4 個追不到入口，都是建構子（11.6） |

四個 MR 都沒有發現漏報；不過這只是人工比對，沒有可以自動比對的正確答案。

驗證時還找到一個報告格式的 bug：route 裡本身有 `**`（例如 `GET /manual/{**path}`）時，外面再用粗體包會讓 Markdown 壞掉。已經修好，route 改用程式碼格式顯示。

## DB 影響（2026-12-06）

同一個 repo，用加上 DB 影響之後的版本重跑兩個 MR。

| MR 的內容 | 碰到的表 | 人工確認 |
|---|---|---|
| 外部呼叫移出 transaction | 46 張，會寫入 27 張；1 張 SQL 解析失敗、改用關鍵字推測 | 正確。新增的 Facebook mapping method 只 `INSERT` 那張 mapping 表；新增 AdGroup 的 method 往下會寫入 20 幾張表，也確實是它會做的事，但讀取的表多半是雜訊（11.7） |
| 限制帳號 email 字元 | 0 張 | 正確。改的是純驗證邏輯，本來就不碰資料庫，沒有誤報 |

整個 repo 有 24 處 SQL 還原不出來（`dynamic-sql`），主要是 `StringBuilder` 和多次賦值（11.8）。

## publish（2026-12-06）

用假的 GitLab Notes API 驗證：第一次新增一則 comment，第二次原地更新同一則、不影響其他 comment，token 錯誤時回報 401 並以 exit code 1 結束。還沒有在真的 GitLab 或 GitHub 上跑過。


## 前後端接線（2026-12-07）

用兩組公司內部的 repo 驗證，程式碼和分析結果都只留在本機的暫存目錄，沒有 commit 進 digua。

**A：HotChocolate、EF Core 後端加 TypeScript React 前端的 monorepo**，拿一個重構表單定義快取的 MR（改到 DataLoader 和 `[ObjectType<T>]` 的 resolver）。

| 項目 | 修正前 | 修正後 |
|---|---|---|
| 一次分析的時間 | 1,192 秒（每個專案都 Rebuild） | 518～733 秒（不編譯；同時有其他工作在跑，數字浮動大） |
| 分析到的專案 | 9／10（一個專案編譯不過被略過） | 10／10 |
| 前端請求對不上後端入口 | 6 個（Minimal API、GraphQL 傳輸通道） | 0 個 |
| 追不到入口的改動 | 32／43（DataLoader 的批次方法） | 2／43 |
| 碰到的表 | 0 張（EF Core 認不得） | 12 張，全部只讀取，跟 MR 是讀取路徑的重構相符 |
| 前端的頁面入口 | 123 個（含測試檔裡的 `<Route>`） | 13 個 |

**B：GraphQL.NET 後端加 JavaScript React 前端，兩個 repo 合成一個暫存 repo**，拿一個「依 flight band 狀態限制編輯」的後端 MR。

| 項目 | 結果 |
|---|---|
| 改動 | 9 個，全部追得到入口；改 repository 的那幾個一路追到前端的 `/campaigns/*` 頁面 |
| 前端的頁面入口 | 18 個 → 59 個（設定陣列 `map` 出來的 route、頁面元件裡的 `<Routes>`） |
| 前端請求 | 341 個目標；對不上的（去掉重複）從 70 個降到 54 個，見下面 |
| 一次分析的時間 | 548 秒 |
| 動態網址、動態 GraphQL 的斷點 | 10 處 → 3 處（剩下的是下載使用者圖片的網址，以及 `reduce` 組出來的查詢） |

B 對不上的請求，逐一查過後端原始碼：大多數（AI 素材、追蹤碼、受眾等十幾組 GraphQL 欄位，以及登入相關的幾支 HTTP）在這個版本的後端裡找不到，看起來是別的服務提供，或前端比後端新；這些列成對不上是對的。digua 自己造成的有三類，都已經修正：從設定物件展開出不存在的 `scheduledUpdate*` 組合（9.25，改成推測的請求接不上就不算，少了 5 個）、沒寫路由範本的 Controller（9.31，登入和帳號相關的 7 支 HTTP 接上了）、`__type` introspection 欄位。

HTML 報告用 A 的資料打開：203 個節點、約 3 秒排版完成；一開始只選影響入口最多的那個改動，畫面太大時聚焦在改動附近。

## top-level `Main` 與 migration 資料夾（2026-12-08）

拿 A 那個 monorepo 的另一個 MR 驗證：拔掉照片與簽名的 GraphQL 相容層、電氣表單的星期欄位，並帶三支刪欄位、刪資料的 migration（65 個 C# 檔、6 個測試用的 TS 檔）。

| 項目 | 修正前 | 修正後 |
|---|---|---|
| 一次分析的時間 | 245 秒 | 228 秒 |
| `Main` 入口 | 0 個（`Program.cs` 是 top-level statements） | 2 個（9.50） |
| 追不到入口的改動 | 6／42 | 5／42，改 DI 註冊的方法接上 `Main` |
| 資料表結構的來源 | EF Core 36 張 | migration 41 張、EF Core 2 張，共 43 張 |

migration 原本一支都沒讀到：SQL 放在 `Migrations/Scripts/`、`Migrations/PostDeploy/`，上一層不叫 `migrations`（9.40）。讀到之後，36 張兩邊都有的表裡有 16 張欄位不同，多半是 migration 多出 EF Core 沒對應的欄位（generated column、`*_guard` 檢查欄位）；被拔掉的欄位在 head 版本確實不見了。少掉的兩個 EF Core 欄位記在 11.28。

剩下 5 個追不到入口的改動都說得通：2 個是 HotChocolate 的 `Configure`（11.36），2 個只有單元測試呼叫，1 個是 EF Core `HasConversion` 裡的轉換函式。報告裡看不到那三支 migration 和錯誤碼改名，記在 11.36。

## 頁面與 API 路線（2026-12-08）

同一個 monorepo（30 個頁面、12,131 個 symbol），拿三條 MR 驗證 9.51。

| MR 的內容 | 被碰到的路徑 | 涉及的頁面 | `report.html` | `impact.json` |
|---|---|---|---|---|
| 拔掉舊相容層（後端為主，有刪除） | API 46（head 23、base 23）、入口 23 | 19 | 3.7 MB | 21.3 MB |
| 報表接上新指標（只改前端） | API 17、畫面 14 | 12 | 2.9 MB | 8.5 MB |
| 平板提示位置（純畫面元件） | 畫面 7 | 7 | 2.7 MB | 6.3 MB |

- API 依後端入口分組時，30 個頁面拆出 1185 條路徑（一份 GraphQL 查詢的每個巢狀欄位都算一條）；依請求分組後是 252 條，一頁最多 21 條。
- 整個 codebase 有 171 棵後端呼叫樹，17 棵超過 400 個節點被截斷（11.37）。報告只帶被碰到的入口的樹，並修剪到走得到資料表或改動的邊；全部帶時 `impact.json` 是 16.5 MB，只帶被碰到的是 8.5 MB。
- 只改前端的報表 MR，報表頁現在列得出 `Query.reportChains`、`Query.mesAccounts`、`Query.staffCodes`、`POST /api/client-logs` 這幾支 API；畫面路徑收了 100 個改動，主要是動態組出來的 GraphQL 文件接不到後端（11.37）。
- 分析時間：`trace_impact`（含原本的改動追蹤和兩個版本的路線）3.5 秒，補充資料 1.7 秒；兩個版本的 extractor 339 秒。量的時候機器同時在跑另一個 build，負載約 7，extractor 比平常慢（12-07 量到整次分析約 230 秒）。
