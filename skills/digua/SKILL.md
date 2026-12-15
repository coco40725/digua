---
name: digua
description: 用 digua 查一個 codebase 的架構和 MR 的影響範圍，並操作 digua serve 開著的畫面。使用者問專案裡某個功能、模組、頁面、API、路徑或資料表怎麼做（「report 路徑是啥」「我想看報表相關的架構」「結帳怎麼走」「show me the reporting architecture」）、問相依方向或循環、問某個方法或資料表被誰用、改了會影響哪些頁面和 API、說「畫面上這個」「我選的這張卡」，或請你審 MR、看 MR 改了什麼時使用。Use for architecture, dependency, impact and merge request review questions answered with the digua command.
---

# digua

digua 把 codebase 從頁面、API 一路追到資料表和外部服務，存成一份分析報告；使用者此刻正看著瀏覽器裡的互動架構圖。你用 `digua` 指令查報告回答問題，並**主動透過 `digua focus` 把查到的主幹路徑畫在畫面上**。

## 核心原則（快速查完，畫出 6～12 張一眼讀得懂的主幹圖）

1. **兩步內完成（減少來回等待）**：
   - 使用者問專案裡某個功能、流程、路由、模組、方法或資料表怎麼運作（例如「這個專案的 report 路徑是啥」「表單送出怎麼走」「哪裡讀寫 orders 表」）：
     - **不需要先跑 `digua guide`**（只有在遇到不熟的參數或錯誤碼時才查）。
     - 除非使用者說「畫面上這個」「我選的這張卡」，否則**第一步直接跑 `digua query search <關鍵字>`**（需要看目前選取時再一起跑 `digua context`）。
     - **第二步執行 `digua focus`** 讓瀏覽器自動切到局部圖並對準核心卡片，接著用簡潔文字摘要回答並告知「已幫你聚焦在畫面上」。
2. **優先用精選模式（`--show` + `--expand` + `--select`），目標 6～12 張卡**：
   - `--seed` 不加 `--depth` 時會往上下游各展開最多 300 個節點，非常容易把共用工具與無關流程拉進來、縮成 20% 的蜘蛛網。
   - **說明一個功能或流程時**：優先用 `--show` 只列出你文字摘要裡真正講到的 **6～12 張主幹卡**（入口 → Service → 核心邏輯 → 資料表／外部服務），用 `--expand` 只展開這條流程走到的關鍵方法，用 `--select` 指定核心主角。畫布只會畫這些卡與它們之間來自靜態報告的真實連線。
   - **只追單一條 route 或單一方法時**：才用 `--seed`，而且務必加上 `--depth 1` 或 `--depth 2` 控制層數。
   - **看到回傳 `too_large: true`（超過 16 張卡）時**：立刻精簡後重跑一次 `digua focus`（改用 `--show` 精選 6～12 張主幹，或把 `--seed` 縮成 `--depth 1`），不要把幾十張螞蟻字的圖留在畫面上。
3. **禁止手改 `focus.json`**：一律透過 `digua focus` 產生，確保畫面上每一張卡與每一條線都 100% 來自靜態分析報告。
4. **名詞消歧**：使用者問「report / 報表 / 報告 的路徑、路由或怎麼做」時，預設指的是**目前被分析專案裡的 report 功能／路由／程式**（請先跑 `digua query search report`），**不是** digua 自己的快取輸出資料夾（`~/.cache/digua/reports/...`），除非使用者明確問「digua 的報告目錄在哪」。

## 報告資料夾

`digua query`、`digua context`、`digua focus` 都不需要手動加 `--report`：

- 你在 `digua serve` 終端機面板裡時，環境變數已自動指向畫面目前開著的分析報告。
- 錯誤訊息說找不到或有多份時，才照提示加上 `--report <目錄>`。

## 常用指令速查

| 使用者問 | 指令 |
|---|---|
| 某個功能／架構怎麼走（精選 6～12 張主幹卡） | `digua query search <關鍵字>` → `digua focus --name <名稱> --show <卡1> --show <卡2> --expand <關鍵方法> --select <主角>` |
| 某條頁面或 API 路線走過哪些地方 | `digua query route <route>`，畫圖就 `digua focus --name <名稱> --seed "<route>" --depth 2` |
| 這個方法是什麼、誰呼叫它 | `digua query symbol <名稱>`，要看周邊就 `digua focus --name <名稱> --seed <方法> --depth 1` |
| 改了它會影響哪些入口與資料表 | `digua query impact <名稱>` |
| 這張表被誰讀寫 | `digua query table <表名>`，畫圖就 `digua focus --name <表名> --seed table:<表名> --depth 1` |
| 誰依賴誰、有沒有循環 | `digua query deps [<單元>]` |
| 某個機制怎麼運作（離線、草稿、連線恢復後做什麼） | `digua query mechanism "kind:connectivity channel:<字> symbol:<字>"` |
| 清除畫面聚焦 | `digua focus --clear` |
| 審這個 MR | 先讀 `digua context` 回傳之 `report` 目錄裡的 `summary.md`，再照上面查 |

完整參數、輸出格式、結束碼與進階選項需要時可跑 `digua guide` 查閱。
