---
name: csharp-extractor-coding
description: 適用於在 digua 寫或改 C# extractor 時（extractors/csharp/）：build 重播、Roslyn 走訪、DI 掃描、入口點、SQL 還原、fixture 測試。觸發語：寫 extractor、改 extractor、Roslyn、build 重播、fixture、快照 schema。不適用：Rust（rust-coding）。
---

# C# extractor 寫程式準則

## 跟 Rust 相同的部分

可讀性、不寫註解、上層只排步驟、相依只往下、測試原則，跟 `rust-coding` 第 1、4、6 節相同，照那份寫。C# 的對應寫法：

- XML doc（`///`）只寫是什麼，一段最多 2 行、160 字，不用 `<remarks>`、`<example>`。
- 方法最多 15 個陳述式（測試 20 個）、巢狀最多 2 層。
- 方法名動詞開頭；可能沒有的用 `Find`（回 nullable），一定拿得到的用 `Get`。C# 這邊照 .NET 慣例，跟 Rust 那邊的 getter 規則不同（arc42 9.8）。
- 測試的「功能 → 規則 → 例子」（arc42 9.155）：類別上標 `[Trait("Feature", "功能")]`、`[Trait("Rule", "規則")]`，例子寫在 `[Fact(DisplayName = "…")]`；放 `Specs/<功能>/<規則>.cs`，一條規則一個檔。不是規則的標 `[Trait("Kind", "計算細節")]`。

## extractor 特有的規則

- extractor 是獨立 process：stdin 收一份 request JSON，stdout 只輸出一份快照 JSON，log 一律寫 stderr，失敗時 exit code 非 0。
- 輸出必須符合 `schemas/snapshot.schema.json`；測試用 schema 驗證產出的快照。
- 某個專案 build 失敗時，那個專案標 `skipped` 並附錯誤摘要，其他專案照常分析，不整份失敗。
- 追不到的地方寫進 `unresolved`，附原因；不准默默略過。
- 每種要抽的情況有一個 fixture 專案（`fixtures/csharp/<情況>/`），預期結果是快照檔。

## 細節之後補

Roslyn 載入方式、DI 掃描、入口點判斷的寫法，等 PoC 建 extractor 時補進這份。
