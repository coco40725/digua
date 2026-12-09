> 2026-12-09：已完成。repo 骨架、規則設定、arc42 和 `cargo xtask lint` 都已經在 main 上。

# digua 地基 實作計畫

> **執行指示：** 使用 executing-plans 技能逐任務執行此計畫。

**目標：** 在寫任何業務程式之前，把 repo 骨架、規則設定、給 AI 的指路文件、arc42 和 `cargo xtask lint` 建好，讓之後每一行程式從一開始就被規則管著。

**架構：** Rust workspace 有三個成員：`crates/core`（純邏輯）、`crates/cli`（IO）、`xtask`（專案內部工具）。規則分三層擋：Cargo 擋相依方向、clippy 擋它有的規則、`cargo xtask lint` 用 `ra_ap_syntax` 擋 clippy 沒有的規則。CI 用 GitHub Actions 依序跑 fmt、clippy、xtask lint、test、deny。

**技術棧：** Rust 1.100.1（edition 2024）、clippy、rustfmt、cargo-deny、`ra_ap_syntax` 0.0.369、GitHub Actions

**依據：** `docs/plans/2026-12-06-digua-design.md` 第 6、7 節

---

## 開始之前

- repo：`/home/coco40725/coco_woarkspace/digua`，branch `main`，remote `git@github.com:coco40725/digua.git`
- 以下指令都在 repo 根目錄執行
- commit 訊息照作者習慣：Conventional Commits 前綴，內文用繁體中文，結尾加 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
- 程式碼不寫註解（設計文件第 6 節）；計畫裡的程式碼都照這條寫
- `ra_ap_syntax` 是 rust-analyzer 內部 API 的發布版，每週更新、不保證相容。計畫鎖定 `=0.0.369`；編譯不過時，以 https://docs.rs/ra_ap_syntax/0.0.369 為準修正，不要升版

---

### 任務 0：安裝工具鏈

**步驟 1：安裝 rustup（不指定預設 toolchain）**

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --default-toolchain none --profile minimal
source "$HOME/.cargo/env"
rustup --version
```

預期：印出 rustup 版本。

**步驟 2：確認 C linker 存在**

```bash
command -v cc
```

預期：`/usr/bin/cc`。沒有的話請使用者裝 `build-essential`，不要自己用 sudo。

**步驟 3：安裝 cargo-deny**

```bash
cargo +1.100.1 install --locked cargo-deny
cargo deny --version
```

`+1.100.1` 會讓 rustup 先下載這個版本的 toolchain。預期：印出 cargo-deny 版本。

---

### 任務 1：Workspace 骨架

**檔案：**
- 建立：`Cargo.toml`、`rust-toolchain.toml`、`rustfmt.toml`、`.gitignore`、`.editorconfig`
- 建立：`crates/core/Cargo.toml`、`crates/core/src/lib.rs`
- 建立：`crates/cli/Cargo.toml`、`crates/cli/src/main.rs`

**步驟 1：`rust-toolchain.toml`**

```toml
[toolchain]
channel = "1.100.1"
components = ["rustfmt", "clippy"]
profile = "minimal"
```

**步驟 2：`Cargo.toml`（先不放 lint，任務 2 再加）**

```toml
[workspace]
resolver = "3"
members = ["crates/*"]

[workspace.package]
version = "0.1.0"
edition = "2024"
rust-version = "1.100"
publish = false
```

**步驟 3：`rustfmt.toml`**

```toml
edition = "2024"
```

**步驟 4：`.gitignore`**

```gitignore
/target
**/bin/
**/obj/
/mutants.out*
*.pending-snap
```

**步驟 5：`.editorconfig`**

```ini
root = true

[*]
charset = utf-8
end_of_line = lf
insert_final_newline = true
trim_trailing_whitespace = true
indent_style = space
indent_size = 2

[*.{rs,cs,csx}]
indent_size = 4

[*.md]
trim_trailing_whitespace = false
```

C# 的命名和 analyzer 設定等 PoC 建 extractor 時再加。

**步驟 6：`crates/core/Cargo.toml`**

```toml
[package]
name = "digua-core"
version.workspace = true
edition.workspace = true
rust-version.workspace = true
publish.workspace = true

[dependencies]
```

**步驟 7：`crates/core/src/lib.rs`**

```rust
//! digua 的純邏輯：快照比對、影響追蹤、SQL 解析。
```

**步驟 8：`crates/cli/Cargo.toml`**

```toml
[package]
name = "digua-cli"
version.workspace = true
edition.workspace = true
rust-version.workspace = true
publish.workspace = true

[[bin]]
name = "digua"
path = "src/main.rs"

[dependencies]
digua-core = { path = "../core" }
```

**步驟 9：`crates/cli/src/main.rs`**

```rust
fn main() {}
```

**步驟 10：驗證**

```bash
cargo build --workspace
cargo fmt --all --check
ls target/debug/digua
```

預期：build 成功、fmt 沒有輸出、`target/debug/digua` 存在。

**步驟 11：提交**

```bash
git add Cargo.toml Cargo.lock rust-toolchain.toml rustfmt.toml .gitignore .editorconfig crates
git commit -m "build: 建立 Rust workspace 骨架，core 與 cli 兩個 crate"
```

---

### 任務 2：clippy 與 cargo-deny 設定

**檔案：**
- 修改：`Cargo.toml`
- 修改：`crates/core/Cargo.toml`、`crates/cli/Cargo.toml`
- 建立：`clippy.toml`、`deny.toml`

**步驟 1：`Cargo.toml` 加上 workspace lints**

在檔案最後加：

```toml
[workspace.lints.rust]
unsafe_code = "forbid"

[workspace.lints.clippy]
all = { level = "deny", priority = -1 }
pedantic = { level = "warn", priority = -1 }
missing_errors_doc = "allow"
missing_panics_doc = "allow"
unwrap_used = "deny"
expect_used = "deny"
panic = "deny"
excessive_nesting = "deny"
cognitive_complexity = "deny"
min_ident_chars = "deny"
```

`missing_errors_doc`、`missing_panics_doc` 關掉，是因為它們要求在 doc comment 寫 `# Errors` 段落，跟「doc comment 最多 2 行」衝突。這個取捨在任務 4 寫進 arc42 第 9 章。

**步驟 2：兩個 crate 都繼承 workspace lints**

在 `crates/core/Cargo.toml` 和 `crates/cli/Cargo.toml` 最後各加：

```toml
[lints]
workspace = true
```

**步驟 3：`clippy.toml`**

```toml
allow-unwrap-in-tests = true
allow-expect-in-tests = true
allow-panic-in-tests = true
excessive-nesting-threshold = 3
cognitive-complexity-threshold = 10
min-ident-chars-threshold = 1
allowed-idents-below-min-chars = []

disallowed-types = [
  { path = "std::fs::File", reason = "core 不做 IO，檔案讀寫放 cli" },
  { path = "std::fs::OpenOptions", reason = "core 不做 IO，檔案讀寫放 cli" },
  { path = "std::process::Command", reason = "core 不做 IO，子 process 放 cli" },
  { path = "std::net::TcpStream", reason = "core 不做 IO，網路放 cli" },
  { path = "std::net::TcpListener", reason = "core 不做 IO，網路放 cli" },
  { path = "std::net::UdpSocket", reason = "core 不做 IO，網路放 cli" },
]

disallowed-methods = [
  { path = "std::fs::read", reason = "core 不做 IO，檔案讀寫放 cli" },
  { path = "std::fs::read_to_string", reason = "core 不做 IO，檔案讀寫放 cli" },
  { path = "std::fs::read_dir", reason = "core 不做 IO，檔案讀寫放 cli" },
  { path = "std::fs::write", reason = "core 不做 IO，檔案讀寫放 cli" },
  { path = "std::fs::create_dir_all", reason = "core 不做 IO，檔案讀寫放 cli" },
  { path = "std::fs::remove_file", reason = "core 不做 IO，檔案讀寫放 cli" },
  { path = "std::fs::remove_dir_all", reason = "core 不做 IO，檔案讀寫放 cli" },
  { path = "std::fs::copy", reason = "core 不做 IO，檔案讀寫放 cli" },
  { path = "std::fs::rename", reason = "core 不做 IO，檔案讀寫放 cli" },
  { path = "std::fs::metadata", reason = "core 不做 IO，檔案讀寫放 cli" },
  { path = "std::env::var", reason = "core 不讀環境，設定由 cli 傳進來" },
  { path = "std::env::vars", reason = "core 不讀環境，設定由 cli 傳進來" },
  { path = "std::env::args", reason = "core 不讀環境，設定由 cli 傳進來" },
  { path = "std::io::stdin", reason = "core 不做 IO，標準輸入輸出放 cli" },
  { path = "std::io::stdout", reason = "core 不做 IO，標準輸入輸出放 cli" },
  { path = "std::io::stderr", reason = "core 不做 IO，標準輸入輸出放 cli" },
]
```

clippy 只讀一份 `clippy.toml`，所以禁止清單放在根目錄、對全部 crate 生效；負責 IO 的 `cli` 和 `xtask` 在自己的 crate 根檔案明確放行（步驟 4、任務 5）。

**步驟 4：`cli` 放行 IO**

`crates/cli/src/main.rs` 改成：

```rust
#![allow(clippy::disallowed_methods, clippy::disallowed_types)]

fn main() {}
```

**步驟 5：`deny.toml`**

```toml
[graph]
all-features = true

[advisories]
version = 2
yanked = "deny"

[licenses]
version = 2
confidence-threshold = 0.9
allow = [
  "MIT",
  "Apache-2.0",
  "Apache-2.0 WITH LLVM-exception",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "ISC",
  "Unicode-3.0",
  "Zlib",
]

[licenses.private]
ignore = true

[bans]
multiple-versions = "warn"
wildcards = "deny"

[sources]
unknown-registry = "deny"
unknown-git = "deny"
```

**步驟 6：驗證乾淨的狀態會過**

```bash
cargo clippy --workspace --all-targets -- -D warnings
cargo deny check
```

預期：兩個都通過。

**步驟 7：驗證規則真的會紅（改壞再改回）**

暫時把 `crates/core/src/lib.rs` 改成：

```rust
//! digua 的純邏輯：快照比對、影響追蹤、SQL 解析。

pub fn load_text() -> String {
    std::fs::read_to_string("x").unwrap_or_default()
}

pub fn compute_level(value: u8) -> u8 {
    if value > 1 {
        if value > 2 {
            if value > 3 {
                return 3;
            }
        }
    }

    0
}

pub fn compute_sum(a: u8) -> u8 {
    a
}
```

```bash
cargo clippy -p digua-core -- -D warnings
```

預期：至少三個錯誤：`disallowed_methods`（`std::fs::read_to_string`）、`excessive_nesting`、`min_ident_chars`（`a`）。

- 如果 `excessive_nesting` 沒有紅：把 `excessive-nesting-threshold` 調成 2 再跑。目標是「`if` 疊 3 層會紅、2 層不紅」：把最內層的 `if` 拿掉再跑一次，確認不紅。最後的門檻值記下來，任務 4 寫進 arc42
- 確認完把 `lib.rs` 改回步驟前的一行內容

```bash
git diff --stat crates/core/src/lib.rs
```

預期：沒有差異。

**步驟 8：提交**

```bash
git add Cargo.toml crates/core/Cargo.toml crates/cli/Cargo.toml crates/cli/src/main.rs clippy.toml deny.toml
git commit -m "build: 加上 clippy 規則與 cargo-deny，core 禁止 IO"
```

---

### 任務 3：CLAUDE.md 與 skill

**檔案：**
- 建立：`CLAUDE.md`
- 建立：`.claude/skills/rust-coding/SKILL.md`
- 建立：`.claude/skills/csharp-extractor-coding/SKILL.md`
- 修改：`docs/plans/2026-12-06-digua-design.md`（目錄樹拿掉 `speak-human-tw`）

**步驟 1：`CLAUDE.md`**

```markdown
# CLAUDE.md

規則寫在各自的 skill，這裡只指路。

**動手前先讀架構文件的目錄**：`docs/arc42/README.md`，照「什麼時候看」只讀跟這次有關的章。程式不寫註解，「為什麼這樣」都在 arc42。

| 什麼時候 | 照哪一份 |
|---|---|
| 寫或改 Rust（`crates/`、`xtask/`），review Rust 的改動也照這份 | `rust-coding` |
| 寫或改 C# extractor（`extractors/csharp/`） | `csharp-extractor-coding` |
| 寫任何給人讀的文字（文件、skill、commit 內文、PR 描述與回覆）：自己寫的直接照規則寫好交出來；數字、路徑、指令、專有名詞不能因為改寫而改掉 | `speak-human-tw`（使用者層級安裝的 skill，不放在這個 repo） |
| 新的架構決策、留下的技術債 | `docs/arc42/09-architecture-decisions.md`、`docs/arc42/11-risks-and-technical-debt.md`，每條都寫落點 |
| 改一個型別或函式之前 | `grep -rn <名稱> docs/arc42/`，有提到就讀那一段；改到它講的行為，同一個 commit 一起改 arc42 |

送出前本機跑一次：

| 指令 | 擋什麼 |
|---|---|
| `cargo fmt --all --check` | 排版 |
| `cargo clippy --workspace --all-targets -- -D warnings` | clippy 規則、core 禁止 IO |
| `cargo xtask lint` | 註解、空行、陳述式數、呼叫疊層、命名、一檔一型別 |
| `cargo test --workspace` | 測試 |
| `cargo deny check` | 套件授權與已知漏洞 |
```

**步驟 2：`.claude/skills/rust-coding/SKILL.md`**

```markdown
---
name: rust-coding
description: 適用於在 digua 寫或改 Rust 程式時（crates/、xtask/）：新增或改型別、函式、模組、測試；決定程式放 core 還是 cli、怎麼拿到協作者、怎麼命名、怎麼拆函式；自審或 review Rust 的改動也照這份對。觸發語：寫 Rust、改 Rust、加函式、加型別、寫測試、命名、拆函式、clippy、xtask lint、borrow checker。不適用：C# extractor（csharp-extractor-coding）。
---

# Rust 寫程式準則

照這六條寫。順序就是衝突時的優先順序。

**動手前**：先看 `docs/arc42/README.md` 的「什麼時候看」，讀跟這次有關的章。

## 1. 相依方向：core 不做 IO

- `digua-core` 只放純邏輯：JSON 進、JSON 出。不碰檔案、子 process、網路、環境變數、標準輸入輸出（clippy `disallowed_methods`、`disallowed_types` 擋）。
- 要用外面的能力，就在 `core` 定 trait，`cli` 實作，從建構函式傳進來。
- `digua-cli` 和 `xtask` 是 IO 層，crate 根檔案放行 `clippy::disallowed_methods`。`core` 不准放行。
- 判斷一段程式放哪：問「換掉 git、換掉 GitLab、換一種輸出格式時，這段要不要改？」要改就放 `cli`。

## 2. 協作者從外面傳進來

- 一個型別要用的協作者，從 `new` 的參數傳進來，型別裡不自己建。
- 可以直接建的只有值：struct、enum、集合、錯誤。
- 測試用「假的那一端」實作同一個 trait，不用 mock 套件。

## 3. 讓 AI 少卡在 borrow checker

- 不用 async：子 process 用 `std::process`，並行用 `rayon`。
- struct 不放引用，資料一律自己持有（`String`、`Vec`），不寫 `struct Foo<'a>`。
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

## 寫完自己對一次

- [ ] `core` 沒有 IO；協作者從 `new` 傳進來
- [ ] 沒有 `unwrap`、`expect`、`panic!`；沒有 struct 引用；沒有 async
- [ ] 名字講內容；函式名動詞開頭、沒有介系詞；型別名沒有籠統的字
- [ ] 上層只排步驟；每一步之間空一行
- [ ] 沒有註解；doc comment 只寫是什麼
- [ ] 每條新行為有會紅的測試，而且真的改壞過、看到紅
- [ ] 動到的型別先 grep 過 `docs/arc42/`；新的決策、債寫進第 9、11 章並標落點
- [ ] 本機跑過 CLAUDE.md 列的五個指令
```

**步驟 3：`.claude/skills/csharp-extractor-coding/SKILL.md`**

```markdown
---
name: csharp-extractor-coding
description: 適用於在 digua 寫或改 C# extractor 時（extractors/csharp/）：build 重播、Roslyn 走訪、DI 掃描、入口點、SQL 還原、fixture 測試。觸發語：寫 extractor、改 extractor、Roslyn、build 重播、fixture、快照 schema。不適用：Rust（rust-coding）。
---

# C# extractor 寫程式準則

## 跟 Rust 相同的部分

可讀性、不寫註解、上層只排步驟、測試原則，跟 `rust-coding` 第 4、6 節相同，照那份寫。C# 的對應寫法：

- XML doc（`///`）只寫是什麼，一段最多 2 行、160 字，不用 `<remarks>`、`<example>`。
- 方法最多 15 個陳述式（測試 20 個）、巢狀最多 2 層。
- 方法名動詞開頭；可能沒有的用 `Find`（回 nullable），一定拿得到的用 `Get`。C# 這邊照 .NET 慣例，跟 Rust 那邊的 getter 規則不同（arc42 9.8）。

## extractor 特有的規則

- extractor 是獨立 process：stdin 收一份 request JSON，stdout 只輸出一份快照 JSON，log 一律寫 stderr，失敗時 exit code 非 0。
- 輸出必須符合 `schemas/snapshot.schema.json`；測試用 schema 驗證產出的快照。
- 某個專案 build 失敗時，那個專案標 `skipped` 並附錯誤摘要，其他專案照常分析，不整份失敗。
- 追不到的地方寫進 `unresolved`，附原因；不准默默略過。
- 每種要抽的情況有一個 fixture 專案（`fixtures/csharp/<情況>/`），預期結果是快照檔。

## 細節之後補

Roslyn 載入方式、DI 掃描、入口點判斷的寫法，等 PoC 建 extractor 時補進這份。
```

**步驟 4：修正設計文件的目錄樹**

`docs/plans/2026-12-06-digua-design.md` 第 6 節目錄樹裡，把

```
│   ├── csharp-extractor-coding/ # C# extractor 寫程式準則
│   └── speak-human-tw/         # 給人讀的文字
```

改成

```
│   └── csharp-extractor-coding/ # C# extractor 寫程式準則
```

再把〈CLAUDE.md 和 skill〉那張表的 `speak-human-tw skill` 那一列，後面補上「（使用者層級安裝，第三方授權，不放進 repo）」。

**步驟 5：驗證**

```bash
grep -n 'speak-human-tw' docs/plans/2026-12-06-digua-design.md CLAUDE.md
ls .claude/skills
```

預期：設計文件裡只剩表格那一列提到 `speak-human-tw`；`.claude/skills` 只有 `csharp-extractor-coding`、`rust-coding`。

**步驟 6：提交**

```bash
git add CLAUDE.md .claude docs/plans/2026-12-06-digua-design.md
git commit -m "docs: CLAUDE.md 指路表與 rust-coding、csharp-extractor-coding 兩份 skill"
```

---

### 任務 4：arc42 骨架

**檔案：**
- 建立：`docs/arc42/README.md`
- 建立：`docs/arc42/01-introduction-and-goals.md` 到 `docs/arc42/12-glossary.md`，共 12 個檔

每一章的內容都從設計文件搬，不新增設計。設計文件有寫的就濃縮過來，沒有寫的章只放一句「尚未有內容」，不要自己編。

**步驟 1：`docs/arc42/README.md`**

```markdown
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
| [5. 建構區塊視圖](05-building-block-view.md) | `digua-core`、`digua-cli`、`xtask`、C# extractor、schemas | 新增模組或型別，不確定放哪 |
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
```

**步驟 2：`docs/arc42/09-architecture-decisions.md`**

```markdown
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

**落點**　`.claude/skills/rust-coding/SKILL.md` 第 4 節、`xtask/src/rules/function_naming.rs`（任務 10 建立）

## 9.9 關掉 clippy 的 missing_errors_doc、missing_panics_doc

**決定**　`Cargo.toml` 的 `[workspace.lints.clippy]` 把這兩條設成 `allow`。

**為什麼**　它們要求 doc comment 寫 `# Errors`、`# Panics` 段落，跟「doc comment 只寫是什麼、最多 2 行」衝突。

**代價**　函式會回哪些錯誤，只能從回傳的錯誤型別看，doc 裡不會寫。

**落點**　`Cargo.toml` 的 `[workspace.lints.clippy]`
```

任務 2 步驟 7 最後定下的 `excessive-nesting-threshold` 值，補進 9.9 後面成為 9.10（決定：門檻值；為什麼：「`if` 疊 3 層紅、2 層不紅」的實測；代價：clippy 的算法跟原本參考的 analyzer 不完全相同；落點：`clippy.toml`）。

**步驟 3：`docs/arc42/11-risks-and-technical-debt.md`**

```markdown
# 11. 風險與技術債

依「撞上時會不會有人知道」排序，無聲的排前面。

## 無聲的

### 11.1 靜態分析追不到的呼叫，看起來像沒有影響

reflection、event、delegate、跨服務的 HTTP 和 Kafka 呼叫，靜態分析追不到。報告會把已知的斷點列出來，但沒被辨識成斷點的，就只是一條沒畫出來的邊。

**落點**　`unresolved` 的原因清單（`schemas/snapshot.schema.json`）

### 11.2 DI 動態註冊

用反射或 Scrutor 掃描組件註冊的服務，靜態掃描抓不到（9.4）。介面呼叫會變成 `ambiguous` 或 `unresolved`。

**落點**　`extractors/csharp/`（PoC 時建立）

## 會被看見的

### 11.3 舊版 .NET 專案分析不到

`net462` 這類無法在 Linux build 的專案，報告會標成略過（9.7）。

### 11.4 `ra_ap_syntax` 不保證相容

`xtask` 用的是 rust-analyzer 內部 API 的發布版，鎖在 `=0.0.369`。升版時規則的實作可能要跟著改。

**落點**　`xtask/Cargo.toml`
```

**步驟 4：其餘 10 章**

每章一個檔，標題照 README 的章名。內容規則：

| 檔案 | 從設計文件搬什麼 |
|---|---|
| `01-introduction-and-goals.md` | 〈目標〉的四個需求、「只列事實不下結論」、〈名字由來〉 |
| `02-constraints.md` | .NET SDK 8.0.100 以上、Linux CI、執行檔不依賴 runtime、`allow_failure: true` 不擋 merge |
| `03-system-scope-and-context.md` | 第 1 節的架構圖改成 Mermaid `flowchart`：CI → digua → extractor → 被分析的 repo；digua → GitLab／GitHub |
| `04-solution-strategy.md` | 快照 → 比對 → 影響追蹤 → 報告；兩層 extractor（C# 一手包辦，其他語言 SCIP 加補充） |
| `05-building-block-view.md` | 第 6 節目錄樹與 crate 分工；`core` 不做 IO |
| `06-runtime-view.md` | `analyze` 五個步驟、`publish` 一個步驟，用 Mermaid `sequenceDiagram` |
| `07-deployment-view.md` | 第 6 節〈發布方式〉 |
| `08-crosscutting-concepts.md` | JSON Schema 是唯一依據；coverage 與斷點；不下結論；extractor 會執行 repo 的 build，等於執行 repo 的程式碼 |
| `10-quality-requirements.md` | 第 9 節 PoC 驗收 |
| `12-glossary.md` | snapshot、symbol、edge、resolution、entrypoint、breakpoint（`unresolved`）、coverage、fixture |

**步驟 5：驗證**

```bash
ls docs/arc42 | wc -l
grep -c '^## 9\.' docs/arc42/09-architecture-decisions.md
```

預期：`13`（12 章＋README）；第 9 章的決策數至少 `9`。

再逐一打開 README 的 12 個連結，確認檔名都對得上。

**步驟 6：提交**

```bash
git add docs/arc42
git commit -m "docs: arc42 十二章骨架，第 9 章寫入設計階段的九條決策"
```

---

### 任務 5：xtask 骨架

**檔案：**
- 建立：`.cargo/config.toml`
- 建立：`xtask/Cargo.toml`
- 建立：`xtask/src/main.rs`、`xtask/src/lib.rs`
- 建立：`xtask/src/violation.rs`、`xtask/src/source_kind.rs`、`xtask/src/line_index.rs`、`xtask/src/parsed_source.rs`
- 建立：`xtask/src/rules.rs`（目前沒有規則）
- 建立：`xtask/tests/lint_runner.rs`
- 修改：`Cargo.toml`（members 加 `xtask`）

**步驟 1：`.cargo/config.toml`**

```toml
[alias]
xtask = "run --quiet --package xtask --"
```

**步驟 2：`Cargo.toml` 的 members 改成**

```toml
members = ["crates/*", "xtask"]
```

**步驟 3：`xtask/Cargo.toml`**

```toml
[package]
name = "xtask"
version.workspace = true
edition.workspace = true
rust-version.workspace = true
publish.workspace = true

[dependencies]
ra_ap_syntax = "=0.0.369"

[lints]
workspace = true
```

**步驟 4：`xtask/src/violation.rs`**

```rust
/// 一條規則在某一行找到的違規。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Violation {
    pub rule: String,
    pub line: usize,
    pub message: String,
}

impl Violation {
    pub fn new(rule: &str, line: usize, message: String) -> Self {
        Self {
            rule: rule.to_owned(),
            line,
            message,
        }
    }
}
```

**步驟 5：`xtask/src/source_kind.rs`**

```rust
/// 原始碼是正式程式還是測試，決定陳述式上限與檔案行數規則。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SourceKind {
    Production,
    Test,
}

impl SourceKind {
    pub fn detect(relative_path: &str) -> Self {
        if relative_path.contains("/tests/") {
            return Self::Test;
        }

        Self::Production
    }
}
```

**步驟 6：`xtask/src/line_index.rs`**

```rust
/// 把位元組位置換成從 1 起算的行號。
pub struct LineIndex {
    newline_offsets: Vec<usize>,
}

impl LineIndex {
    pub fn new(text: &str) -> Self {
        let newline_offsets = text.match_indices('\n').map(|(offset, _)| offset).collect();

        Self { newline_offsets }
    }

    pub fn locate_line(&self, offset: usize) -> usize {
        let preceding_newlines = self.newline_offsets.partition_point(|newline| *newline < offset);

        preceding_newlines + 1
    }
}
```

**步驟 7：`xtask/src/parsed_source.rs`**

```rust
use ra_ap_syntax::{AstNode, Edition, SourceFile, SyntaxNode};

use crate::line_index::LineIndex;
use crate::source_kind::SourceKind;

/// 一個解析好的 Rust 原始檔，連同它的路徑、種類與行號對照。
pub struct ParsedSource {
    pub relative_path: String,
    pub text: String,
    pub kind: SourceKind,
    pub file: SourceFile,
    pub lines: LineIndex,
}

impl ParsedSource {
    pub fn parse(relative_path: &str, text: &str) -> Self {
        let file = SourceFile::parse(text, Edition::Edition2024).tree();

        Self {
            relative_path: relative_path.to_owned(),
            text: text.to_owned(),
            kind: SourceKind::detect(relative_path),
            file,
            lines: LineIndex::new(text),
        }
    }

    pub fn locate_node_line(&self, node: &SyntaxNode) -> usize {
        let offset = usize::from(node.text_range().start());

        self.lines.locate_line(offset)
    }

    pub fn root(&self) -> SyntaxNode {
        self.file.syntax().clone()
    }
}
```

`Edition` 如果不在 `ra_ap_syntax` 根目錄，改成 `ra_ap_syntax::Edition` 在 docs.rs 上的實際路徑；`SourceFile::parse` 的參數也以 0.0.369 的簽章為準。

**步驟 8：`xtask/src/rules.rs`**

```rust
use crate::parsed_source::ParsedSource;
use crate::violation::Violation;

pub fn collect_violations(source: &ParsedSource) -> Vec<Violation> {
    Vec::new()
}
```

之後每加一條規則，就在這裡串一個呼叫。

**步驟 9：`xtask/src/lib.rs`**

```rust
//! digua 的專案內部工具：`cargo xtask lint` 檢查 clippy 管不到的寫法規則。
#![allow(clippy::disallowed_methods, clippy::disallowed_types)]

pub mod line_index;
pub mod parsed_source;
pub mod rules;
pub mod source_kind;
pub mod violation;

use parsed_source::ParsedSource;
use violation::Violation;

pub fn lint_text(relative_path: &str, text: &str) -> Vec<Violation> {
    let source = ParsedSource::parse(relative_path, text);

    rules::collect_violations(&source)
}
```

**步驟 10：`xtask/src/main.rs`**

```rust
#![allow(clippy::disallowed_methods, clippy::disallowed_types)]

use std::path::{Path, PathBuf};
use std::process::ExitCode;

const LINTED_DIRECTORIES: [&str; 2] = ["crates", "xtask"];

fn main() -> ExitCode {
    let command = std::env::args().nth(1).unwrap_or_default();

    if command != "lint" {
        eprintln!("用法：cargo xtask lint");

        return ExitCode::FAILURE;
    }

    run_lint()
}

fn run_lint() -> ExitCode {
    let workspace_root = Path::new(env!("CARGO_MANIFEST_DIR")).join("..");
    let source_paths = collect_rust_sources(&workspace_root);
    let violation_count: usize = source_paths
        .iter()
        .map(|source_path| report_file(&workspace_root, source_path))
        .sum();

    if violation_count > 0 {
        eprintln!("xtask lint：{violation_count} 個違規");

        return ExitCode::FAILURE;
    }

    ExitCode::SUCCESS
}

fn collect_rust_sources(workspace_root: &Path) -> Vec<PathBuf> {
    let mut source_paths = Vec::new();

    for directory in LINTED_DIRECTORIES {
        walk_directory(&workspace_root.join(directory), &mut source_paths);
    }

    source_paths.sort();

    source_paths
}

fn walk_directory(directory: &Path, source_paths: &mut Vec<PathBuf>) {
    let Ok(entries) = std::fs::read_dir(directory) else {
        return;
    };

    for entry_path in entries.flatten().map(|entry| entry.path()) {
        if entry_path.is_dir() {
            walk_directory(&entry_path, source_paths);
        } else if entry_path.extension().is_some_and(|extension| extension == "rs") {
            source_paths.push(entry_path);
        }
    }
}

fn report_file(workspace_root: &Path, source_path: &Path) -> usize {
    let relative_path = describe_relative_path(workspace_root, source_path);
    let Ok(text) = std::fs::read_to_string(source_path) else {
        eprintln!("{relative_path}：讀不到檔案");

        return 1;
    };
    let violations = xtask::lint_text(&relative_path, &text);

    for violation in &violations {
        eprintln!("{relative_path}:{}: [{}] {}", violation.line, violation.rule, violation.message);
    }

    violations.len()
}

fn describe_relative_path(workspace_root: &Path, source_path: &Path) -> String {
    let relative = source_path.strip_prefix(workspace_root).unwrap_or(source_path);

    relative.to_string_lossy().replace('\\', "/")
}
```

**步驟 11：`xtask/tests/lint_runner.rs`（擋的錯：`cargo xtask lint` 沒接上任何檔案時會默默通過）**

```rust
use xtask::lint_text;

#[test]
fn clean_source_has_no_violations() {
    let violations = lint_text("crates/core/src/lib.rs", "pub fn compute_total() -> u8 {\n    1\n}\n");

    assert!(violations.is_empty(), "{violations:?}");
}
```

**步驟 12：驗證**

```bash
cargo test -p xtask
cargo xtask lint; echo "exit=$?"
cargo clippy --workspace --all-targets -- -D warnings
cargo fmt --all --check
```

預期：測試通過；`cargo xtask lint` 沒有輸出、`exit=0`；clippy、fmt 通過。`rules.rs` 的 `source` 參數沒用到會被 clippy 擋：先改成 `_source`，任務 6 加第一條規則時再改回 `source`。

**步驟 13：提交**

```bash
git add .cargo Cargo.toml Cargo.lock xtask
git commit -m "build: 加上 xtask 骨架，cargo xtask lint 會走訪 crates 與 xtask 的原始檔"
```

---

### 任務 6 到 12：七條規則

每條規則一個任務，固定五步：

1. 在 `xtask/tests/<規則>.rs` 寫一支違規會紅的測試和一支對照組
2. 跑測試，確認違規那支是紅的（規則還沒寫）
3. 在 `xtask/src/rules/<規則>.rs` 實作，並在 `xtask/src/rules.rs` 串上
4. 跑測試全綠；再跑 `cargo xtask lint`，修掉 repo 現有程式碼的違規
5. 提交

`xtask/src/rules.rs` 第一次加規則時改成模組目錄的寫法：

```rust
pub mod blank_line_steps;
pub mod call_nesting;
pub mod closure_nesting;
pub mod comments;
pub mod function_naming;
pub mod file_shape;
pub mod statement_count;

use crate::parsed_source::ParsedSource;
use crate::violation::Violation;

pub fn collect_violations(source: &ParsedSource) -> Vec<Violation> {
    let rule_checks: [fn(&ParsedSource) -> Vec<Violation>; 7] = [
        comments::collect_violations,
        statement_count::collect_violations,
        blank_line_steps::collect_violations,
        call_nesting::collect_violations,
        closure_nesting::collect_violations,
        function_naming::collect_violations,
        file_shape::collect_violations,
    ];

    rule_checks.iter().flat_map(|rule_check| rule_check(source)).collect()
}
```

還沒實作的規則先不要列進 `pub mod` 和陣列，做到哪條加哪條，陣列長度跟著改。

每支測試檔都用這個寫法取得違規的規則名稱：

```rust
fn collect_rule_names(relative_path: &str, text: &str) -> Vec<String> {
    xtask::lint_text(relative_path, text)
        .into_iter()
        .map(|violation| violation.rule)
        .collect()
}
```

---

### 任務 6：comments（不寫註解、doc comment 上限）

**檔案：**
- 建立：`xtask/src/rules/comments.rs`
- 建立：`xtask/tests/comments.rs`

**步驟 1：測試（擋的錯：`//` 註解混進來；doc comment 寫成好幾段的說明文）**

```rust
fn collect_rule_names(relative_path: &str, text: &str) -> Vec<String> {
    xtask::lint_text(relative_path, text)
        .into_iter()
        .map(|violation| violation.rule)
        .collect()
}

#[test]
fn line_comment_is_rejected() {
    let rule_names = collect_rule_names("crates/core/src/lib.rs", "// 說明\npub fn compute_total() -> u8 {\n    1\n}\n");

    assert!(rule_names.contains(&"comments".to_owned()));
}

#[test]
fn block_comment_is_rejected() {
    let rule_names = collect_rule_names("crates/core/src/lib.rs", "/* 說明 */\npub fn compute_total() -> u8 {\n    1\n}\n");

    assert!(rule_names.contains(&"comments".to_owned()));
}

#[test]
fn doc_comment_with_three_lines_is_rejected() {
    let text = "/// 第一行\n/// 第二行\n/// 第三行\npub fn compute_total() -> u8 {\n    1\n}\n";
    let rule_names = collect_rule_names("crates/core/src/lib.rs", text);

    assert!(rule_names.contains(&"comments".to_owned()));
}

#[test]
fn doc_comment_over_160_chars_is_rejected() {
    let long_line = "字".repeat(161);
    let text = format!("/// {long_line}\npub fn compute_total() -> u8 {{\n    1\n}}\n");
    let rule_names = collect_rule_names("crates/core/src/lib.rs", &text);

    assert!(rule_names.contains(&"comments".to_owned()));
}

#[test]
fn two_line_doc_comment_is_accepted() {
    let text = "/// 第一行\n/// 第二行\npub fn compute_total() -> u8 {\n    1\n}\n";
    let rule_names = collect_rule_names("crates/core/src/lib.rs", text);

    assert!(!rule_names.contains(&"comments".to_owned()));
}

#[test]
fn two_separate_doc_comments_are_counted_separately() {
    let text = "/// 第一行\n/// 第二行\npub fn compute_total() -> u8 {\n    1\n}\n\n/// 另一個\npub fn compute_count() -> u8 {\n    2\n}\n";
    let rule_names = collect_rule_names("crates/core/src/lib.rs", text);

    assert!(!rule_names.contains(&"comments".to_owned()));
}
```

**步驟 2：跑測試，確認紅**

```bash
cargo test -p xtask --test comments
```

預期：四支 `_is_rejected` 失敗，兩支對照組通過。

**步驟 3：實作 `xtask/src/rules/comments.rs`**

```rust
use ra_ap_syntax::ast::{self, AstToken};

use crate::parsed_source::ParsedSource;
use crate::violation::Violation;

const RULE: &str = "comments";
const MAX_DOC_LINES: usize = 2;
const MAX_DOC_CHARS: usize = 160;

struct DocBlock {
    first_line: usize,
    last_line: usize,
    line_count: usize,
    char_count: usize,
}

pub fn collect_violations(source: &ParsedSource) -> Vec<Violation> {
    let comments: Vec<ast::Comment> = source
        .root()
        .descendants_with_tokens()
        .filter_map(|element| element.into_token())
        .filter_map(ast::Comment::cast)
        .collect();
    let mut violations: Vec<Violation> = comments
        .iter()
        .filter(|comment| !comment.is_doc())
        .map(|comment| report_plain_comment(source, comment))
        .collect();
    let doc_blocks = group_doc_blocks(source, &comments);

    violations.extend(doc_blocks.iter().filter_map(report_oversized_doc_block));

    violations
}

fn report_plain_comment(source: &ParsedSource, comment: &ast::Comment) -> Violation {
    let offset = usize::from(comment.syntax().text_range().start());

    Violation::new(RULE, source.lines.locate_line(offset), "不寫註解；理由寫進 arc42 第 9、11 章".to_owned())
}

fn group_doc_blocks(source: &ParsedSource, comments: &[ast::Comment]) -> Vec<DocBlock> {
    let mut doc_blocks: Vec<DocBlock> = Vec::new();

    for comment in comments.iter().filter(|comment| comment.is_doc()) {
        let offset = usize::from(comment.syntax().text_range().start());
        let line = source.lines.locate_line(offset);
        let char_count = measure_doc_chars(comment);

        match doc_blocks.last_mut() {
            Some(current) if current.last_line + 1 == line => extend_doc_block(current, line, char_count),
            _ => doc_blocks.push(DocBlock { first_line: line, last_line: line, line_count: 1, char_count }),
        }
    }

    doc_blocks
}

fn extend_doc_block(current: &mut DocBlock, line: usize, char_count: usize) {
    current.last_line = line;
    current.line_count += 1;
    current.char_count += char_count;
}

fn measure_doc_chars(comment: &ast::Comment) -> usize {
    let prefix_length = comment.prefix().len();
    let content = comment.text().get(prefix_length..).unwrap_or_default();

    content.trim().chars().count()
}

fn report_oversized_doc_block(doc_block: &DocBlock) -> Option<Violation> {
    if doc_block.line_count <= MAX_DOC_LINES && doc_block.char_count <= MAX_DOC_CHARS {
        return None;
    }

    let message = format!(
        "doc comment 最多 {MAX_DOC_LINES} 行、{MAX_DOC_CHARS} 字，這段 {} 行、{} 字",
        doc_block.line_count, doc_block.char_count
    );

    Some(Violation::new(RULE, doc_block.first_line, message))
}
```

`ast::Comment::prefix()`、`is_doc()` 以 0.0.369 的 API 為準；沒有 `prefix()` 的話，改成依 `comment.kind()` 判斷前綴長度（`///`、`//!` 都是 3 個字元）。

**步驟 4：串上並驗證**

在 `xtask/src/rules.rs` 加 `pub mod comments;`，陣列放進 `comments::collect_violations`。

```bash
cargo test -p xtask --test comments
cargo xtask lint; echo "exit=$?"
cargo clippy --workspace --all-targets -- -D warnings
```

預期：測試全綠；lint `exit=0`（目前 repo 的 doc comment 都在 2 行內）；clippy 通過。

**步驟 5：提交**

```bash
git add xtask
git commit -m "feat(xtask): 不寫註解，doc comment 最多 2 行 160 字"
```

---

### 任務 7：statement_count（陳述式上限）

**檔案：**
- 建立：`xtask/src/rules/statement_count.rs`
- 建立：`xtask/tests/statement_count.rs`

**步驟 1：測試（擋的錯：函式一路寫到底；測試的上限誤用正式程式的 15）**

```rust
fn collect_rule_names(relative_path: &str, text: &str) -> Vec<String> {
    xtask::lint_text(relative_path, text)
        .into_iter()
        .map(|violation| violation.rule)
        .collect()
}

fn build_function(name: &str, statement_count: usize, attribute: &str) -> String {
    let statements = "    let total = 1;\n\n".repeat(statement_count);

    format!("{attribute}fn {name}() {{\n{statements}}}\n")
}

#[test]
fn sixteen_statements_in_production_are_rejected() {
    let text = build_function("compute_total", 16, "");

    assert!(collect_rule_names("crates/core/src/lib.rs", &text).contains(&"statement_count".to_owned()));
}

#[test]
fn fifteen_statements_in_production_are_accepted() {
    let text = build_function("compute_total", 15, "");

    assert!(!collect_rule_names("crates/core/src/lib.rs", &text).contains(&"statement_count".to_owned()));
}

#[test]
fn twenty_statements_in_test_function_are_accepted() {
    let text = build_function("totals_are_summed", 20, "#[test]\n");

    assert!(!collect_rule_names("crates/core/src/lib.rs", &text).contains(&"statement_count".to_owned()));
}

#[test]
fn twenty_one_statements_in_tests_directory_are_rejected() {
    let text = build_function("totals_are_summed", 21, "");

    assert!(collect_rule_names("crates/core/tests/compare.rs", &text).contains(&"statement_count".to_owned()));
}
```

**步驟 2：跑測試，確認紅**

```bash
cargo test -p xtask --test statement_count
```

預期：兩支 `_are_rejected` 失敗。

**步驟 3：實作 `xtask/src/rules/statement_count.rs`**

```rust
use ra_ap_syntax::ast::{self, HasAttrs};
use ra_ap_syntax::{AstNode, SyntaxNode};

use crate::parsed_source::ParsedSource;
use crate::source_kind::SourceKind;
use crate::violation::Violation;

const RULE: &str = "statement_count";
const MAX_PRODUCTION_STATEMENTS: usize = 15;
const MAX_TEST_STATEMENTS: usize = 20;

pub fn collect_violations(source: &ParsedSource) -> Vec<Violation> {
    source
        .root()
        .descendants()
        .filter_map(ast::Fn::cast)
        .filter_map(|function| report_long_function(source, &function))
        .collect()
}

fn report_long_function(source: &ParsedSource, function: &ast::Fn) -> Option<Violation> {
    let body = function.body()?;
    let statement_count = count_statements(function, body.syntax());
    let limit = resolve_limit(source.kind, function);

    if statement_count <= limit {
        return None;
    }

    let message = format!("函式最多 {limit} 個陳述式，這裡有 {statement_count} 個；上層只排步驟，每一步抽成有名字的函式");

    Some(Violation::new(RULE, source.locate_node_line(function.syntax()), message))
}

fn count_statements(function: &ast::Fn, body: &SyntaxNode) -> usize {
    body.descendants()
        .filter_map(ast::StmtList::cast)
        .filter(|statement_list| is_owned_by(function, statement_list.syntax()))
        .map(|statement_list| count_list_statements(&statement_list))
        .sum()
}

fn count_list_statements(statement_list: &ast::StmtList) -> usize {
    let statements = statement_list
        .statements()
        .filter(|statement| !matches!(statement, ast::Stmt::Item(_)))
        .count();
    let tail = usize::from(statement_list.tail_expr().is_some());

    statements + tail
}

fn is_owned_by(function: &ast::Fn, node: &SyntaxNode) -> bool {
    node.ancestors().find_map(ast::Fn::cast).as_ref() == Some(function)
}

fn resolve_limit(kind: SourceKind, function: &ast::Fn) -> usize {
    let has_test_attribute = function
        .attrs()
        .any(|attribute| attribute.simple_name().is_some_and(|name| name == "test"));

    if kind == SourceKind::Test || has_test_attribute {
        return MAX_TEST_STATEMENTS;
    }

    MAX_PRODUCTION_STATEMENTS
}
```

**步驟 4：串上並驗證**

`rules.rs` 加 `pub mod statement_count;` 與陣列項目。

```bash
cargo test -p xtask
cargo xtask lint; echo "exit=$?"
cargo clippy --workspace --all-targets -- -D warnings
```

預期：全綠、`exit=0`。

**步驟 5：提交**

```bash
git add xtask
git commit -m "feat(xtask): 函式最多 15 個陳述式，測試 20 個"
```

---

### 任務 8：blank_line_steps（每一步之間空一行）

**檔案：**
- 建立：`xtask/src/rules/blank_line_steps.rs`
- 建立：`xtask/tests/blank_line_steps.rs`

**步驟 1：測試（擋的錯：宣告、判斷、回傳擠成一團）**

```rust
fn collect_rule_names(relative_path: &str, text: &str) -> Vec<String> {
    xtask::lint_text(relative_path, text)
        .into_iter()
        .map(|violation| violation.rule)
        .collect()
}

fn lint_blank_lines(text: &str) -> bool {
    collect_rule_names("crates/core/src/lib.rs", text).contains(&"blank_line_steps".to_owned())
}

#[test]
fn statement_right_after_declarations_is_rejected() {
    assert!(lint_blank_lines("fn compute_total() -> u8 {\n    let first = 1;\n    let second = 2;\n    first + second\n}\n"));
}

#[test]
fn if_without_blank_line_before_is_rejected() {
    assert!(lint_blank_lines("fn compute_total(flag: bool) {\n    compute_other();\n    if flag {\n        compute_other();\n    }\n}\n"));
}

#[test]
fn statement_right_after_if_is_rejected() {
    assert!(lint_blank_lines("fn compute_total(flag: bool) {\n    if flag {\n        compute_other();\n    }\n    compute_other();\n}\n"));
}

#[test]
fn consecutive_declarations_then_blank_line_are_accepted() {
    assert!(!lint_blank_lines("fn compute_total() -> u8 {\n    let first = 1;\n    let second = 2;\n\n    first + second\n}\n"));
}

#[test]
fn single_tail_expression_is_accepted() {
    assert!(!lint_blank_lines("fn compute_total() -> u8 {\n    1\n}\n"));
}

#[test]
fn statements_on_the_same_line_are_accepted() {
    assert!(!lint_blank_lines("fn compute_total() { compute_other(); compute_other(); }\n"));
}
```

**步驟 2：跑測試，確認紅**

```bash
cargo test -p xtask --test blank_line_steps
```

預期：三支 `_is_rejected` 失敗。

**步驟 3：實作 `xtask/src/rules/blank_line_steps.rs`**

```rust
use ra_ap_syntax::ast;
use ra_ap_syntax::{AstNode, SyntaxNode};

use crate::parsed_source::ParsedSource;
use crate::violation::Violation;

const RULE: &str = "blank_line_steps";

pub fn collect_violations(source: &ParsedSource) -> Vec<Violation> {
    source
        .root()
        .descendants()
        .filter_map(ast::StmtList::cast)
        .flat_map(|statement_list| report_statement_list(source, &statement_list))
        .collect()
}

fn report_statement_list(source: &ParsedSource, statement_list: &ast::StmtList) -> Vec<Violation> {
    let mut steps: Vec<SyntaxNode> = statement_list.statements().map(|statement| statement.syntax().clone()).collect();

    steps.extend(statement_list.tail_expr().map(|tail| tail.syntax().clone()));

    steps
        .windows(2)
        .filter(|pair| needs_blank_line(&pair[0], &pair[1]) && !has_blank_line(source, &pair[0], &pair[1]))
        .map(|pair| Violation::new(RULE, source.locate_node_line(&pair[1]), "每一步之間空一行".to_owned()))
        .collect()
}

fn needs_blank_line(previous: &SyntaxNode, next: &SyntaxNode) -> bool {
    let declarations_end = is_declaration(previous) && !is_declaration(next);
    let next_is_tail = next.parent().is_some_and(|parent| ast::StmtList::can_cast(parent.kind()))
        && ast::Expr::can_cast(next.kind());

    declarations_end || is_control_flow(previous) || is_control_flow(next) || next_is_tail
}

fn is_declaration(node: &SyntaxNode) -> bool {
    ast::LetStmt::can_cast(node.kind())
}

fn is_control_flow(node: &SyntaxNode) -> bool {
    let expression = ast::ExprStmt::cast(node.clone()).and_then(|statement| statement.expr()).or_else(|| ast::Expr::cast(node.clone()));

    matches!(
        expression,
        Some(ast::Expr::IfExpr(_) | ast::Expr::ForExpr(_) | ast::Expr::WhileExpr(_) | ast::Expr::LoopExpr(_) | ast::Expr::MatchExpr(_) | ast::Expr::ReturnExpr(_))
    )
}

fn has_blank_line(source: &ParsedSource, previous: &SyntaxNode, next: &SyntaxNode) -> bool {
    let gap_start = usize::from(previous.text_range().end());
    let gap_end = usize::from(next.text_range().start());
    let gap = source.text.get(gap_start..gap_end).unwrap_or_default();
    let newline_count = gap.matches('\n').count();

    newline_count == 0 || newline_count >= 2
}
```

`newline_count == 0` 代表兩句寫在同一行，照規則不用空行。

**步驟 4：串上、修掉既有程式碼的違規並驗證**

`rules.rs` 加 `pub mod blank_line_steps;` 與陣列項目。

```bash
cargo test -p xtask
cargo xtask lint; echo "exit=$?"
```

`xtask` 自己的程式碼如果有違規，照訊息補空行，直到 `exit=0`。再跑：

```bash
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
```

預期：全部通過。rustfmt 會保留單一空行，不會跟這條規則打架；如果打架，記進 arc42 第 11 章。

**步驟 5：提交**

```bash
git add xtask
git commit -m "feat(xtask): 每一步之間空一行"
```

---

### 任務 9：call_nesting 與 closure_nesting（呼叫、closure 疊層）

**檔案：**
- 建立：`xtask/src/rules/call_nesting.rs`、`xtask/src/rules/closure_nesting.rs`
- 建立：`xtask/tests/call_nesting.rs`、`xtask/tests/closure_nesting.rs`

**步驟 1：`xtask/tests/call_nesting.rs`（擋的錯：要從最裡面往外拆才讀得懂的呼叫）**

```rust
fn collect_rule_names(relative_path: &str, text: &str) -> Vec<String> {
    xtask::lint_text(relative_path, text)
        .into_iter()
        .map(|violation| violation.rule)
        .collect()
}

fn lint_call_nesting(body: &str) -> bool {
    let text = format!("fn compute_total() -> u8 {{\n    {body}\n}}\n");

    collect_rule_names("crates/core/src/lib.rs", &text).contains(&"call_nesting".to_owned())
}

#[test]
fn three_nested_calls_are_rejected() {
    assert!(lint_call_nesting("compute_a(compute_b(compute_c(1)))"));
}

#[test]
fn two_nested_calls_are_accepted() {
    assert!(!lint_call_nesting("compute_a(compute_b(1))"));
}

#[test]
fn method_chain_is_not_nesting() {
    assert!(!lint_call_nesting("source.read().parse().compute()"));
}

#[test]
fn constructors_do_not_count_as_a_level() {
    assert!(!lint_call_nesting("Some(compute_a(compute_b(1)))"));
}

#[test]
fn closure_body_starts_counting_again() {
    assert!(!lint_call_nesting("compute_a(compute_b(|value| compute_c(compute_d(value))))"));
}

#[test]
fn nested_method_call_arguments_are_rejected() {
    assert!(lint_call_nesting("source.apply(compute_b(compute_c(1)))"));
}
```

**步驟 2：`xtask/tests/closure_nesting.rs`（擋的錯：三層跨行 closure 讀不出每層在做什麼）**

```rust
fn collect_rule_names(relative_path: &str, text: &str) -> Vec<String> {
    xtask::lint_text(relative_path, text)
        .into_iter()
        .map(|violation| violation.rule)
        .collect()
}

fn lint_closure_nesting(text: &str) -> bool {
    collect_rule_names("crates/core/src/lib.rs", text).contains(&"closure_nesting".to_owned())
}

#[test]
fn three_multiline_closures_are_rejected() {
    let text = "fn compute_total() {\n    run_outer(|outer| {\n        run_middle(|middle| {\n            run_inner(|inner| {\n                inner\n            })\n        })\n    })\n}\n";

    assert!(lint_closure_nesting(text));
}

#[test]
fn two_multiline_closures_are_accepted() {
    let text = "fn compute_total() {\n    run_outer(|outer| {\n        run_middle(|middle| {\n            middle\n        })\n    })\n}\n";

    assert!(!lint_closure_nesting(text));
}

#[test]
fn single_line_inner_closure_is_not_a_level() {
    let text = "fn compute_total() {\n    run_outer(|outer| {\n        run_middle(|middle| {\n            run_inner(|inner| inner)\n        })\n    })\n}\n";

    assert!(!lint_closure_nesting(text));
}
```

**步驟 3：跑測試，確認紅**

```bash
cargo test -p xtask --test call_nesting --test closure_nesting
```

預期：`_are_rejected` 的三支失敗。

**步驟 4：實作 `xtask/src/rules/call_nesting.rs`**

```rust
use ra_ap_syntax::ast;
use ra_ap_syntax::{AstNode, SyntaxNode};

use crate::parsed_source::ParsedSource;
use crate::violation::Violation;

const RULE: &str = "call_nesting";
const MAX_ENCLOSING_CALLS: usize = 1;

pub fn collect_violations(source: &ParsedSource) -> Vec<Violation> {
    source
        .root()
        .descendants()
        .filter(|node| is_counted_call(node) && count_enclosing_calls(node) > MAX_ENCLOSING_CALLS)
        .map(|node| Violation::new(RULE, source.locate_node_line(&node), "呼叫最多疊兩層，中間結果先取名字".to_owned()))
        .collect()
}

fn count_enclosing_calls(node: &SyntaxNode) -> usize {
    node.ancestors()
        .skip(1)
        .take_while(|ancestor| !ast::ClosureExpr::can_cast(ancestor.kind()) && !ast::Fn::can_cast(ancestor.kind()))
        .filter(|ancestor| ast::ArgList::can_cast(ancestor.kind()))
        .filter(|argument_list| argument_list.parent().is_some_and(|call| is_counted_call(&call)))
        .count()
}

fn is_counted_call(node: &SyntaxNode) -> bool {
    if ast::MethodCallExpr::can_cast(node.kind()) {
        return true;
    }

    let Some(call) = ast::CallExpr::cast(node.clone()) else {
        return false;
    };

    !is_constructor(&call)
}

fn is_constructor(call: &ast::CallExpr) -> bool {
    let Some(ast::Expr::PathExpr(path_expression)) = call.expr() else {
        return false;
    };
    let last_segment = path_expression
        .path()
        .and_then(|path| path.segment())
        .and_then(|segment| segment.name_ref())
        .map(|name| name.text().to_string())
        .unwrap_or_default();

    last_segment == "new" || last_segment.starts_with(char::is_uppercase)
}
```

被數的呼叫本身算一層，它外面還有超過一層會被數的呼叫（`MAX_ENCLOSING_CALLS = 1`），就是第三層。

**步驟 5：實作 `xtask/src/rules/closure_nesting.rs`**

```rust
use ra_ap_syntax::ast;
use ra_ap_syntax::{AstNode, SyntaxNode};

use crate::parsed_source::ParsedSource;
use crate::violation::Violation;

const RULE: &str = "closure_nesting";
const MAX_ENCLOSING_CLOSURES: usize = 1;

pub fn collect_violations(source: &ParsedSource) -> Vec<Violation> {
    source
        .root()
        .descendants()
        .filter(is_counted_closure)
        .filter(|closure| count_enclosing_closures(closure) > MAX_ENCLOSING_CLOSURES)
        .map(|closure| Violation::new(RULE, source.locate_node_line(&closure), "跨行的 closure 最多疊兩層，第三層抽成有名字的函式".to_owned()))
        .collect()
}

fn count_enclosing_closures(closure: &SyntaxNode) -> usize {
    closure
        .ancestors()
        .skip(1)
        .take_while(|ancestor| !ast::Fn::can_cast(ancestor.kind()))
        .filter(is_counted_closure)
        .count()
}

fn is_counted_closure(node: &SyntaxNode) -> bool {
    let is_closure = ast::ClosureExpr::can_cast(node.kind());
    let is_multiline = node.text().contains_char('\n');
    let is_assigned = node.parent().is_some_and(|parent| ast::LetStmt::can_cast(parent.kind()));

    is_closure && is_multiline && !is_assigned
}
```

**步驟 6：串上並驗證**

`rules.rs` 加兩個 `pub mod` 與陣列項目。

```bash
cargo test -p xtask
cargo xtask lint; echo "exit=$?"
cargo clippy --workspace --all-targets -- -D warnings
```

`xtask` 自己的程式碼如果有違規，照規則先取中間變數或抽函式，直到 `exit=0`。

**步驟 7：提交**

```bash
git add xtask
git commit -m "feat(xtask): 呼叫最多疊兩層，跨行 closure 最多疊兩層"
```

---

### 任務 10：function_naming（函式名、型別名）

**檔案：**
- 建立：`xtask/src/verbs.rs`
- 建立：`xtask/src/rules/function_naming.rs`
- 建立：`xtask/tests/function_naming.rs`
- 修改：`xtask/src/lib.rs`（加 `pub mod verbs;`）

**步驟 1：測試（擋的錯：名字不是動詞開頭、夾介系詞、型別名籠統）**

```rust
fn collect_rule_names(relative_path: &str, text: &str) -> Vec<String> {
    xtask::lint_text(relative_path, text)
        .into_iter()
        .map(|violation| violation.rule)
        .collect()
}

fn lint_naming(text: &str) -> bool {
    collect_rule_names("crates/core/src/lib.rs", text).contains(&"function_naming".to_owned())
}

#[test]
fn function_not_starting_with_verb_is_rejected() {
    assert!(lint_naming("fn total_price() -> u8 {\n    1\n}\n"));
}

#[test]
fn function_with_preposition_is_rejected() {
    assert!(lint_naming("fn find_callers_of_symbol() -> u8 {\n    1\n}\n"));
}

#[test]
fn function_with_by_is_accepted() {
    assert!(!lint_naming("fn group_symbols_by_file() -> u8 {\n    1\n}\n"));
}

#[test]
fn conversion_prefix_as_is_accepted() {
    assert!(!lint_naming("fn as_text() -> u8 {\n    1\n}\n"));
}

#[test]
fn getter_with_only_self_is_accepted() {
    assert!(!lint_naming("struct Symbol;\n\nimpl Symbol {\n    fn name(&self) -> u8 {\n        1\n    }\n}\n"));
}

#[test]
fn trait_implementation_is_skipped() {
    assert!(!lint_naming("struct Symbol;\n\nimpl Default for Symbol {\n    fn default() -> Self {\n        Self\n    }\n}\n"));
}

#[test]
fn test_function_is_skipped() {
    assert!(!lint_naming("#[test]\nfn totals_are_summed() {}\n"));
}

#[test]
fn vague_type_name_is_rejected() {
    assert!(lint_naming("struct SnapshotManager;\n"));
}

#[test]
fn specific_type_name_is_accepted() {
    assert!(!lint_naming("struct SnapshotComparison;\n"));
}
```

**步驟 2：跑測試，確認紅**

```bash
cargo test -p xtask --test function_naming
```

預期：三支 `_is_rejected` 失敗。

**步驟 3：`xtask/src/verbs.rs`**

```rust
/// 函式名可以開頭的動詞；新的動詞加在這裡。
pub const VERBS: &[&str] = &[
    "add", "analyze", "apply", "as", "build", "collect", "compare", "compute", "convert", "count", "create",
    "decode", "describe", "detect", "emit", "encode", "ensure", "expand", "extend", "extract", "filter", "find",
    "format", "group", "has", "insert", "into", "is", "list", "load", "locate", "lint", "main", "map", "mark",
    "match", "measure", "merge", "new", "parse", "publish", "push", "read", "remove", "render", "replace",
    "report", "resolve", "run", "save", "sort", "split", "start", "to", "trace", "validate", "walk", "write",
];

/// 函式名不能出現的介系詞（`by` 可以）。
pub const PREPOSITIONS: &[&str] = &["of", "with", "for", "from", "as", "without"];

/// 型別名不能用的籠統字。
pub const VAGUE_TYPE_WORDS: &[&str] = &[
    "Manager", "Common", "Misc", "Info", "Wrapper", "Family", "Tally", "Assembler", "Coordinator", "Merging",
];
```

**步驟 4：`xtask/src/rules/function_naming.rs`**

```rust
use ra_ap_syntax::ast::{self, HasAttrs, HasName};
use ra_ap_syntax::{AstNode, SyntaxNode};

use crate::parsed_source::ParsedSource;
use crate::verbs::{PREPOSITIONS, VAGUE_TYPE_WORDS, VERBS};
use crate::violation::Violation;

const RULE: &str = "function_naming";

pub fn collect_violations(source: &ParsedSource) -> Vec<Violation> {
    let root = source.root();
    let mut violations: Vec<Violation> = root
        .descendants()
        .filter_map(ast::Fn::cast)
        .filter(|function| !is_exempt(function))
        .filter_map(|function| report_function_name(source, &function))
        .collect();

    violations.extend(root.descendants().filter_map(|node| report_type_name(source, &node)));

    violations
}

fn is_exempt(function: &ast::Fn) -> bool {
    let is_test = function
        .attrs()
        .any(|attribute| attribute.simple_name().is_some_and(|name| name == "test"));
    let is_trait_implementation = function
        .syntax()
        .ancestors()
        .find_map(ast::Impl::cast)
        .is_some_and(|implementation| implementation.trait_().is_some());

    is_test || is_trait_implementation || is_getter(function)
}

fn is_getter(function: &ast::Fn) -> bool {
    let Some(parameters) = function.param_list() else {
        return false;
    };

    parameters.self_param().is_some() && parameters.params().next().is_none()
}

fn report_function_name(source: &ParsedSource, function: &ast::Fn) -> Option<Violation> {
    let name = function.name()?.text().to_string();
    let words: Vec<&str> = name.split('_').collect();
    let first_word = words.first().copied().unwrap_or_default();

    if !VERBS.contains(&first_word) {
        let message = format!("函式名 `{name}` 要用動詞開頭；新的動詞加進 xtask/src/verbs.rs");

        return Some(Violation::new(RULE, source.locate_node_line(function.syntax()), message));
    }

    let preposition = words.iter().skip(1).find(|word| PREPOSITIONS.contains(word))?;
    let message = format!("函式名 `{name}` 不夾介系詞 `{preposition}`");

    Some(Violation::new(RULE, source.locate_node_line(function.syntax()), message))
}

fn report_type_name(source: &ParsedSource, node: &SyntaxNode) -> Option<Violation> {
    let name = find_type_name(node)?;
    let vague_word = VAGUE_TYPE_WORDS.iter().find(|word| split_camel_case(&name).contains(word))?;
    let message = format!("型別名 `{name}` 不用籠統的字 `{vague_word}`，改成講它裝什麼");

    Some(Violation::new(RULE, source.locate_node_line(node), message))
}

fn find_type_name(node: &SyntaxNode) -> Option<String> {
    let name = match_type_item(node)?;

    Some(name.text().to_string())
}

fn match_type_item(node: &SyntaxNode) -> Option<ast::Name> {
    if let Some(item) = ast::Struct::cast(node.clone()) {
        return item.name();
    }

    if let Some(item) = ast::Enum::cast(node.clone()) {
        return item.name();
    }

    ast::Trait::cast(node.clone()).and_then(|item| item.name())
}

fn split_camel_case(name: &str) -> Vec<String> {
    let mut words: Vec<String> = Vec::new();

    for character in name.chars() {
        if character.is_uppercase() || words.is_empty() {
            words.push(String::new());
        }

        words.last_mut().into_iter().for_each(|word| word.push(character));
    }

    words
}
```

`VAGUE_TYPE_WORDS` 是 `&[&str]`，`split_camel_case` 回 `Vec<String>`；`contains` 比對時如果型別不合，改成 `split_camel_case(&name).iter().any(|word| word == *vague_word)`。

**步驟 5：串上並驗證**

`lib.rs` 加 `pub mod verbs;`；`rules.rs` 加 `pub mod function_naming;` 與陣列項目。

```bash
cargo test -p xtask
cargo xtask lint; echo "exit=$?"
cargo clippy --workspace --all-targets -- -D warnings
```

`xtask` 自己的函式名如果被擋，優先改名；真的是合理的動詞才加進 `VERBS`。

**步驟 6：提交**

```bash
git add xtask
git commit -m "feat(xtask): 函式名動詞開頭、不夾介系詞，型別名不用籠統的字"
```

---

### 任務 11：file_shape（一檔一個公開型別、檔名、行數上限）

**檔案：**
- 建立：`xtask/src/rules/file_shape.rs`
- 建立：`xtask/tests/file_shape.rs`

**步驟 1：測試（擋的錯：一個檔塞好幾個公開型別；檔名跟型別對不上；檔案越長越大）**

```rust
fn collect_rule_names(relative_path: &str, text: &str) -> Vec<String> {
    xtask::lint_text(relative_path, text)
        .into_iter()
        .map(|violation| violation.rule)
        .collect()
}

fn lint_file_shape(relative_path: &str, text: &str) -> bool {
    collect_rule_names(relative_path, text).contains(&"file_shape".to_owned())
}

#[test]
fn two_public_types_in_one_file_are_rejected() {
    assert!(lint_file_shape("crates/core/src/symbol.rs", "pub struct Symbol;\n\npub struct Edge;\n"));
}

#[test]
fn private_helper_type_is_accepted() {
    assert!(!lint_file_shape("crates/core/src/symbol.rs", "pub struct Symbol;\n\nstruct SymbolDraft;\n"));
}

#[test]
fn file_name_not_matching_type_is_rejected() {
    assert!(lint_file_shape("crates/core/src/edge.rs", "pub struct Symbol;\n"));
}

#[test]
fn module_root_is_exempt_from_file_name() {
    assert!(!lint_file_shape("crates/core/src/lib.rs", "pub struct Symbol;\n"));
}

#[test]
fn file_over_400_lines_is_rejected() {
    let body = "pub fn compute_total() -> u8 {\n    1\n}\n".repeat(134);

    assert!(lint_file_shape("crates/core/src/compute.rs", &body));
}

#[test]
fn test_file_over_400_lines_is_accepted() {
    let body = "fn totals_are_summed() -> u8 {\n    1\n}\n".repeat(134);

    assert!(!lint_file_shape("crates/core/tests/compute.rs", &body));
}
```

**步驟 2：跑測試，確認紅**

```bash
cargo test -p xtask --test file_shape
```

預期：三支 `_is_rejected` 失敗。

**步驟 3：`xtask/src/rules/file_shape.rs`**

```rust
use ra_ap_syntax::ast::{self, HasModuleItem, HasName, HasVisibility};

use crate::parsed_source::ParsedSource;
use crate::source_kind::SourceKind;
use crate::violation::Violation;

const RULE: &str = "file_shape";
const MAX_PRODUCTION_LINES: usize = 400;
const MODULE_ROOTS: [&str; 3] = ["lib", "main", "mod"];

pub fn collect_violations(source: &ParsedSource) -> Vec<Violation> {
    let public_type_names = collect_public_type_names(source);
    let mut violations: Vec<Violation> = Vec::new();

    if public_type_names.len() > 1 {
        let message = format!("一個檔只放一個公開型別，這裡有 {}：{}", public_type_names.len(), public_type_names.join("、"));

        violations.push(Violation::new(RULE, 1, message));
    }

    violations.extend(report_file_name(source, &public_type_names));
    violations.extend(report_line_count(source));

    violations
}

fn collect_public_type_names(source: &ParsedSource) -> Vec<String> {
    source
        .file
        .items()
        .filter_map(|item| match item {
            ast::Item::Struct(declaration) => describe_public_name(declaration.visibility(), declaration.name()),
            ast::Item::Enum(declaration) => describe_public_name(declaration.visibility(), declaration.name()),
            ast::Item::Trait(declaration) => describe_public_name(declaration.visibility(), declaration.name()),
            _ => None,
        })
        .collect()
}

fn describe_public_name(visibility: Option<ast::Visibility>, name: Option<ast::Name>) -> Option<String> {
    visibility?;

    Some(name?.text().to_string())
}

fn report_file_name(source: &ParsedSource, public_type_names: &[String]) -> Option<Violation> {
    let [type_name] = public_type_names else {
        return None;
    };
    let file_stem = source.relative_path.rsplit('/').next()?.trim_end_matches(".rs");
    let expected_stem = convert_to_snake_case(type_name);

    if MODULE_ROOTS.contains(&file_stem) || file_stem == expected_stem {
        return None;
    }

    Some(Violation::new(RULE, 1, format!("檔名要跟公開型別一樣，應該是 {expected_stem}.rs")))
}

fn report_line_count(source: &ParsedSource) -> Option<Violation> {
    let line_count = source.text.lines().filter(|line| !line.trim().is_empty()).count();

    if source.kind == SourceKind::Test || line_count <= MAX_PRODUCTION_LINES {
        return None;
    }

    let message = format!("一個檔最多 {MAX_PRODUCTION_LINES} 行（不算空行），這裡有 {line_count} 行；照職責拆開");

    Some(Violation::new(RULE, 1, message))
}

fn convert_to_snake_case(type_name: &str) -> String {
    let mut snake_case = String::new();

    for (position, character) in type_name.chars().enumerate() {
        if character.is_uppercase() && position > 0 {
            snake_case.push('_');
        }

        snake_case.extend(character.to_lowercase());
    }

    snake_case
}
```

**步驟 4：串上並驗證**

`rules.rs` 加 `pub mod file_shape;` 與陣列項目，陣列長度改成 7。

```bash
cargo test -p xtask
cargo xtask lint; echo "exit=$?"
cargo clippy --workspace --all-targets -- -D warnings
cargo fmt --all --check
```

預期：全綠、`exit=0`。

**步驟 5：驗證每條規則都接上了（改壞再改回）**

暫時在 `crates/core/src/lib.rs` 最後加上：

```rust
// 暫時
pub struct SnapshotManager;

pub struct Edge;

pub fn total_price() -> u8 {
    compute_a(compute_b(compute_c(1)))
}
```

```bash
cargo xtask lint; echo "exit=$?"
```

預期：`comments`、`function_naming`（兩條：`total_price`、`SnapshotManager`）、`call_nesting`、`file_shape`（兩個公開型別）都出現，`exit=1`。確認完改回：

```bash
git checkout crates/core/src/lib.rs
```

**步驟 6：提交**

```bash
git add xtask
git commit -m "feat(xtask): 一檔一個公開型別、檔名對上型別、正式程式一檔最多 400 行"
```

---

### 任務 11b：import_direction（同一個 crate 裡的模組只准往下 import）

crate 之間的方向由 Cargo 擋；這條擋同一個 crate 裡模組之間的方向。

**檔案：**
- 建立：`xtask/src/module_layers.rs`
- 建立：`xtask/src/rules/import_direction.rs`
- 建立：`xtask/tests/import_direction.rs`
- 修改：`xtask/src/lib.rs`、`xtask/src/rules.rs`

**規則：**

- 每個 crate 的模組分層登記在 `xtask/src/module_layers.rs`，由低到高。
- 一個模組只能 import 比自己**低層**的模組，或自己（含子模組）。同層或往上都擋。
- 看的是 `use` 與運算式裡以 `crate::` 開頭的路徑；在 `lib.rs`、`main.rs` 裡，第一段是已登記模組名的路徑也算。
- 原始檔所在的模組，或 import 的模組沒有登記在分層表，也擋：新模組一定要先決定放哪一層。
- `tests/` 底下的整合測試不在範圍內（它們從外面用 crate）。

**步驟 1：測試（擋的錯：低層模組反過來依賴高層；同層模組互相依賴；新模組沒決定層級）**

```rust
fn collect_rule_names(relative_path: &str, text: &str) -> Vec<String> {
    xtask::lint_text(relative_path, text)
        .into_iter()
        .map(|violation| violation.rule)
        .collect()
}

fn lint_imports(relative_path: &str, text: &str) -> bool {
    collect_rule_names(relative_path, text).contains(&"import_direction".to_owned())
}

#[test]
fn lower_layer_importing_higher_layer_is_rejected() {
    assert!(lint_imports("crates/core/src/schema/symbol.rs", "use crate::impact::Trace;\n"));
}

#[test]
fn higher_layer_importing_lower_layer_is_accepted() {
    assert!(!lint_imports("crates/core/src/impact/trace.rs", "use crate::schema::Symbol;\n"));
}

#[test]
fn same_layer_sibling_import_is_rejected() {
    assert!(lint_imports("crates/core/src/sql/parser.rs", "use crate::compare::Comparison;\n"));
}

#[test]
fn import_inside_own_module_is_accepted() {
    assert!(!lint_imports("crates/core/src/impact/trace.rs", "use crate::impact::graph::CallGraph;\n"));
}

#[test]
fn unregistered_module_is_rejected() {
    assert!(lint_imports("crates/core/src/report/summary.rs", "use crate::schema::Symbol;\n"));
}

#[test]
fn path_in_expression_is_checked() {
    let text = "fn compute_total() -> u8 {\n    crate::impact::compute_depth()\n}\n";

    assert!(lint_imports("crates/core/src/schema/symbol.rs", text));
}

#[test]
fn integration_tests_are_out_of_scope() {
    assert!(!lint_imports("crates/core/tests/compare.rs", "use crate::impact::Trace;\n"));
}
```

**步驟 2：跑測試，確認紅**

```bash
cargo test -p xtask --test import_direction
```

預期：四支 `_is_rejected`／`_is_checked` 失敗。

**步驟 3：`xtask/src/module_layers.rs`**

```rust
/// 一個 crate 的原始碼根目錄，以及它的模組由低到高的分層。
pub struct CrateLayers {
    pub source_root: &'static str,
    pub layers: &'static [&'static [&'static str]],
}

/// 各 crate 的模組分層；新模組先登記在這裡，決定它放哪一層。
pub const MODULE_LAYERS: &[CrateLayers] = &[
    CrateLayers {
        source_root: "crates/core/src/",
        layers: &[&["schema"], &["sql", "compare"], &["impact"], &["lib"]],
    },
    CrateLayers {
        source_root: "crates/cli/src/",
        layers: &[&["git", "runner"], &["report", "forge"], &["main"]],
    },
    CrateLayers {
        source_root: "xtask/src/",
        layers: &[
            &["violation", "source_kind", "line_index", "verbs", "module_layers"],
            &["parsed_source"],
            &["rules"],
            &["lib", "main"],
        ],
    },
];

impl CrateLayers {
    pub fn locate_layer(&self, module: &str) -> Option<usize> {
        self.layers.iter().position(|layer| layer.contains(&module))
    }
}
```

`&'static` 是編譯期常數表，不是執行期持有別人資料的引用，不違反「struct 不放引用」。這個例外寫進 arc42 第 9 章（9.11）。

**步驟 4：`xtask/src/rules/import_direction.rs`**

```rust
use ra_ap_syntax::ast;
use ra_ap_syntax::{AstNode, SyntaxNode};

use crate::module_layers::{CrateLayers, MODULE_LAYERS};
use crate::parsed_source::ParsedSource;
use crate::violation::Violation;

const RULE: &str = "import_direction";

pub fn collect_violations(source: &ParsedSource) -> Vec<Violation> {
    let Some(crate_layers) = find_crate_layers(&source.relative_path) else {
        return Vec::new();
    };
    let current_module = resolve_current_module(crate_layers, &source.relative_path);

    let Some(current_layer) = crate_layers.locate_layer(&current_module) else {
        let message = format!("模組 `{current_module}` 沒有登記在 xtask/src/module_layers.rs，先決定它放哪一層");

        return vec![Violation::new(RULE, 1, message)];
    };

    source
        .root()
        .descendants()
        .filter_map(ast::Path::cast)
        .filter(|path| path.qualifier().is_none())
        .filter_map(|path| report_import(source, crate_layers, &current_module, current_layer, &path))
        .collect()
}

fn find_crate_layers(relative_path: &str) -> Option<&'static CrateLayers> {
    MODULE_LAYERS
        .iter()
        .find(|crate_layers| relative_path.starts_with(crate_layers.source_root))
}

fn resolve_current_module(crate_layers: &CrateLayers, relative_path: &str) -> String {
    let inside_root = relative_path.trim_start_matches(crate_layers.source_root);
    let first_segment = inside_root.split('/').next().unwrap_or_default();

    first_segment.trim_end_matches(".rs").to_owned()
}

fn report_import(
    source: &ParsedSource,
    crate_layers: &CrateLayers,
    current_module: &str,
    current_layer: usize,
    path: &ast::Path,
) -> Option<Violation> {
    let imported_module = resolve_imported_module(crate_layers, current_module, path.syntax())?;

    if imported_module == current_module {
        return None;
    }

    let message = match crate_layers.locate_layer(&imported_module) {
        Some(imported_layer) if imported_layer < current_layer => return None,
        Some(_) => format!("`{current_module}` 不能 import 同層或更高層的 `{imported_module}`，相依只往下"),
        None => format!("模組 `{imported_module}` 沒有登記在 xtask/src/module_layers.rs"),
    };

    Some(Violation::new(RULE, source.locate_node_line(path.syntax()), message))
}

fn resolve_imported_module(crate_layers: &CrateLayers, current_module: &str, path: &SyntaxNode) -> Option<String> {
    let segments: Vec<String> = path
        .parent()
        .into_iter()
        .flat_map(|parent| parent.ancestors())
        .take_while(|ancestor| ast::Path::can_cast(ancestor.kind()) || ast::UseTree::can_cast(ancestor.kind()))
        .last()
        .map(|outermost| describe_segments(&outermost))
        .unwrap_or_else(|| describe_segments(path));
    let is_module_root = current_module == "lib" || current_module == "main";

    match segments.as_slice() {
        [first, module, ..] if first == "crate" => Some(module.clone()),
        [module, ..] if is_module_root && crate_layers.locate_layer(module).is_some() => Some(module.clone()),
        _ => None,
    }
}

fn describe_segments(node: &SyntaxNode) -> Vec<String> {
    node.descendants()
        .filter_map(ast::PathSegment::cast)
        .map(|segment| segment.syntax().text().to_string())
        .collect()
}
```

`resolve_imported_module` 要從最外層的路徑取出前兩段（`crate`、模組名）。`ast::Path` 的巢狀方式（`qualifier()` 由外往內）以 0.0.369 為準；實作時若上面的寫法取不到正確的段落，改成「從最內層、沒有 qualifier 的那段開始，沿 `parent` 往外收集 `PathSegment`」，用步驟 1 的測試確認。

**步驟 5：串上並驗證**

`lib.rs` 加 `pub mod module_layers;`；`rules.rs` 加 `pub mod import_direction;` 與陣列項目，陣列長度改成 8。

```bash
cargo test -p xtask
cargo xtask lint; echo "exit=$?"
cargo clippy --workspace --all-targets -- -D warnings
```

xtask 自己的程式碼違規時，先檢查分層表是否合理，再改程式；`rules` 底下的子模組 import `crate::rules` 以外的低層模組都應該通過。

**步驟 6：提交**

```bash
git add xtask
git commit -m "feat(xtask): 同一個 crate 裡的模組只准往下 import，分層登記在 module_layers"
```

---

### 任務 12：GitHub Actions CI

**檔案：**
- 建立：`.github/workflows/ci.yml`

**步驟 1：`.github/workflows/ci.yml`**

```yaml
name: ci

on:
  push:
    branches: [main]
  pull_request:

jobs:
  rust:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: 安裝 rust-toolchain.toml 指定的版本
        run: rustup show active-toolchain || rustup toolchain install

      - uses: Swatinem/rust-cache@v2

      - name: 排版
        run: cargo fmt --all --check

      - name: clippy
        run: cargo clippy --workspace --all-targets -- -D warnings

      - name: xtask lint
        run: cargo xtask lint

      - name: 測試
        run: cargo test --workspace

  deny:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: EmbarkStudios/cargo-deny-action@v2
```

**步驟 2：本機先跑一遍 CI 的指令**

```bash
cargo fmt --all --check && cargo clippy --workspace --all-targets -- -D warnings && cargo xtask lint && cargo test --workspace && cargo deny check
echo "exit=$?"
```

預期：`exit=0`。

**步驟 3：提交並 push**

```bash
git add .github
git commit -m "ci: GitHub Actions 跑 fmt、clippy、xtask lint、test、deny"
git push
```

**步驟 4：確認 CI 綠燈**

到 https://github.com/coco40725/digua/actions 看最新一次 run。兩個 job 都綠才算完成；紅了就照錯誤修，修好再 push。

---

## 完成之後

- 地基完成的判斷：本機五個指令全過、GitHub Actions 綠燈、改壞的驗證（任務 2 步驟 7、任務 11 步驟 5）都看過紅。
- 下一份計畫是 PoC：`docs/plans/<日期>-digua-poc.md`。寫之前先實際看 PoC 驗證用的 repo 的專案結構、入口點寫法（Controller、`ScheduledJobs`）和 Dapper 的用法，計畫才寫得準。內容包含：安裝 .NET SDK、C# extractor 的 build 重播、呼叫邊、入口點、快照 schema 第一版、在那個 repo 上追到 API 入口。
