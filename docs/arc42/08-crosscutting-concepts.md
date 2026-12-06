# 8. 跨切面概念

## JSON Schema 是唯一依據

快照、影響結果、extractor request 的格式都定義在 `schemas/`。Rust 和 C# 的型別各自手寫，各自用測試保證符合 schema。

## coverage 與斷點

- 報告開頭一定先顯示 coverage，例如「分析了 9／10 個專案，1 個略過」
- 追不到的地方寫進 `unresolved`，附原因；往上追不到入口的改動放進 `unreached`，單獨列出
- 某個專案 build 失敗只略過那個專案，不整份失敗

## 不下結論

報告只列事實，擋掉「安全」「低風險」「可以 merge」這類字眼。

## 執行 repo 的程式碼

C# extractor 會跑被分析 repo 的 `dotnet build`，等於執行那個 repo 的 MSBuild target 和 source generator。只在信任的 repo 上跑，不要放在有高權限憑證的 CI job 裡。

## 寫法規則由機器擋

規則寫在 `.claude/skills/rust-coding/SKILL.md`；能機器擋的都交給 Cargo、clippy、`cargo xtask lint`，不靠 review。
