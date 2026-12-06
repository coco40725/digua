# 10. 品質需求

## PoC 驗收標準

1. 挑一個真實的 C# repo，確認 build 重播能建出所有非測試專案的 Compilation
2. 挑 3～5 個歷史 MR，人工確認：
   - 改動的 method 判斷得對不對
   - 往上追到的入口齊不齊，有沒有多出不相關的
   - 追不到入口和斷點的原因說不說得通

DB 的部分不在這次 PoC 的範圍。

## 量到的數字（2026-12-06）

驗證的 repo 是一個公司內部的 C# 後端：GraphQL.NET 為主、少數 ASP.NET Controller、Dapper 存取 MySQL，共 7 個非測試專案，跑在 .NET 8。

### build 重播與快照

| 項目 | 結果 |
|---|---|
| 非測試專案 | 7／7 分析成功，沒有略過 |
| 一個版本的分析時間 | 約 3 分鐘（每個專案都 Rebuild，見 11.10） |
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
