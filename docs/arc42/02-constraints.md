# 2. 約束條件

## 技術約束

| 約束 | 原因 | 影響 |
|---|---|---|
| `digua` 執行檔不依賴任何 runtime | 要在各種語言 repo 的 CI image 裡跑（9.1） | 用 Rust 編成 musl 靜態執行檔 |
| 分析 C# 需要 .NET SDK 8.0.100 以上 | build 重播用的 `-getItem` 需要 MSBuild 17.8（9.7） | 舊 SDK 的 repo 無法分析 |
| CI 跑在 Linux | GitLab runner 與 GitHub Actions 都是 Linux | `net462` 這類 Windows 專用的專案略過（11.3） |
| Rust 版本鎖在 `rust-toolchain.toml` | clippy 規則與門檻跟版本綁在一起（9.10） | 升版時要重測門檻 |

## 組織約束

| 約束 | 影響 |
|---|---|
| 工具只提供資訊，不擋 merge | CI template 預設 `allow_failure: true` |
| repo 放在個人 GitHub，之後可能開源 | 不放公司的程式碼；寫程式準則只沿用概念、重新實作；第三方 skill 不放進 repo |
