---
name: digua
description: 用 digua 查一個 codebase 的架構和 MR 的影響範圍，並操作 digua serve 開著的畫面。使用者想看某個功能或模組的架構（「我想看報表相關的架構」「show me the reporting architecture」）、問相依方向或循環、問某個方法或資料表被誰用、改了會影響哪些頁面和 API、說「畫面上這個」「我選的這張卡」，或請你審 MR、看 MR 改了什麼時使用。Use for architecture, dependency, impact and merge request review questions answered with the digua command.
---

# digua

digua 把 codebase 從頁面、API 一路追到資料表和外部服務，存成一份報告；使用者在瀏覽器看同一份報告的互動圖。你用 `digua` 指令查這份報告回答問題，也可以讓畫面聚焦、在畫面上留筆記。

## 先做這兩件事

1. 跑 `digua guide`，讀完整的使用說明（指令、輸出格式、結束碼、寫筆記的原則）。說明比這份 skill 新，兩邊不一樣時照 `digua guide`。
2. 跑 `digua context`，看使用者現在在畫面上看哪裡、選了什麼。

## 報告資料夾

`digua query`、`digua context`、`digua note`、`digua focus` 都要知道讀哪一份報告：

- 你在 `digua serve` 畫面的終端機面板裡時，不用給 `--report`，digua 會用畫面現在開著的那份。
- 不在面板裡時，本機只有一個開著報告的 `digua serve` 也一樣不用給。
- 錯誤訊息說找不到或有好幾份時，照訊息加上 `--report <報告資料夾>`，或請使用者在起始頁打開一份報告。

## 常見的問題對到哪個指令

| 使用者問 | 先跑 |
|---|---|
| 我想看某個功能的架構 | `digua query search <關鍵字>`，挑起點後 `digua focus --seed <目標>` |
| 誰依賴誰、有沒有循環 | `digua query deps [<單元>]` |
| 這個方法是什麼、誰呼叫它 | `digua query symbol <名稱>` |
| 改了它會影響哪裡 | `digua query impact <名稱>` |
| 這張表被誰讀寫 | `digua query table <表名>` |
| 這個頁面或 API 走了哪些路 | `digua query route <route>` |
| 審這個 MR | 先讀報告資料夾裡的 `summary.md`，再照上面查 |

細節、範例輸出和每個欄位的意思都在 `digua guide`。
