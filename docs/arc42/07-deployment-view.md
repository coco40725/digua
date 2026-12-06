# 7. 部署視圖

| 產出物 | 形式 | 怎麼跑 |
|---|---|---|
| `digua` | Rust 執行檔（預計編成 musl 靜態執行檔） | 直接執行 |
| C# extractor | 依賴 framework 的 DLL | 用 `dotnet digua-extractor-csharp.dll` 執行；它從被分析專案所用的 SDK 載入 Roslyn |

目前只能從原始碼 build 出這兩個東西。打包成 tarball 放 release、`ci-templates/` 底下的 GitLab 和 GitHub template，都尚未實作。
