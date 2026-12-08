# 7. 部署視圖

| 產出物 | 形式 | 怎麼跑 |
|---|---|---|
| `digua` | musl 靜態執行檔，約 9 MB，HTML 報告的範本已經編在裡面 | 直接執行 |
| C# extractor | 依賴 framework 的 DLL，放在 `extractor/` | 用 `dotnet extractor/digua-extractor-csharp.dll` 執行；它從被分析專案所用的 SDK 載入 Roslyn |
| TypeScript extractor | esbuild 打包成單一 CommonJS 檔，TypeScript 編譯器和 graphql 解析器都包在裡面，約 9.6 MB | 用 `node extractor/digua-extractor-typescript.cjs` 執行，Node 20 以上；不需要被分析 repo 的 `node_modules` |

推 `v*` tag 時，`.github/workflows/release.yml` 把三者打包成 `digua-linux-x64.tar.gz` 放到 GitHub release。加上 TypeScript extractor 之前約 3.4 MB，它壓縮後再多約 1.7 MB。

使用者下載 tarball 解開，在本機跑 `digua`；兩個 extractor 都傳，repo 裡沒有對應語言的專案時，那個 extractor 回傳空快照。C# extractor 要 build 被分析的專案，本機要有對應版本的 .NET SDK；TypeScript extractor 要 Node 20 以上。
