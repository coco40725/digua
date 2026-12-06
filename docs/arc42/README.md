# digua 架構文件（arc42）

> digua 是給人類 reviewer 用的 MR 影響分析工具：從一個改動的 method 往上追到 API 入口、往下展開到 DB，貼成 MR comment 和 HTML 報告。
>
> 本文回答「為什麼是這樣、這樣選付了什麼」。讀到跟程式碼不符的段落，**以程式碼為準**並回頭改這裡。
> 設計當時的完整推導在 `docs/plans/2026-12-06-digua-design.md`。

## 章節索引

動手前只讀跟這次有關的章：先看下表「什麼時候看」。

| 章 | 內容 | 什麼時候看 |
|---|---|---|
| [1. 簡介與目標](01-introduction-and-goals.md) | 四個需求、使用者、名字由來 | 第一次接觸這個專案；要判斷一個取捨該偏哪個目標 |
| [2. 約束條件](02-constraints.md) | .NET SDK 版本、Linux CI、不依賴 runtime、不擋 merge | 選技術、碰到「為什麼不能用 X」 |
| [3. 系統範圍與脈絡](03-system-scope-and-context.md) | digua、CI、GitLab／GitHub、被分析的 repo、extractor 之間的關係 | 加或改對外介面 |
| [4. 解決方案策略](04-solution-strategy.md) | 快照 → 比對 → 影響追蹤 → 報告；extractor 依語言分層 | 要做跟現有作法不同的設計之前 |
| [5. 建構區塊視圖](05-building-block-view.md) | `digua-core`、`digua-cli`、`xtask`、C# extractor、schemas；模組分層 | 新增模組或型別，不確定放哪 |
| [6. 執行時期視圖](06-runtime-view.md) | `analyze`、`publish` 的流程 | 改分析或發布的流程 |
| [7. 部署視圖](07-deployment-view.md) | tarball、CI template | 改發布方式或 CI template |
| [8. 跨切面概念](08-crosscutting-concepts.md) | schema 合約、coverage 與斷點、不下結論、執行 repo 程式碼的信任問題 | 動到輸出格式、錯誤處理、報告用語 |
| [9. 架構決策](09-architecture-decisions.md) | 每條四段：決定 → 為什麼 → 代價 → 落點 | 想推翻或繞過一條既有決策之前 |
| [10. 品質需求](10-quality-requirements.md) | 準確度目標、PoC 驗收標準 | 要知道「多準才算夠」 |
| [11. 風險與技術債](11-risks-and-technical-debt.md) | 依「撞上時會不會有人知道」排序，無聲的排前面 | 動到已知有債的地方、評估風險 |
| [12. 詞彙表](12-glossary.md) | snapshot、edge、resolution、entrypoint、breakpoint 等 | 名詞看不懂或兩個詞分不清 |

## 維護

- 新的決策寫第 9 章，債寫第 11 章，每條都寫落點（檔名＋型別或函式名）。
- 圖一律用 Mermaid。
