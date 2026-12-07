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

