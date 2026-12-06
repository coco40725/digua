# 4. 解決方案策略

| 品質目標 | 作法 | 付出的代價 |
|---|---|---|
| 不說謊 | 每條邊記錄 `resolution`（多確定）；追不到的寫進 `unresolved`；報告開頭先列 coverage | 報告比較長，要讀斷點清單 |
| 只列事實 | 報告產生器擋掉結論字眼 | 讀報告的人要自己下判斷 |
| 哪裡都能跑 | 執行檔不依賴 runtime；`analyze` 和 `publish` 分開 | 要維護 GitLab、GitHub 兩套 adapter |

## 主要流程

快照 → 比對 → 影響追蹤 → 報告：

1. base（merge-base）和 head 各跑一次 extractor，得到兩份**完整**快照
2. 用 symbol ID 配對兩份快照，找出改動的 method
3. 在 head 的圖上，從改動點往上追到入口、再從入口往下展開到 DB
4. 產出 comment 摘要和 HTML 報告

改動不是從 diff 直接抽，是兩份完整快照比出來的：只寫一種 extractor，而且看得到「A 不再呼叫 B」這種結構上的變化。

## extractor 依語言分層

- **C#**：Roslyn extractor 一手包辦呼叫圖、DI、入口點、DB（9.2）
- **之後的語言**（Python、TS、Go、Kotlin）：呼叫圖用 SCIP，再加一個小的補充 extractor 處理入口點和 DB

不管哪種語言，都輸出同一份快照 schema，後面的比對、追蹤、報告共用。
