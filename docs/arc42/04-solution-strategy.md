# 4. 解決方案策略

| 品質目標 | 作法 | 代價 |
|---|---|---|
| 不說謊 | 追不到的呼叫記進 `unresolved`；追不到入口的改動單獨列出；報告開頭先寫分析了幾個專案、略過哪些 | 報告比較長，還要讀斷點和略過清單 |
| 只列事實 | 報告只列改動和路徑，不寫結論（自動擋結論字眼尚未實作） | 讀報告的人要自己下判斷 |
| 哪裡都能跑 | 執行檔不依賴 runtime；`analyze` 和 `publish` 分開，分析不需要任何 token | 要維護 GitLab、GitHub 兩套發布程式 |

## 主要流程

1. merge-base 和 head 各跑一次每個有給的 extractor，同一個版本的快照合成一份
2. 把前端送出的請求接到後端入口（9.19）
3. 用 symbol id 配對兩份快照，找出內容有改的 method、函式和元件
4. 在 head 的圖上，從每個改動往上追到入口，記下最短路徑；經過後端入口時，沿著前端的請求繼續追到頁面。頁面依經過的後端入口各記一條（9.35）
5. 從每個改動往下走，收集碰到的 SQL，解析出表和操作
6. 在 head 的圖上替每個頁面算出它打的 API，替每個後端入口算出往下的呼叫樹；用改動的 method 挑出被碰到的路徑，刪掉的 method 改用 base 的路線（9.51）
7. 寫出 `summary.md` 和 `impact.json`
8. `publish` 把 `summary.md` 貼到 MR／PR

改動是兩份完整快照比出來的，沒有直接解析 diff。這樣只要寫一種 extractor，而且看得到「A 不再呼叫 B」這種結構上的變化。

## extractor 依語言分兩種

- C#：Roslyn extractor 一手包辦呼叫圖、入口、送給資料庫的 SQL，之後再加 DI（9.2）
- TypeScript／JavaScript：用 TypeScript Compiler API 寫的 Node extractor，呼叫圖、元件、頁面入口、對後端的請求一次產出。框架（React、Vue）在同一個 extractor 裡各寫一個轉接層，第一版只有 React（9.21）
- 之後的語言（Python、Go、Kotlin）：呼叫圖用 SCIP 或該語言的編譯器 API，再加一個小的補充 extractor 處理入口和 DB

不管哪種語言，都輸出同一份快照格式，後面的比對、追蹤、報告共用。
