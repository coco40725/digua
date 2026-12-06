# 9. 架構決策

每一條四段：**決定 → 為什麼 → 代價 → 落點**。沒有代價那一段的決策不算寫完。

## 9.1 調度程式用 Rust

**決定**　`digua` 執行檔（調度、比對、影響追蹤、報告、發布）用 Rust 寫，編成 musl 靜態執行檔。

**為什麼**　digua 要在各種語言 repo 的 CI image 裡跑，那些 image 不一定有 JVM 或 .NET；靜態執行檔下載下來就能跑。程式主要由 AI 撰寫，Rust 編譯器嚴格，很多錯誤在編譯期就被擋下來。

**代價**　AI 卡在 borrow checker 時容易用 `.clone()`、`Rc<RefCell<>>` 硬繞，所以另外訂了不用 async、struct 不放引用、圖用 index 這幾條規則；編譯比 Go 慢；維護的人要讀得懂 Rust。

**落點**　`Cargo.toml`、`rust-toolchain.toml`、`.claude/skills/rust-coding/SKILL.md` 第 3 節

## 9.2 C# 用 Roslyn extractor，不用 SCIP

**決定**　C# 的呼叫圖、DI、入口點、DB 存取由同一個 Roslyn extractor 一次產出。SCIP 留給之後沒有補充 extractor 的語言。

**為什麼**　DI、入口點、DB 本來就要靠 Roslyn；Roslyn 已經拿到完整的 Compilation，再跑 scip-dotnet 等於編譯兩次，兩邊的 symbol 還要對齊。SCIP 只記錄「引用」，分不出是不是「呼叫」，完整呼叫樹需要精確的呼叫邊。

**代價**　第一版沒有實際走過「SCIP 轉成快照」這條路。快照 schema 設計時要把 SCIP 的資料模型（symbol、定義位置、引用位置、實作關係）納入，不然之後接 Python 時得改 schema。

**落點**　`schemas/snapshot.schema.json`、`extractors/csharp/`（PoC 時建立）

## 9.3 extractor 是獨立 process

**決定**　extractor 跟 `digua` 分開，用 stdin／stdout 交換 JSON；log 走 stderr，失敗時 exit code 非 0。

**為什麼**　extractor 會載入 SDK 的 Roslyn 和被分析的專案，放在同一個 process 容易組件衝突；卡住或 crash 時可以設 timeout 直接砍掉，報告照樣產出。之後其他語言的 extractor 照同一個協定接上。

**代價**　多一層序列化；兩邊的型別各寫一份，要靠 schema 和測試保證一致。

**落點**　`schemas/extractor-request.schema.json`、`crates/cli/src/runner.rs`（之後建立）

## 9.4 DI 先做靜態掃描，不執行 app

**決定**　DI 註冊用 Roslyn 掃 `AddScoped<I, T>()` 這類呼叫取得，不像 Projections 那樣實際啟動 app。

**為什麼**　執行 app 的啟動程式碼需要設定檔、環境變數，甚至會嘗試連 DB；CI 裡失敗的原因多、速度慢。

**代價**　掃不到用反射或 Scrutor 動態掃描組件的註冊，這些介面呼叫會標成 `ambiguous` 或 `unresolved`。

**落點**　`extractors/csharp/`（PoC 時建立）

## 9.5 SQL 解析放在 Rust

**決定**　extractor 只輸出還原好的 SQL 字串（含佔位符），由 `digua-core` 用 `sqlparser`（MySQL dialect）解析出操作類型和表名。

**為什麼**　之後 Python、Go 的 SQL 字串可以共用同一套解析器。

**代價**　extractor 和 `digua` 之間多傳一段文字；佔位符的格式成為兩邊的合約。

**落點**　`crates/core/src/sql/`（之後建立）

## 9.6 呼叫樹存成子圖，不存成樹

**決定**　`impact.json` 的呼叫樹存成節點和邊的子圖；HTML 報告點開時才展開成樹。

**為什麼**　同一個 method 被很多地方呼叫時，存成樹會重複展開，檔案大小會爆掉。

**代價**　報告產生器要自己處理展開和循環（遞迴時標「循環」，不再往下）。

**落點**　`schemas/impact.schema.json`、`crates/cli/src/report/`（之後建立）

## 9.7 Compilation 用 build 重播，不用 MSBuildWorkspace

**決定**　照 Projections 的 .NET helper：跑專案自己的 `dotnet build`，用 `-getItem:CscCommandLineArgs` 拿到 csc 參數，再用該 SDK 自帶的 Roslyn 重建 Compilation。

**為什麼**　`MSBuildWorkspace` 常遇到 MSBuild 版本衝突和載入失敗；build 重播拿到的 Compilation 跟真正編譯時一模一樣，source generator 也會跑。

**代價**　需要 .NET SDK 8.0.100 以上（`-getItem` 需要 MSBuild 17.8）；`net462` 這類無法在 Linux build 的專案分析不到。

**落點**　`extractors/csharp/`（PoC 時建立）；參考 githubnext/projections `packages/extractors/dotnet-support/`（MIT）

## 9.8 命名照 Rust 慣例，不照 C# 的 Get／Find 規則

**決定**　Rust 這邊：屬性類的 getter 不加前綴、可能沒有的用 `find_` 回 `Option`、用 key 取值的 `get()` 回 `Option`。C# extractor 照 .NET 慣例。

**為什麼**　作者在 C# 專案的規則是「`Get` 一定拿得到」，但 Rust 標準庫的 `get()` 意思剛好相反（回 `Option`）。開源後讀者多半熟悉 Rust 慣例，照 C# 規則會誤導。

**代價**　兩種語言的命名規則不同，在兩邊之間切換時要留意。

**落點**　`.claude/skills/rust-coding/SKILL.md` 第 4 節、`xtask/src/rules/function_naming.rs`

## 9.9 關掉 clippy 的 missing_errors_doc、missing_panics_doc

**決定**　`Cargo.toml` 的 `[workspace.lints.clippy]` 把這兩條設成 `allow`。

**為什麼**　它們要求 doc comment 寫 `# Errors`、`# Panics` 段落，跟「doc comment 只寫是什麼、最多 2 行」衝突。

**代價**　函式會回哪些錯誤，只能從回傳的錯誤型別看，doc 裡不會寫。

**落點**　`Cargo.toml` 的 `[workspace.lints.clippy]`

## 9.10 巢狀門檻設 3

**決定**　`clippy.toml` 的 `excessive-nesting-threshold = 3`。

**為什麼**　規則是「`if`／迴圈／`match` 最多疊 2 層」。實測（2026-12-06，clippy 1.100.1）：`if` 疊 2 層不紅、疊 3 層紅，門檻 3 剛好對上。

**代價**　clippy 的算法跟 C# 那邊自寫的 analyzer 不完全相同（它算的是區塊深度），邊界情況可能有出入；升 Rust 版本時要重測一次。

**落點**　`clippy.toml`

## 9.11 模組分層表用 `&'static` 常數

**決定**　`xtask/src/crate_layers.rs` 的 `CrateLayers` 用 `&'static str` 和 `&'static [...]` 欄位，寫成編譯期常數表。

**為什麼**　分層表是寫死在程式裡的設定，`&'static` 指向編譯期就存在的字串，不會有「誰活得比較久」的問題。改成 `String`、`Vec` 就不能寫成 `const`。

**代價**　「struct 不放引用」這條規則多了一個例外，只限編譯期常數表。

**落點**　`xtask/src/crate_layers.rs` 的 `CrateLayers`、`xtask/src/module_layers.rs` 的 `MODULE_LAYERS`、`.claude/skills/rust-coding/SKILL.md` 第 3 節
