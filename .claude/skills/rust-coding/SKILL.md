---
name: rust-coding
description: 適用於在 digua 寫或改 Rust 程式時（crates/、xtask/）：新增或改型別、函式、模組、測試；決定程式放 core 還是 cli、放哪一層模組、怎麼拿到協作者、怎麼命名、怎麼拆函式；自審或 review Rust 的改動也照這份對。觸發語：寫 Rust、改 Rust、加函式、加型別、加模組、寫測試、命名、拆函式、相依方向、import、clippy、xtask lint、borrow checker。不適用：C# extractor（csharp-extractor-coding）。
---

# Rust 寫程式準則

照這六條寫。順序就是衝突時的優先順序。

**動手前**：先看 `docs/arc42/README.md` 的「什麼時候看」，讀跟這次有關的章。

## 1. 相依方向：core 不做 IO，模組只往下 import

- `digua-core` 只放純邏輯：JSON 進、JSON 出。不碰檔案、子 process、網路、環境變數、標準輸入輸出（clippy `disallowed_methods`、`disallowed_types` 擋）。
- 要用外面的能力，就在 `core` 定 trait，`cli` 實作，從建構函式傳進來。
- `digua-cli` 和 `xtask` 是 IO 層，crate 根檔案放行 `clippy::disallowed_methods`。`core` 不准放行。
- 判斷一段程式放哪：問「換掉 git、換掉 GitLab、換一種輸出格式時，這段要不要改？」要改就放 `cli`。
- **同一個 crate 裡，模組只准 import 比自己低層的模組**（`xtask lint` 的 `import_direction` 擋）。分層由低到高登記在 `xtask/src/module_layers.rs`，例如 `core` 是 `schema` → `merge`、`compare`、`link` → `graph` → `trace`。同層的兩個模組不能互相 import；需要共用的東西往下移到更低的層。
- 新增模組時，先在 `module_layers.rs` 登記它放哪一層；沒登記的模組 lint 會擋。

## 2. 協作者從外面傳進來

- 一個型別要用的協作者，從 `new` 的參數傳進來，型別裡不自己建。
- 可以直接建的只有值：struct、enum、集合、錯誤。
- 測試用「假的那一端」實作同一個 trait，不用 mock 套件。

## 3. 讓 AI 少卡在 borrow checker

- 不用 async：子 process 用 `std::process`，並行用 `rayon`。
- struct 不放引用，資料一律自己持有（`String`、`Vec`），不寫 `struct Foo<'a>`。編譯期常數表的 `&'static` 不算（arc42 9.11）。
- 圖用 `petgraph`，節點之間用 index 連結，不讓節點互相持有引用。
- 錯誤用 `Result` 往上傳；非測試程式碼不准 `unwrap`、`expect`、`panic!`（clippy 擋）。

## 4. 可讀性

**名字要一看就知道裝的是什麼。**

- 變數、參數、closure 參數取**內容**的全名：`changed_symbols`、`entrypoints_by_id`。
- 不用只講動作、型別或位置的名字：`result`、`data`、`items`、`rows`、`ids`、`tmp`、`x`。
- 集合用複數；`HashMap` 用 `xxx_by_yyy` 講清楚 key 是什麼。
- 單一字母的名字不准（clippy `min_ident_chars` 擋）。

**函式名動詞開頭，型別名講它是什麼；兩者都不夾介系詞**（`xtask lint` 擋）。

- 不用 `of`、`with`、`for`、`from`、`as`、`without`（`by` 可以；開頭的 `as_` 是 Rust 的轉換慣例，可以）。
- 同一種意思全專案用同一個動詞：可能沒有的用 `find_`（回 `Option`）、讀檔或跑外部程式用 `load_`、算出來的用 `compute_`、解析字串用 `parse_`、建立用 `new` 或 `create_`、只檢查不合格回 `Err` 的用 `ensure_`、檢查並回傳問題清單的用 `validate_`、補完整再交回的用 `resolve_`。不用 `check_`。
- 屬性類的 getter 不加前綴（`symbol.name()`），只收 `&self` 的函式不受動詞規則限制。用 key 取值的 `get()` 回 `Option`，跟標準庫一致（arc42 9.8）。
- 轉換照 Rust 慣例：`to_`、`into_`、`as_`；判斷用 `is_`、`has_`。
- 新的動詞加進 `xtask/src/verbs.rs`，不要為了過 lint 硬湊。
- 型別名不用籠統的字：`Manager`、`Common`、`Misc`、`Info`、`Wrapper`、`Family`、`Tally`、`Assembler`、`Coordinator`、`Merging`（`xtask lint` 擋）。

**上層只排步驟，每一步抽成有名字的函式**（`xtask lint` 與 clippy 擋）：

- 一個函式最多 15 個陳述式，測試 20 個。
- `if`／迴圈／`match` 最多疊 2 層。
- 複雜度最多 10。
- 呼叫最多疊兩層，中間結果先取名字：`f(g(x))` 可以，`f(g(h(x)))` 不行。方法串接 `a.b().c()` 不算疊；`Foo::new(...)`、`Some(...)`、`Ok(...)` 這類建構不算一層；closure 本體裡從頭算；巨集參數不算。
- 跨行的 closure 最多疊兩層；直接指定給變數的 closure 不算一層。
- 每一步之間空一行：連續的 `let` 結束後、`if`／`for`／`while`／`loop`／`match`／`return` 前後、最後的回傳運算式前各空一行；區塊的第一句、同一行的兩句不用。
- 往上提中間結果時注意會不會改到行為：`&&`、`||`、`?`、closure 裡面、有副作用的呼叫順序。這些地方改成抽一個有名字的函式。

**不寫註解**（`xtask lint` 擋）：

- `//`、`/* */` 一律不寫。
- doc comment（`///`、`//!`）只寫「是什麼」，一段最多 2 行、合計 160 字；不寫 `# Examples`、`# Errors` 這類段落。
- 「為什麼」先讓程式自己講（改名、抽函式、具名常數、測試名稱講出行為）。講不出來的，決策寫 arc42 第 9 章，債寫第 11 章，都標落點。

**不要多一層轉手**：只把呼叫原樣轉給別人的函式直接刪掉，呼叫端用本尊。

## 5. 一個型別一份責任

- 一個檔只放一個公開型別，檔名就是型別名的 snake_case；只給這個檔用的非公開小型別可以放同一個檔（`xtask lint` 擋）。
- 一個檔最多 400 行，不算空行（`xtask lint` 擋）。太大就照職責拆。
- 規則只寫一份；常數有名字、只定義一次；對照表和清單寫成程式碼，不嵌 JSON（要交給外部的 JSON Schema 除外）。
- 壞了要看得見：不吞錯誤；回傳 `None` 時呼叫端分得出「沒有」和「失敗」。

## 6. 測試：寫錯會紅、重構不紅

- 寫之前先講得出它擋哪一個錯。講不出來就不寫。
- 寫完把正式程式改壞成那個樣子，看到紅再改回來；之後交給 `cargo mutants` 定期掃。
- 拒絕的測試配一支對照組：擋的是那個條件，不是全部擋。
- 一個錯只放一層：比對、追蹤規則放 `core` 的單元測試；CLI 接線放端到端測試。
- golden test 用 `insta` 快照，快照變了要有人看過 diff 才接受（`cargo insta review`）。
- 講得出普遍性質的寫成 `proptest`；期待值不用正式程式算。
- 不寫「只驗不炸」「期待值用正式程式算」「同一個錯在同一層寫第二支」。
- 測試名稱講行為，不帶 issue 編號。
- 壞掉時使用者會抱怨的，寫成「功能 → 規則 → 例子」，放 `tests/specs/<功能>/<規則>.rs`；計算細節、格式契約、結構防線標一行 `//! 不是規則：計算細節`（arc42 9.155）。功能名從 `docs/test-specs/features.json` 挑：

```rust
//! 功能：從 SQL 找出讀寫哪張表
//! 規則：表名或欄位名有一段執行時才知道，那一段寫成 `*`；整個都不知道就不列

/// 表名是 `report_day_` 後面接變數：列成 `report_day_*`
#[test]
fn placeholder_in_table_name_becomes_a_wildcard() {
```

- 規則用到私有函式、搬不出去時留在原檔：一條規則一個 `#[cfg(test)] mod <規則>_tests`，跟 `mod tests` 平行，上面用 `///` 寫同樣兩行。

## 寫完自己對一次

- [ ] `core` 沒有 IO；協作者從 `new` 傳進來
- [ ] 新模組登記在 `module_layers.rs`；只 import 比自己低層的模組
- [ ] 沒有 `unwrap`、`expect`、`panic!`；沒有 struct 引用；沒有 async
- [ ] 名字講內容；函式名動詞開頭、沒有介系詞；型別名沒有籠統的字
- [ ] 上層只排步驟；每一步之間空一行
- [ ] 沒有註解；doc comment 只寫是什麼
- [ ] 每條新行為有會紅的測試，而且真的改壞過、看到紅
- [ ] 動到的型別先 grep 過 `docs/arc42/`；新的決策、債寫進第 9、11 章並標落點
- [ ] 本機跑過 CLAUDE.md 列的五個指令
