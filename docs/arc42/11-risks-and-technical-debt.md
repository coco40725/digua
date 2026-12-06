# 11. 風險與技術債

依「撞上時會不會有人知道」排序，無聲的排前面。

## 無聲的

### 11.1 靜態分析追不到的呼叫，看起來像沒有影響

reflection、event、delegate、跨服務的 HTTP 和 Kafka 呼叫，靜態分析追不到。報告會把已知的斷點列出來，但沒被辨識成斷點的，就只是一條沒畫出來的邊。

**落點**　`unresolved` 的原因清單（`schemas/snapshot.schema.json`，PoC 時建立）

### 11.2 DI 動態註冊

用反射或 Scrutor 掃描組件註冊的服務，靜態掃描抓不到（9.4）。介面呼叫會變成 `ambiguous` 或 `unresolved`。

**落點**　`extractors/csharp/`（PoC 時建立）

## 會被看見的

### 11.3 舊版 .NET 專案分析不到

`net462` 這類無法在 Linux build 的專案，報告會標成略過（9.7）。

### 11.4 `ra_ap_syntax` 不保證相容

`xtask` 用的是 rust-analyzer 內部 API 的發布版，鎖在 `=0.0.369`。升版時規則的實作可能要跟著改。

**落點**　`xtask/Cargo.toml`
