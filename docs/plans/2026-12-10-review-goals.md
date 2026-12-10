# digua 要解決的兩件事

## 前提

AI 產生程式碼的速度，已經快到沒有人能一行一行看。我們想做到的是：MR 不用 review 就能 merge，或者簡單看過就能 merge。

要做到這點，靠的不是 review，是這幾層防線：

1. 架構要好，而且人要清楚自己要的架構長怎樣。
2. 用測試守住架構：相依方向不能亂；某類功能要用指定的套件，不要自己造輪子；某類操作一定要經過指定的 class，不能繞過。
3. 用 lint 擋掉低品質的寫法：命名、換行這類可讀性問題，還有容易出事的寫法，例如濫用 `useEffect`、在框架裡用 `document.querySelector`。
4. 完整的情境測試。
5. 最後才是 skill。寫了 skill 不代表 AI 會照做。

第 2、3 點有個共同的難處：你得先有架構的概念，才知道哪些寫法該擋。digua 要補的就是這一塊。

## 目標一：讓人看懂功能的架構和整個 codebase 的架構

先有概念，才知道什麼東西不該出現在 codebase 裡。

用法是對話：「我想看報表相關的架構」。

1. AI 判斷哪些入口、class、資料表跟「報表」有關，挑出起點。
2. digua 從這些起點把呼叫鏈和相依算出來，產生一份資料。
3. viewer 把這份資料畫出來。

AI 只負責挑起點，圖上的每個節點和每條線都由 digua 算出來，AI 不能自己畫。

## 目標二：看 MR 時，馬上知道該看哪裡

測試全過時，可以相當有把握相依沒壞、沒有已知的壞寫法。但測試只擋得住**已經寫成規則**的東西，這幾種情況擋不到：

- **新東西**：例如新做一個畫圖表的元件，自己用 SVG 畫，沒用既有的圖表套件。這類元件是第一次出現，還沒有測試會擋。
- **新架構**：引進一種新的分層或模式，它合不合理，沒有規則可以判斷。
- **用法不好**：照著既有架構走、測試也沒擋，但用的方式不好，例如繞過了大家都會經過的那一層。

這些地方要由 AI 指出來，叫人去看。

做法分兩步：

1. **digua 列出候選**：比對 base 和 head 的快照，找出「這個 codebase 第一次出現的東西」。例如第一次 import 的外部套件、以前沒有的模組間相依、既有 class 從沒人用過的呼叫方式、新的資料夾或分層。這一步是確定的計算，不靠 AI。
2. **AI 逐條判斷**：對照團隊的約定（哪類功能用哪個套件、哪類操作要經過哪個 class），說明每一條為什麼值得看，寫成 viewer 上的筆記。

人只看被標出來的地方。看完覺得某條應該永遠擋，就寫成測試，規則會越積越完整。

前提是約定要寫下來。AI 不知道「圖表要用某某套件」，就判斷不出自己用 SVG 畫是在造輪子。

## 架構原則：AI 讀資料，不讀圖

viewer 畫的每一張圖，都來自 digua 產生的一份資料（JSON）。viewer 只負責渲染，AI 讀的是同一份資料。

這樣人看到的和 AI 讀到的一定是同一件事，AI 也沒辦法自己編出圖上沒有的線。

### 現況對照（2026-12-10）

只做到一半。

**已經符合的**：

- 資料來源只有 digua。viewer 從 `/api/report` 讀 `impact.json`，agent 用 `digua query` 讀 `head-snapshot.json`，兩邊都不讀圖，資料也都由 Rust 產生。
- 人在畫面上選了什麼，會寫進 `context.json`，agent 用 `digua context` 讀得到。

**不符合的**：viewer 不只是在渲染，它在瀏覽器裡用 TypeScript 算了一大段圖的語意，AI 看不到這些結果。例如：

- `viewer/src/lib/entry-walk.ts`：從入口沿著呼叫往下走，自己定了深度 12、最多 10 條路徑的上限。
- `viewer/src/lib/review-units.ts`：把改動整理成以頁面、API 為單位的審查單元，判斷哪些是測試。
- `viewer/src/lib/review-depth.ts`、`card-reveals.ts`、`card-neighbors.ts`：決定哪些卡片要顯示、誰是誰的上層。
- `viewer/src/lib/class-lineage.ts`、`dispatch-edges.ts`、`architecture-edges.ts`：補出 class 之間的線。

Rust 那邊 `crates/core/src/impact/` 也有自己的往上追、往下追。等於「什麼東西連到什麼」有兩套實作，一套給人看，一套給 AI 查，結果可能對不上。AI 說「這條路徑會經過 X」，畫面上卻不一定畫得出來，反過來也一樣。

### 要調整的方向

把 viewer 的計算拆成兩種：

| 種類 | 例子 | 放哪裡 |
|---|---|---|
| 語意：圖上有哪些節點、哪些線、哪些路徑、怎麼分組 | 入口往下走、審查單元、class 之間的線、走幾層的上限 | 搬到 Rust core，產生一份給畫面用的資料（ViewData），AI 用指令讀同一份 |
| 呈現：怎麼擺、怎麼畫、現在展開到哪 | ELK 排版、卡片寬度、線怎麼繞、顏色、收合 | 留在 viewer |

判斷的標準是：如果 AI 需要知道這件事，才能跟人講同一張圖，它就屬於語意，要搬到 Rust。

## 目標架構（2026-12-10 定案）

整個專案分三層：extractor、analyzer、render。AI 跟 render 讀同一份資料。

### 總覽

```
被分析的 repo
   │
   ▼
┌─ extractor（每種語言一個程式：C#、TypeScript…）────────────────┐
│   reader 模組 ──→ collector 模組 ──→ SnapshotBuilder            │
└──────────────────────────┬────────────────────────────────────┘
                           │ Snapshot JSON（共用格式 #1）
                           ▼
┌─ analyzer（Rust，crates/core，不分語言、不碰 IO）───────────────┐
│   merge → link → CodeGraph → compare → trace                   │
│                     ↓                                          │
│   view builders（review／feature／architecture）+ novelty rules │
└──────────────────────────┬────────────────────────────────────┘
                           │ ViewData JSON（共用格式 #2）
             ┌─────────────┼──────────────┐
             ▼             ▼              ▼
      viewer（畫圖）  summary.md（文字）  AI（digua query／context／note）
```

### repo 結構

`←` 後面是改之前的位置。

```
digua/
│
├─ schemas/                         共用格式（三層之間只靠這裡的約定溝通）
│  ├─ extractor-request.schema.json     cli → extractor
│  ├─ snapshot.schema.json              extractor → analyzer
│  └─ view-data.schema.json             analyzer → render／AI      【新增，取代 impact.json】
│
├─ extractors/                      ① extractor：每種語言一個程式
│  ├─ csharp/                           Roslyn
│  │  ├─ Reader/        ProjectReader        ← Build/、Roslyn/
│  │  ├─ Collectors/    Collector、EntrypointRule  ← Graph/
│  │  ├─ Snapshot/      SnapshotBuilder、快照型別  ← GraphBuffer.cs、Model/
│  │  └─ ExtractionRun.cs
│  └─ typescript/                       TypeScript Compiler API
│     ├─ reader/        ProjectReader        ← program-factory.ts、project-discovery.ts
│     ├─ collectors/    Collector、EntrypointRule  ← route-collector.ts、request-collector.ts…
│     ├─ snapshot/      SnapshotBuilder      ← graph-buffer.ts、snapshot-model.ts
│     └─ extraction-run.ts
│
├─ crates/
│  ├─ core/                         ② analyzer：不分語言、純函式、不碰 IO
│  │  ├─ schema/        Snapshot 型別
│  │  ├─ merge/         合併同一版本的多種語言快照
│  │  ├─ link/          前端請求接到後端入口
│  │  ├─ compare/       比對 base 和 head
│  │  ├─ graph/         CodeGraph：呼叫索引              ← impact/caller_index、callee_index
│  │  ├─ trace/         往上追入口、往下追表和外部服務    ← impact/、sql/
│  │  ├─ view/          ViewData 型別與產生器
│  │  │  ├─ review      看 MR                            ← impact/、extension/、viewer 的語意計算
│  │  │  ├─ feature     目標一：功能子圖（之後做）
│  │  │  ├─ architecture 整個 codebase                   ← extension/system_map_builder.rs
│  │  │  └─ novelty/    目標二：NoveltyRule（之後做）
│  │  ├─ summary/       ③ render（文字）：ViewData → summary.md
│  │  └─ query/         AI 的查詢：只讀 ViewData
│  │
│  └─ cli/                          外殼：串起各層，不放規則
│     ├─ git            抽出兩個版本
│     ├─ runner/        啟動各語言 extractor
│     ├─ report_folder  讀寫 Snapshot、ViewData、notes、context
│     ├─ 指令           analyze、query、note、context
│     └─ serve          把 ViewData、notes 給 viewer
│
├─ viewer/                          ③ render（畫面）：只吃 ViewData
│  └─ src/
│     ├─ view-data/     讀 ViewData                      ← parse-report.ts
│     ├─ layout/        排版、繞線、卡片大小              ← elk-graph.ts、lane-routes.ts…
│     ├─ filter/        照現成欄位挑要顯示的（深度、只看改動）
│     ├─ components/    Vue 元件
│     └─ i18n/
│
├─ xtask/                           守規則：註解、命名、模組 import 方向
├─ fixtures/                        各層的測試範例
└─ docs/arc42/                      架構文件
```

### 各層怎麼接

```
被分析的 repo
     │  git archive（cli）
     ▼
① extractors/<語言>      ◀── ExtractorRequest（cli 用 stdin 送進去）
     │
     │  Snapshot JSON
     ▼
② crates/core            merge → link → compare → graph → trace → view
     │
     │  ViewData JSON
     ├──────────────▶ ③ viewer             畫圖
     ├──────────────▶ ③ core/summary       寫 summary.md
     └──────────────▶    core/query ◀── AI（digua query／note／context）
```

### 三條規則

1. **層與層之間只透過 `schemas/` 裡的格式溝通。** extractor 不知道 analyzer 怎麼用快照，viewer 不知道 ViewData 怎麼算出來。
2. **相依只能往下。** ① → ② → ③，下游不能回頭碰上游，cli 只負責串接。extractor 內部也一樣：reader → collectors → snapshot。
3. **人和 AI 看同一份 ViewData。** 畫面上每一個節點、每一條線，在 ViewData 裡都找得到。viewer 可以挑、可以藏、可以排版，但不能自己沿著邊走圖、生出新的節點或線。

## 下一步

1. 照上面的目標架構重整（進行中）。
2. 重整完再決定先做目標一還是目標二。
3. 目標二需要的團隊約定（哪類功能用哪個套件、哪類操作要經過哪個 class）要寫成 AI 可以對照的格式，位置還沒定。
