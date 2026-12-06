# 7. 部署視圖

| 產出物 | 形式 | 怎麼跑 |
|---|---|---|
| `digua` | musl 靜態執行檔，約 9 MB | 直接執行 |
| C# extractor | 依賴 framework 的 DLL，放在 `extractor/` | 用 `dotnet extractor/digua-extractor-csharp.dll` 執行；它從被分析專案所用的 SDK 載入 Roslyn |

推 `v*` tag 時，`.github/workflows/release.yml` 把兩者打包成 `digua-linux-x64.tar.gz`（約 3.4 MB）放到 GitHub release。

CI 端用 `ci-templates/` 底下的範本：從 `DIGUA_DOWNLOAD_URL` 下載 tarball、跑 `analyze`、把報告存成 artifact、跑 `publish`。GitLab 的範本用 `mcr.microsoft.com/dotnet/sdk:10.0` image，因為 extractor 要 build 被分析的專案。
