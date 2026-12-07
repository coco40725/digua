# 8. 跨切面概念

## JSON Schema 是格式的依據

快照和 extractor request 的格式定義在 `schemas/`。Rust、C#、TypeScript 的型別各自手寫：Rust 有測試確認快照讀得進來、寫回去欄位不遺失；TypeScript extractor 的測試用 ajv 拿 schema 驗證 fixture 的快照。C# 的輸出用 schema 自動驗證尚未實作。

## 斷點與涵蓋範圍

- 報告開頭先寫分析了幾個專案、略過哪些、原因是什麼
- 追不到的呼叫、還原不出來的 SQL 記進 `unresolved`，附原因；報告目前只列總數
- 前端送出的請求有幾個、幾個對不上後端入口；對不上的逐一列在 `<details>` 裡
- 往上追不到任何入口的改動單獨列成一段
- 某個專案 build 失敗，只略過那個專案，其他照常分析

## 不下結論

報告只列改動和路徑，不寫「安全」「低風險」「可以 merge」。自動擋這類字眼尚未實作，目前靠報告的固定格式。

## 執行 repo 的程式碼

C# extractor 會跑被分析 repo 的 `dotnet build`，等於執行那個 repo 的 MSBuild 設定和 source generator。只對信任的 repo 跑，不要放在帶有高權限憑證的 CI job 裡。TypeScript extractor 只讀檔，不執行 repo 的程式碼，也不跑 `npm install`。

## 寫法規則交給機器擋

規則寫在 `.claude/skills/rust-coding/SKILL.md`。擋得住的都交給 Cargo、clippy、`cargo xtask lint`，不靠 review。
