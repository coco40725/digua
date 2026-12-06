# 4. 解決方案策略

| 品質目標 | 作法 | 代價 |
|---|---|---|
| 不說謊 | 追不到的呼叫記進 `unresolved`；追不到入口的改動單獨列出；報告開頭先寫分析了幾個專案、略過哪些 | 報告比較長，還要讀斷點和略過清單 |
| 只列事實 | 報告只列改動和路徑，不寫結論（自動擋結論字眼尚未實作） | 讀報告的人要自己下判斷 |
| 哪裡都能跑 | 執行檔不依賴 runtime；`analyze` 和 `publish` 分開，分析不需要任何 token | 要維護 GitLab、GitHub 兩套發布程式 |

## 主要流程

1. merge-base 和 head 各跑一次 extractor，得到兩份完整的快照
2. 用 symbol id 配對兩份快照，找出內容有改的 method
3. 在 head 的圖上，從每個改動往上追到入口，記下最短路徑
4. 從每個改動往下走，收集碰到的 SQL，解析出表和操作
5. 寫出 `summary.md` 和 `impact.json`
6. `publish` 把 `summary.md` 貼到 MR／PR

從入口往下展開完整呼叫樹、HTML 報告尚未實作。

改動是兩份完整快照比出來的，沒有直接解析 diff。這樣只要寫一種 extractor，而且看得到「A 不再呼叫 B」這種結構上的變化。

## extractor 依語言分兩種

- C#：Roslyn extractor 一手包辦呼叫圖、入口、送給資料庫的 SQL，之後再加 DI（9.2）
- 之後的語言（Python、TS、Go、Kotlin）：呼叫圖用 SCIP 或該語言的編譯器 API，再加一個小的補充 extractor 處理入口和 DB。TypeScript 是下一個，框架（React、Vue）在同一個 extractor 裡各寫一個轉接層

不管哪種語言，都輸出同一份快照格式，後面的比對、追蹤、報告共用。
