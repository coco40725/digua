# 7. 部署視圖

| 產出物 | 形式 | 怎麼跑 |
|---|---|---|
| `digua` | 每個平台一支執行檔：Linux 是 musl 靜態執行檔，macOS 和 Windows 是各自的原生執行檔；HTML 報告的範本都編在裡面 | 直接執行 |
| C# extractor | 依賴 framework 的 DLL，放在 `extractor/`，五個平台用同一份 | 用 `dotnet extractor/digua-extractor-csharp.dll` 執行；它從被分析專案所用的 SDK 載入 Roslyn |
| TypeScript extractor | esbuild 打包成單一 CommonJS 檔，TypeScript 編譯器和 graphql 解析器都包在裡面，約 9.6 MB，五個平台用同一份 | 用 `node extractor/digua-extractor-typescript.cjs` 執行，Node 20 以上；不需要被分析 repo 的 `node_modules` |
| 點兩下的啟動檔 | macOS 是 `digua.command`，Linux 是 `digua.desktop`，Windows 是 `digua.bat`，跟 `digua` 放在同一層 | 開一個終端機視窗跑 `digua serve`；關掉視窗 digua 就停了 |

## 發布

release-please 打好 tag 之後（9.75），`.github/workflows/release.yml` 呼叫 `package.yml`：先在 Linux 上把兩個 extractor 各 build 一次，再到五個平台的 runner 上各自編 `digua`、打包；最後把五個壓縮檔、`SHA256SUMS`、`VERSION` 傳到 GitHub release（9.99）。

| 平台 | 壓縮檔 | runner | Rust target |
|---|---|---|---|
| Linux x64 | `digua-linux-x64.tar.gz` | `ubuntu-latest` | `x86_64-unknown-linux-musl` |
| Linux arm64 | `digua-linux-arm64.tar.gz` | `ubuntu-24.04-arm` | `aarch64-unknown-linux-musl` |
| macOS Apple Silicon | `digua-macos-arm64.tar.gz` | `macos-latest` | `aarch64-apple-darwin` |
| macOS Intel | `digua-macos-x64.tar.gz` | `macos-latest` | `x86_64-apple-darwin` |
| Windows x64 | `digua-windows-x64.zip` | `windows-latest` | `x86_64-pc-windows-msvc` |

壓縮檔裡沒有外層資料夾，解開就是 `digua`（Windows 是 `digua.exe`）、`extractor/` 和那個平台的啟動檔。`SHA256SUMS` 是 `sha256sum` 的格式，`VERSION` 只有一行版本號（不帶 `v`）。`ci.yml` 每次 push 和 PR 都跑同一個 `package.yml`，只是不上傳。

## 安裝

| 系統 | 指令 | 裝到哪裡 |
|---|---|---|
| macOS、Linux | `curl -fsSL https://raw.githubusercontent.com/coco40725/digua/main/install.sh \| sh` | 整包解到 `~/.local/share/digua/`，`~/.local/bin/digua` 是指過去的 symlink |
| Windows | `irm https://raw.githubusercontent.com/coco40725/digua/main/install.ps1 \| iex` | 整包解到 `%LOCALAPPDATA%\digua\`，這個資料夾加進使用者的 PATH |

兩支腳本都先下載壓縮檔和 `SHA256SUMS`，比對過才解開；解到旁邊的暫存資料夾，再把舊的整個換掉。`DIGUA_RELEASE_URL` 可以換掉下載的網址（測試用 `file://`），`DIGUA_INSTALL_DIR`、`DIGUA_BIN_DIR` 可以換掉安裝位置。

也可以直接到 release 下載壓縮檔自己解開，`digua` 照樣找得到旁邊的 `extractor/`。兩個 extractor 都附，repo 裡沒有對應語言的專案時，那個 extractor 回傳空快照。C# extractor 要 build 被分析的專案，本機要有對應版本的 .NET SDK；TypeScript extractor 要 Node 20 以上。

## 更新與檢查

裝好之後跑 `digua doctor`，列出 git、.NET SDK、Node、gh、glab、快取資料夾、port 和 extractor 各找到什麼、拿來做什麼，找不到的寫怎麼裝；它不判斷過不過，真的缺了要用的東西，是分析一開始就停下來說（9.101）。`digua self-update` 下載這個平台最新的壓縮檔，比對 `SHA256SUMS` 之後換掉安裝資料夾裡的檔案，`--check` 只說有沒有新版（9.102）。
