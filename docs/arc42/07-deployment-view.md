# 7. 部署視圖

| 產出物 | 形式 | 怎麼跑 |
|---|---|---|
| `digua` | musl 靜態執行檔 | 直接執行，不需要任何 runtime |
| C# extractor | 依賴 framework 的 DLL | 用被分析 repo 自己的 `dotnet` 執行，Roslyn 版本因此跟那個 repo 的 SDK 一致 |

兩者打包成一個 tarball 放在 release；`ci-templates/` 底下的 GitLab 和 GitHub template 下載後直接用。

發布流程、template 的細節尚未實作。
