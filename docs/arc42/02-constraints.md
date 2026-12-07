# 2. 約束條件

## 技術約束

| 約束 | 原因 | 影響 |
|---|---|---|
| `digua` 執行檔不依賴任何 runtime | 要在各種語言 repo 的 CI image 裡跑（9.1） | 用 Rust 寫，release 編成 musl 靜態執行檔；相依套件不能帶 C 程式碼（9.17） |
| 被分析的 C# repo 要用 .NET SDK 8.0.100 以上 | build 重播用的 `-getItem` 需要 MSBuild 17.8（9.7） | 舊 SDK 的 repo 分析不了 |
| CI 跑在 Linux | GitLab runner 和 GitHub Actions 都是 Linux | `net462` 這類只能在 Windows build 的專案會被略過（11.10） |
| TypeScript extractor 要 Node 20 以上 | GitLab 範本在 .NET SDK image 裡用 apt 裝 Node，Debian 給的是 20 版（9.20） | bundle 的目標是 Node 20；graphql 鎖在 16 版，17 版要 Node 22 |
| Rust 版本鎖在 `rust-toolchain.toml` | clippy 的規則和門檻跟版本綁在一起（9.10） | 升版時要重測門檻 |

## 組織約束

| 約束 | 影響 |
|---|---|
| 工具只提供資訊，不擋 merge | GitLab template 設 `allow_failure: true`，GitHub template 設 `continue-on-error: true` |
| repo 放在個人 GitHub，之後可能開源 | 不放公司的程式碼和 repo 名稱；寫程式準則只沿用概念、重新實作；第三方 skill 不放進 repo |
