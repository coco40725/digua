# 10. 品質需求

## PoC 驗收

1. 挑一個 Dapper 為主、`net8.0` 以上的 C# repo（候選：`bwdsp/controlpanelapi`）
2. 確認 build 重播能在 CI 環境建出所有非測試專案的 Compilation
3. 挑 3～5 個真實的歷史 MR，人工確認：
   - 改動的 method 判斷是否正確
   - 往上追到的 API 入口是否完整，有沒有多出不相關的
   - 碰到的 DB 表是否正確
   - 斷點的數量和原因是否合理

## 已量到的數字

尚未有。
