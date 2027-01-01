# CLAUDE.md

規則寫在各自的 skill，這裡只指路。

**動手前先讀架構文件的目錄**：`docs/arc42/README.md`，照「什麼時候看」只讀跟這次有關的章。程式不寫註解，「為什麼這樣」都在 arc42。

| 什麼時候 | 照哪一份 |
|---|---|
| 寫或改 Rust（`crates/`、`xtask/`），review Rust 的改動也照這份 | `rust-coding` |
| 寫或改 C# extractor（`extractors/csharp/`） | `csharp-extractor-coding` |
| 寫任何給人讀的中文文字（文件、skill、PR 描述與回覆）：自己寫的直接照規則寫好交出來；數字、路徑、指令、專有名詞不能因為改寫而改掉 | `speak-human-tw`（使用者層級安裝的第三方 skill，不放在這個 repo） |
| 新的架構決策、留下的技術債 | `docs/arc42/09-architecture-decisions.md`、`docs/arc42/11-risks-and-technical-debt.md`，每條都寫落點 |
| 改一個型別或函式之前 | `grep -rn <名稱> docs/arc42/`，有提到就讀那一段；改到它講的行為，同一個 commit 一起改 arc42 |
| 寫或搬測試（四種語言都一樣） | 「功能 → 規則 → 例子」，不是規則的標類別：`docs/arc42/09-architecture-decisions.md` 9.155；功能名稱從 `docs/test-specs/features.json` 挑 |
| 新增模組 | 先登記在 `xtask/src/module_layers.rs`，決定它放哪一層 |
| 寫 commit 訊息 | 用英文，Conventional Commits 前綴；文件與 skill 維持繁體中文 |

送出前本機跑一次：

| 指令 | 擋什麼 |
|---|---|
| `cargo fmt --all --check` | 排版 |
| `cargo clippy --workspace --all-targets -- -D warnings` | clippy 規則、core 禁止 IO |
| `cargo xtask lint` | 註解、空行、陳述式數、呼叫疊層、命名、一檔一型別、模組 import 方向、測試有沒有寫明功能、規則和例子 |
| `cargo test --workspace` | 測試 |
| `cargo deny check` | 套件授權與已知漏洞 |
| `cargo test --workspace -- --ignored`，帶 `DIGUA_E2E_CSHARP_EXTRACTOR`、`DIGUA_E2E_TYPESCRIPT_EXTRACTOR` 指到 build 好的兩個 extractor | 真的跑 extractor 的端對端測試，改到分析結果就要跑 |
| viewer 裡的 `pnpm run check`、`lint`、`lint:deps`、`test`、`build`、`e2e` | viewer 的型別、lint、測試、範本、瀏覽器測試 |
