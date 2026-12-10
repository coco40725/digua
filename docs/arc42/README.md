# digua 架構文件（arc42）

> digua 幫人看懂一個 codebase 的架構，並在審 MR 時指出該看哪裡。它分三層：extractor 每種語言一支程式，讀被分析的 repo，輸出同一種格式的快照（Snapshot）；analyzer 是不分語言、不碰 IO 的 Rust 程式庫（`crates/core`），把 base 和 head 的快照合併、比對，往上追到 API、排程和前端頁面，往下找到資料表和外部服務，組成一份 ViewData；render 把 ViewData 畫成 viewer 上的互動圖，或寫成 `summary.md`。AI agent 用 `digua query` 讀的也是這份 ViewData，人在畫面上看到的和 agent 查到的是同一件事。還沒做的部分，各章會標「尚未實作」。
>
> 這份文件記的是「為什麼這樣選、付了什麼代價」。讀到跟程式碼對不上的地方，以程式碼為準，再回頭改這裡。
> 設計當時的完整推導在 `docs/plans/2026-12-06-digua-design.md`。

## 章節索引

動手前先看「什麼時候看」，只讀跟這次有關的章。

| 章 | 內容 | 什麼時候看 |
|---|---|---|
| [1. 簡介與目標](01-introduction-and-goals.md) | 兩個目標和做到哪、MR 頁要回答的四個問題、品質目標、名字由來 | 第一次接觸這個專案；取捨不知道該偏哪邊 |
| [2. 約束條件](02-constraints.md) | .NET SDK 版本、release 編哪些平台、執行檔不依賴 runtime | 選技術，或想知道「為什麼不能用 X」 |
| [3. 系統範圍與脈絡](03-system-scope-and-context.md) | 三層、使用者、agent、被分析的 repo 之間怎麼串，交換哪些檔案（Snapshot、ViewData） | 加或改對外介面 |
| [4. 解決方案策略](04-solution-strategy.md) | extractor → analyzer → render 三層與三條規則；主要流程對到哪一層 | 第一次讀程式之前；要做跟現有作法不同的設計之前 |
| [5. 建構區塊視圖](05-building-block-view.md) | 每一層裡的模組和介面，相依方向由什麼擋 | 新增模組或型別，不確定放哪；想知道某條規則是誰在擋 |
| [6. 執行時期視圖](06-runtime-view.md) | 資料怎麼從 Snapshot 走到 ViewData，再到 viewer、`summary.md`、agent；起始頁的流程 | 改分析、查詢或畫面伺服器的流程 |
| [7. 部署視圖](07-deployment-view.md) | 五個平台的 release 打包、安裝腳本、點兩下的啟動檔 | 改發布、安裝或更新方式 |
| [8. 跨切面概念](08-crosscutting-concepts.md) | schema、畫面上的節點和線都在 ViewData 裡、斷點與涵蓋範圍、不下結論、執行 repo 程式碼的風險、終端機面板怎麼擋、圖上的線怎麼畫 | 動到輸出格式、想讓 viewer 多畫一種東西、錯誤處理、報告用語、畫布上的線、`digua serve` 對外的入口 |
| [9. 架構決策](09-architecture-decisions.md) | 每條四段：決定、為什麼、代價、落點；三層架構本身寫在第 4、5 章，不在這裡 | 想推翻或繞過一條既有決策之前 |
| [10. 品質需求](10-quality-requirements.md) | PoC 驗收標準與量到的數字 | 想知道「多準才算夠」、目前做到多準 |
| [11. 風險與技術債](11-risks-and-technical-debt.md) | 依「撞上時會不會有人發現」排序，沒人會發現的排前面 | 動到已知有債的地方 |
| [12. 詞彙表](12-glossary.md) | extractor、analyzer、render、快照、ViewData、CodeGraph、邊、入口、斷點等名詞 | 名詞看不懂，或兩個詞分不清 |

## 維護

- 新的決策寫第 9 章，債寫第 11 章，每條都寫落點（檔名加型別或函式名），之後才 grep 得到。
- 改了層、模組或擋相依的機制，改第 4、5 章，不在第 9 章另開一條。
- 圖一律用 Mermaid。
