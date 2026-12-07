# digua 架構文件（arc42）

> digua 讀一個 MR 的改動，往上追到會呼叫它的 API、排程入口和前端頁面，往下找出會碰到的資料庫表，整理成報告貼在 MR 上。從入口往下展開完整呼叫樹、HTML 報告還沒做，各章會標「尚未實作」。
>
> 這份文件記的是「為什麼這樣選、付了什麼代價」。讀到跟程式碼對不上的地方，以程式碼為準，再回頭改這裡。
> 設計當時的完整推導在 `docs/plans/2026-12-06-digua-design.md`。

## 章節索引

動手前先看「什麼時候看」，只讀跟這次有關的章。

| 章 | 內容 | 什麼時候看 |
|---|---|---|
| [1. 簡介與目標](01-introduction-and-goals.md) | 要回答的四個問題、品質目標、名字由來 | 第一次接觸這個專案；取捨不知道該偏哪邊 |
| [2. 約束條件](02-constraints.md) | .NET SDK 版本、Linux CI、執行檔不依賴 runtime、不擋 merge | 選技術，或想知道「為什麼不能用 X」 |
| [3. 系統範圍與脈絡](03-system-scope-and-context.md) | digua、CI、被分析的 repo、extractor、GitLab／GitHub 之間怎麼串 | 加或改對外介面 |
| [4. 解決方案策略](04-solution-strategy.md) | 快照 → 比對 → 往上追 → 報告；extractor 依語言分兩種 | 要做跟現有作法不同的設計之前 |
| [5. 建構區塊視圖](05-building-block-view.md) | 各個 crate 與 extractor 放什麼、模組分層 | 新增模組或型別，不確定放哪 |
| [6. 執行時期視圖](06-runtime-view.md) | `analyze` 和 `publish` 怎麼跑 | 改分析或發布的流程 |
| [7. 部署視圖](07-deployment-view.md) | release 打包、CI template | 改發布方式或 CI template |
| [8. 跨切面概念](08-crosscutting-concepts.md) | schema、斷點與涵蓋範圍、不下結論、執行 repo 程式碼的風險 | 動到輸出格式、錯誤處理、報告用語 |
| [9. 架構決策](09-architecture-decisions.md) | 每條四段：決定、為什麼、代價、落點 | 想推翻或繞過一條既有決策之前 |
| [10. 品質需求](10-quality-requirements.md) | PoC 驗收標準與量到的數字 | 想知道「多準才算夠」、目前做到多準 |
| [11. 風險與技術債](11-risks-and-technical-debt.md) | 依「撞上時會不會有人發現」排序，沒人會發現的排前面 | 動到已知有債的地方 |
| [12. 詞彙表](12-glossary.md) | 快照、邊、resolution、入口、斷點等名詞 | 名詞看不懂，或兩個詞分不清 |

## 維護

- 新的決策寫第 9 章，債寫第 11 章，每條都寫落點（檔名加型別或函式名），之後才 grep 得到。
- 圖一律用 Mermaid。
