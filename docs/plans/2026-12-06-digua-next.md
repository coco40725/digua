> 2026-12-09：已完成（見 `2026-12-07-digua-next-steps.md` 開頭）。其中的 CI 整合後來由 `2026-12-08-agent-cli.md` 拿掉。

# digua 下一輪：DB 影響、報告可讀性、CI 整合

> **執行指示：** 使用 executing-plans 技能逐任務執行此計畫。

**目標：** 補上 PoC 之後最影響實用性的三件事，依序：MR 會碰到哪些 DB 表、報告好不好讀、在 GitLab／GitHub 的 MR 上自動出現報告。

**依據：** `docs/plans/2026-12-06-digua-design.md` 第 3-5、4-3 節；`docs/arc42/11-risks-and-technical-debt.md` 的 11.6、11.7。

---

## 一、DB 影響

### 事前調查（PoC 驗證用的 repo）

- Dapper 呼叫 800 多處，`ExecuteAsync` 379、`QueryAsync` 338、`QuerySingle*` 78
- SQL 的寫法：`@"..."` 字面字串最多，`$@"..."` 插值字串 59 處，也有常數串接與 local 變數；`StringBuilder` 只有 1 個檔、`sql +=` 3 處
- `IN @Ids` 有 364 處：這是 Dapper 執行時才展開的寫法，不是合法 SQL，解析前要改成 `IN (@Ids)`
- `ExecuteAsync` 也可能是別的套件（Polly）的方法，判斷 Dapper 要看語意：方法屬於 `Dapper.SqlMapper`

### extractor

1. 找 DB 呼叫點：`Dapper.SqlMapper` 上的方法（引數對應到參數 `sql`）、建構子第一個參數是 SQL 的 `*Command`、指定給 `CommandText` 的值
2. 還原 SQL 字串：常數、字面字串、插值字串（洞填常數，填不出來就放佔位符 `__digua_hole__`）、`+` 串接、只賦值一次的 local、`static readonly` 欄位的初始值；其他寫法記進 `unresolved`，原因 `dynamic-sql`
3. 快照新增 `db_access`：`from`、`sql`、`connection_hint`（Dapper 呼叫的接收者，例如 `adExchange`）、`evidence`

### Rust

1. `core::sql`：`sqlparser`（MySQL dialect）解析，`UPDATE`／`INSERT`／`DELETE` 的目標表記成那個操作，其他出現的表記成 `SELECT`；先把 `IN @x` 改成 `IN (@x)`；解析失敗改用規則抓 `FROM`、`JOIN`、`INTO`、`UPDATE` 後面的名稱，標 `heuristic`；表名是佔位符的記成動態表名
2. `core::impact`：從每個改動往下走（`calls`、`implements`、`overrides`），收集碰到的 `db_access`，算出每個改動碰到的表與操作，再彙總成整份報告的表清單
3. 報告：每個改動列它碰到的表；開頭彙總「這次 MR 會碰到的表」

### 測試

- extractor fixture：Dapper 替身（`Dapper.SqlMapper` 自己寫最小的擴充方法）、字面字串、插值字串（常數洞、動態表名洞）、常數串接、local、`StringBuilder`（要記成 `dynamic-sql`）、名稱一樣但不是 Dapper 的 `ExecuteAsync`（對照組）
- `core::sql`：每種語句的操作、`IN @x`、多條語句、動態表名、解析失敗時的規則退路

## 二、報告可讀性

1. 每個改動帶上 symbol 的種類與名稱，報告顯示短名（去掉 namespace），JSON 保留完整 id
2. 報告開頭先放總覽表：每個改動影響幾個入口（依種類分）、碰到哪些表
3. 每個改動的入口依種類分組；路徑放進 `<details>` 收合
4. 追不到入口的建構子另外歸成「由框架建立的建構子」，說明原因（11.6）

## 三、CI 整合

1. `digua publish --forge gitlab|github --report <資料夾> [--artifact-url <網址>]`：用 marker 找出既有的 comment，有就原地更新，沒有就新增；用 `curl` 打 API（不加 TLS 相依），token 用 header 檔傳，不放在命令列
2. 超過 forge 的長度上限時截斷，附上 artifact 連結
3. `ci-templates/gitlab/digua.yml`、`ci-templates/github/digua.yml`：MR／PR 觸發，`allow_failure`／`continue-on-error`
4. GitHub Actions 的 release workflow：tag 時編出 musl 執行檔與 extractor，打包成 tarball
