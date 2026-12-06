# digua

digua 讀一個 MR 的改動，往上追到會呼叫它的 API 和排程入口，把路徑整理成一份給人看的報告。

看 diff 只看得到改了哪幾行。改了 `OrderRepository.SaveAsync` 之後，哪些 API 會走到它、中間經過哪些 class，要自己一路 grep 回去。digua 把這段 grep 交給編譯器做：

```
### `Shop.Orders.OrderRepository.SaveAsync`（Body）

- **PUT /orders/{id}**：OrderController.UpdateAsync → OrderService.UpdateAsync → IOrderRepository.SaveAsync → OrderRepository.SaveAsync
- **Shop.Jobs**：Program.Main → OrderService.RecalculateAsync → OrderService.UpdateAsync → IOrderRepository.SaveAsync → OrderRepository.SaveAsync
```

報告只列事實，不下「安全」「低風險」這種結論，判斷留給 reviewer。

## 名字

digua 是「地瓜」。地瓜的藤長在地面上，地瓜埋在土裡，抓住藤一拉，底下一串跟著出來。MR 的 diff 是看得到的藤，受影響的呼叫鏈和入口是埋在下面的地瓜。

台灣的黑冠麻鷺也叫「地瓜」，牠常站在草地上一動也不動，然後把蚯蚓從土裡整條拉出來。

## 目前做得到什麼

現在是 PoC，只支援 C#：

- 找出兩個版本之間內容有改的 method（只改排版不算）
- 從改動往上追：一般呼叫、介面到實作、覆寫、把方法當參數傳（`Load(repo.GetAsync)` 這種），追到入口為止
- 認得的入口：ASP.NET Controller action、GraphQL.NET 的 resolver lambda、`Main`、`BackgroundService.ExecuteAsync`
- 每個入口列一條最短路徑；追不到入口的改動另外列出來

在一個有 7 個專案的內部 C# 後端上，拿四個歷史 MR 人工核對過，數字和發現的問題記在 `docs/arc42/10-quality-requirements.md`。

還沒做的：

- DB 會碰到哪些表
- 從入口往下展開完整呼叫樹、HTML 報告
- 自動貼到 GitLab／GitHub 的 MR comment
- C# 以外的語言

靜態分析有它追不到的地方：reflection、event、跨服務的 HTTP 或 Kafka 呼叫，以及用反射或 Scrutor 動態註冊的 DI。這些不會出現在路徑上。報告裡「追不到入口」只代表 digua 沒找到，不代表沒有影響。

## 需要什麼

- Rust 1.100.1（`rust-toolchain.toml` 會自動指定版本）
- .NET SDK 10.0.100 以上，用來 build extractor
- 被分析的 C# repo 要用 .NET SDK 8.0.100 以上才 build 得起來，而且 `dotnet restore` 要連得到它用的 NuGet feed

## 怎麼用

先 build：

```bash
cargo build --release
dotnet build extractors/csharp/Digua.Extractor.CSharp.sln -c Release
```

再對一個 repo 跑：

```bash
./target/release/digua analyze \
  --repo /path/to/your-repo \
  --base origin/main \
  --head HEAD \
  --extractor extractors/csharp/src/Digua.Extractor.CSharp/bin/Release/net8.0/digua-extractor-csharp.dll \
  --out impact/
```

`--base` 可以填目標 branch，digua 實際比的是它跟 `--head` 的 merge-base，跟 MR 頁面上看到的 diff 一致。兩個版本都用 `git archive` 抽到暫存目錄，不會動到你 repo 的工作目錄。

跑完 `impact/` 底下有兩個檔：

- `summary.md`：給人看的摘要
- `impact.json`：同樣的內容，給程式讀

extractor 會對每個專案跑一次 `dotnet build`，等於執行那個 repo 的 MSBuild 設定。只對你信任的 repo 跑。

## 開發

送出前跑這五個：

```bash
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo xtask lint
cargo test --workspace
cargo deny check
```

extractor 的測試：

```bash
dotnet test extractors/csharp/Digua.Extractor.CSharp.sln
```

`cargo xtask lint` 是這個 repo 自己的規則：不寫註解、函式名用動詞開頭、呼叫最多疊兩層、模組只往下 import 等等。規則的完整說明在 `.claude/skills/rust-coding/SKILL.md`。

## 文件在哪

- `docs/arc42/`：架構文件，從 `README.md` 的「什麼時候看」挑跟你有關的章讀
- `docs/arc42/09-architecture-decisions.md`：每個決定為什麼這樣選、付了什麼代價
- `docs/plans/`：設計當時的完整推導與實作計畫
- `CLAUDE.md`：給 AI agent 的指路表
