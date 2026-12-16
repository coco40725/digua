# 給 agent 的 digua 使用說明

使用者收到一個 MR，請你用 digua 幫忙審。使用者看畫面、問你問題；你用 digua 的指令查資料回答，覺得值得留在畫面上的結論寫成筆記。對話留在終端機：可能是使用者自己開的，也可能是 `digua serve` 畫面裡的終端機面板，裡面跑的就是你。畫面不做聊天。

下面的範例都來自 `fixtures/demo` 的虛構商店。

## 讀哪一份報告

`digua query`、`digua context`、`digua note`、`digua focus` 都讀一份報告資料夾。範例都沒寫 `--report`，digua 照這個順序找：

1. 有給 `--report <報告資料夾>` 就用它。
2. 你在 `digua serve` 畫面的終端機面板裡：用那個 serve 現在開著的報告。使用者在起始頁換一份報告，下一個指令就跟著換。那個 serve 還沒開報告，或開著的報告資料夾被刪掉了，指令會失敗，訊息會寫 serve 的網址和該怎麼做。
3. 不在面板裡（例如使用者自己開的終端機）：本機開著報告的 `digua serve` 只有一個，或好幾個都開著同一份，就用那一份。

都找不到、或好幾個 serve 開著不同的報告時，結束碼 1，stderr 列出每個 serve 的網址和報告資料夾，請加上 `--report`。已經關掉的 serve 不算。`digua context` 的輸出有 `report` 欄位，寫的是這次讀的報告資料夾，要讀 `summary.md` 時看這裡。

這份說明也可以用 `digua guide` 印出來，內容跟你用的 digua 版本一致。

## 1. 分析

```bash
digua analyze --repo <repo> --base origin/main --head HEAD \
  --csharp-extractor <dll> --typescript-extractor <cjs> --out <報告資料夾>
```

兩個 extractor 至少給一個：C# 是 `digua-extractor-csharp.dll`，TypeScript 是 `digua-extractor-typescript.cjs`，release 的壓縮檔放在 `extractor/` 底下。要分析的 repo 有 `.csproj` 卻找不到 .NET SDK、或有 `package.json`、`tsconfig.json`、`jsconfig.json` 卻找不到 Node.js 時，`digua analyze` 一開始就以結束碼 1 結束，stderr 寫缺哪一個、這個 repo 為什麼要用（例如 `src/Shop/Shop.csproj`），和怎麼裝；照著裝好再跑。repo 用不到的那一個找不到時，那個 extractor 直接略過。想看這台電腦有什麼，跑 `digua doctor`：每一項列出找到的版本或路徑、拿來做什麼，找不到的多一行怎麼裝；它不判斷過不過，結束碼都是 0。`--base` 可以填目標 branch，實際比的是它和 `--head` 的 merge-base。選用的參數有 `--schema-dump <檔案>`（匯出的資料表結構）和 `--source-url <網址樣板>`（畫面上原始碼連結的樣板），完整說明看 `digua analyze --help`。

報告資料夾裡會有 `view-data.json`、`summary.md`、`report.html`，和兩份完整快照 `base-snapshot.json`、`head-snapshot.json`。`view-data.json` 就是畫面畫的那一份資料（格式見 `schemas/view-data.schema.json`），之後的查詢都讀它，所以你查到的跟使用者在畫面上看到的是同一份，也不用重跑分析。

先讀 `summary.md`，掌握這次改了什麼、影響到哪些頁面和 API。

## 2. 開畫面

```bash
digua serve --report <報告資料夾>
```

第一行會印出網址（預設 `http://127.0.0.1:5310/`），把網址轉給使用者。這個指令會一直跑，請放在背景。stdout 接著終端機時 digua 會自己打開瀏覽器；放在背景、stdout 被接走時不會，不想開也可以加 `--no-open`。

只聽 `127.0.0.1`。port 被占用時加 `--port <別的號碼>`，`--port 0` 由系統挑一個空的。

畫面右邊有終端機面板，第一次打開時在 PTY 裡啟動 `PATH` 上的 `claude`（找不到就是 `$SHELL`），工作目錄是 `digua serve` 啟動的目錄。要跑別的指令，加 `--terminal-command "<指令和參數>"`（或設環境變數 `DIGUA_TERMINAL_COMMAND`），用空白切開、不支援引號。你已經在使用者的終端機裡跑、不需要面板的話，使用者可以把它收起來，面板不會影響你下的指令。

面板裡的程式多拿到兩樣東西：環境變數 `DIGUA_SERVE_STATE`（指向這個 serve 的狀態檔，上面「讀哪一份報告」的第 2 步靠它），以及 `PATH` 最前面多一個只放 `digua` 的資料夾，所以面板裡的 `digua` 一定是開這個畫面的那一個。程式是 `claude` 時，serve 另外加上 `--plugin-dir`，載入只在這次有效的 digua skill（`digua:digua`），使用者問架構或 MR 時它會叫你先讀這份說明；不會寫進使用者的 `~/.claude` 或專案設定。

在面板以外的 `claude` 也想有這個 skill，請使用者自己跑一次：

```bash
digua skill install                      # 寫到 ~/.claude/skills/digua/SKILL.md（有設 CLAUDE_CONFIG_DIR 就寫那裡）
digua skill install --dir .claude/skills # 只給某個專案
```

`digua skill show` 印出 skill 的內容。

使用者不需要筆記和選取時，也可以直接用瀏覽器打開報告資料夾裡的 `report.html`；單獨打開時畫面不會送出選取，也看不到筆記。

## 3. 使用者說「這裡」時，先看畫面

```bash
digua context
```

```json
{
  "mode": "review",
  "unit": "/orders/:id/edit",
  "selected": ["cs:Shop.Api:M:Shop.Api.Orders.OrderService.UpdateAsync(System.Int32,System.Decimal)"],
  "updated_at": "2026-12-08T13:50:41Z"
}
```

- `mode`：`review` 是 MR 審核，`architecture` 是系統架構
- `unit`：MR 審核模式下正在看的頁面或 API
- `selected`：使用者點選的卡片或方法，是完整的 symbol id，可以直接拿去查
- `focus`：畫面正在顯示你用 `digua focus` 寫的聚焦時，是那個聚焦的名稱；使用者按了「顯示全部」、關掉局部圖，或從來沒聚焦過，就沒有這個欄位
- `report`：這次讀的報告資料夾（上面的範例省略了）

畫面還沒送過選取時（報告資料夾裡沒有 `context.json`）會回 `{"mode":null,"report":"<報告資料夾>"}`。關掉畫面後，`context.json` 留著的是最後一次的選取，看 `updated_at` 判斷新舊。加 `--format text` 是給人看的格式。

## 4. 回答問題

四種問題，預設輸出 JSON，加 `--format text` 是給人看的縮排文字。

| 問題 | 指令 |
|---|---|
| 這個方法是什麼、誰呼叫它、它呼叫誰、它的 SQL 碰哪些表 | `digua query symbol <名稱或 id>` |
| 改了它會影響哪些入口、往下會碰哪些表 | `digua query impact <名稱或 id>` |
| 這張表被誰讀寫 | `digua query table <表名>` |
| 這個頁面或 API 走了哪些路 | `digua query route <route>` |

名稱可以只寫方法名（`SaveAsync`）、類別加方法名（`OrderRepository.SaveAsync`），或完整 id。表名可以不帶 schema（`orders` 會對到 `shop.orders`）。SQL 裡同一張表有時寫 schema、有時不寫，而且只有一個帶 schema 的寫法時，報告會併成帶 schema 的那個名字。

`digua query impact OrderRepository.SaveAsync` 的輸出（排版過，入口只列第一個）：

```json
{
  "symbol": {
    "id": "cs:Shop.Api:M:Shop.Api.Orders.OrderRepository.SaveAsync(Shop.Api.Orders.Order)",
    "name": "OrderRepository.SaveAsync",
    "kind": "method",
    "location": { "path": "backend/Shop.Api/Orders/OrderRepository.cs", "start_line": 31, "end_line": 37 }
  },
  "entrypoints": [
    {
      "id": "cs:Shop.Api:M:Shop.Api.Checkout.CheckoutController.Place(Shop.Api.Orders.Order)",
      "route": "POST /checkout",
      "kind": "http",
      "names": ["CheckoutController.Place", "CheckoutService.PlaceAsync", "cs:Shop.Api:M:Shop.Api.Orders.IOrderRepository.SaveAsync(Shop.Api.Orders.Order)", "OrderRepository.SaveAsync"]
    }
  ],
  "tables": [
    { "table": "shop.order_items", "operations": ["INSERT", "DELETE"], "heuristic": false },
    { "table": "shop.orders", "operations": ["UPDATE"], "heuristic": false }
  ]
}
```

（`path` 欄位列出同一條路徑上每一步的完整 id，這裡省略。`names` 裡找不到短名稱的那一步，例如上面的介面方法，會直接寫完整 id。）

頁面也算入口：`kind` 是 `page`，`route` 是前端路由（例如 `/orders/:id/edit`），`names` 從 `route /orders/:id/edit` 開始，經過前端元件接到後端。

### 名稱對到好幾個時

`impact` 會以結束碼 2 結束，stdout 是候選清單：

```json
{ "candidates": [ { "id": "...", "name": "OrderRepository.LoadAsync", ... }, ... ] }
```

挑一個最像的 `id` 再問一次。不確定是哪個就問使用者。`symbol` 遇到好幾個時直接列出候選，結束碼是 0。

### 找不到時

結束碼 1，stderr 會說找不到什麼。報告資料夾裡沒有 `view-data.json`、或是舊版 digua 產生的時，會提醒先跑 `digua analyze`。

## 5. 看一個功能的架構

使用者說「我想看報表相關的架構」時，你負責挑起點或精選卡片，要看哪些卡由 digua 算，你不自己畫。digua 把結果寫成報告資料夾的 `focus.json`，畫面讀到之後，在原本的系統架構圖上把那幾張卡挑出來、展開該看的成員、選好起點。`focus.json` 只放卡片的 key 和節點 id，不放線，線一律照 `view-data.json` 畫。

先要有一份只看架構的報告：`--base` 和 `--head` 給同一個 branch，只跑一次 extractor、不做比對，跟起始頁的「只看架構」一樣。MR 的報告也能用，看的是 head 那一版。

```bash
digua analyze --repo <repo> --base HEAD --head HEAD \
  --csharp-extractor <dll> --typescript-extractor <cjs> --out <報告資料夾>
```

用關鍵字找起點候選：

```bash
digua query search order
```

回傳四類：`symbols`、`entrypoints`（頁面和 API 的 route）、`tables`、`cards`（類別、介面、前端檔案、頁面）。每類最多 20 個，`total` 是總共對到幾個；候選的 `seed` 欄位可以原樣交給 `--seed` 或 `--show`。名稱、route、id、檔案路徑含有關鍵字（不分大小寫）就算對到。

挑好就下 `digua focus`。四種目標參數都可以給好幾次，也可以混著用，目標字串支援方法名／完整 id、`table:<表名>`、`card:<卡片 id>` 或頁面／API route：

| 參數 | 做什麼 |
|---|---|
| `--seed <目標>` | 起點。digua 從它往下走到資料表和外部服務，往上走到會用到它的頁面、API、排程，走到的成員都展開、所在的卡都顯示；建議搭配 `--depth 1` 或 `--depth 2` 避免展開過大 |
| `--depth <層數>` | 限制每個 `--seed` 往上下游各展開幾層；不給時會走到入口／資料表或 `node_limit` 上限 |
| `--show <目標>` | 直接顯示這張卡，通常寫 `card:<卡片 key>`；不展開成員，整張卡照原樣放（適合精選 6～12 張主幹卡） |
| `--expand <目標>` | 顯示這個成員和它所在的卡 |
| `--select <目標>` | 選取這張卡或這個成員；沒給 `--select` 時選起點 |
| `--name <名稱>` | 畫面上顯示的名字，預設 `focus` |

回傳卡片超過 16 張時會帶 `too_large: true` 與 `hint`，建議改用 `--show`／`--expand`／`--select` 精選 6～12 張主幹卡，或加上 `--depth 1` 縮減範圍。

```bash
digua focus --name order-audit \
  --seed card:cs:Shop.Api.Orders.OrderAudit --seed table:shop.orders \
  --show card:external:Sentry
```

```json
{"name":"order-audit","card_count":30,"member_count":34,"selected_count":2,"unresolved":[],"unreached":[],"truncated":false,"node_limit":300,"cut_at":[],"head":"3bd668d…","path":"<dir>/focus.json"}
```

（排版過，`head` 縮短了。）

- 焦點只有一份，存在報告資料夾的 `focus.json`，新的蓋掉舊的。畫面每 2 秒讀一次，只有畫面打開之後才寫進來的聚焦會切過去；打開時就在的那份不會把畫面拉走，狀態列只留「回到 agent 聚焦」。要使用者看到，就在畫面開著的時候再跑一次 `digua focus`。
- 經過後端 API 時，只沿著前端打這支 API 的請求繼續往上走到頁面，不會從 API 走到不相干的呼叫端。
- 目標對不到任何東西時以結束碼 1 結束，stderr 寫是哪一個，什麼都不存；先用 `query search` 找對的寫法。
- 目標對到好幾個 symbol 時，跟 `query impact` 一樣以結束碼 2 結束，stdout 寫是哪個 `target`、它的用途（`role`）和候選清單，什麼都不存。挑一個 `id` 再跑一次。
- `truncated` 是 `true` 時，有地方因為上限停下來了：每個方向最多 `node_limit` 個節點，`cut_at` 是停下來的節點。跟使用者講圖不完整，或換範圍小一點的起點。
- `unreached` 是往上走不到任何入口的起點，可能沒人用、只有測試在用，也可能中間有追不到的呼叫。
- 之後對同一個報告資料夾重新跑 `digua analyze`（例如 branch 有了新的 commit），`focus.json` 會用你原本給的目標字串自動重算。新版本對不到的目標列在 `unresolved`（`role` 寫它原本是起點、顯示、展開還是選取），不會被默默拿掉。

要回到完整的架構圖：

```bash
digua focus --clear
```

`--clear` 時，如果畫面正停在你的聚焦，局部圖會關掉，回到相依地圖。

畫面怎麼顯示焦點（要 `digua serve` 開著的畫面才會跟著動，直接打開 `report.html` 不會）：

- 2 秒內切到系統架構，打開局部圖：選取的卡或成員是起點，只畫焦點列出的卡和它們之間的線，無關的卡不畫。使用者正在看的局部圖會被換掉。
- 局部圖標題下面寫「agent 聚焦：名稱」，`unresolved`、`unreached`、`truncated` 有東西時也寫在那裡。
- 收到聚焦算瀏覽器歷史的一步：使用者按瀏覽器的上一頁會回到聚焦之前看的地方，按下一頁再回到聚焦。也可以按「顯示全部」改回一般的局部圖，這也算一步。
- 同一個分頁重新整理時，已經套過的聚焦不會再切一次；使用者要回去，按狀態列的「回到 agent 聚焦」。
- 一張卡都對不到時，畫面不動，狀態列寫「一張卡都對不到」。

想知道使用者還在不在看你的聚焦，用 `digua context` 看 `focus` 欄位（第 3 節）。

## 7. 看整個 codebase 的相依方向

使用者問「Api、Service、Core 之間怎麼依賴」「哪裡有循環」「有沒有下層反過來用上層」時，讀相依地圖：

```bash
digua query deps                          # 最上層
digua query deps Shop.Api                 # 展開一個專案：第一層資料夾
digua query deps backend:Shop.Api/Orders  # 再往下：子資料夾和直接放在裡面的類別
```

最上層是後端的 C# 專案和前端 `src` 底下的第一層資料夾（有好幾個前端專案時是套件）。往下每一層照硬碟上真的資料夾走，多深都可以：一層列出底下的子資料夾，以及直接放在這個資料夾裡的類別（前端是檔案）。後端照型別宣告所在的檔案分資料夾，不看 namespace；只有找不到檔案位置的型別（例如 source generator 產生的）才退回照 namespace 分，這種單元的 `kind` 是 `namespace`。一個資料夾裡沒有檔案、只有一個子資料夾時，兩層併成一步，`name` 寫成 `Schema/Fields`，`id` 還是完整路徑；專案或 `src` 底下的第一層資料夾不併。C# 14 的 extension 區塊算在包住它的 static class 裡，成員寫成 `extension(接收型別).成員`。類別沒有下一層，要看它的成員用 `query symbol`。測試資料夾、測試檔、測試專案，以及前端專案根目錄和 `src` 根目錄的檔案不算單元，只在 `skipped_test_classes`、`skipped_root_files` 記數量。

虛構商店最上層的回答（排版過，只列幾項）：

```json
{
  "scope": null,
  "units": [
    { "id": "frontend:orders", "name": "orders", "kind": "folder", "class_count": 8, "rank": 0 },
    { "id": "frontend:api", "name": "api", "kind": "folder", "class_count": 1, "rank": 1 },
    { "id": "backend:Shop.Api", "name": "Shop.Api", "kind": "project", "class_count": 29, "rank": 0 }
  ],
  "externals": [ { "id": "database", "kind": "database", "members": ["shop.customers", "shop.orders", "..."], "count": 6 } ],
  "edges": [
    { "from": "frontend:orders", "to": "backend:Shop.Api", "count": 3, "kinds": { "requests": 3 } },
    { "from": "backend:Shop.Api", "to": "database", "count": 6, "kinds": { "reads": 2, "writes": 4 } }
  ],
  "cycles": [],
  "violations": [],
  "skipped_test_classes": 1,
  "skipped_root_files": 1
}
```

- `count` 是兩端之間有幾條方法層級的邊，`kinds` 依關係分開數。實作和覆寫由實作的一方指向介面或父類別。
- `rank` 是在自己那一區（前端或後端）由上往下排第幾列，被用到的在下面；前端和後端各自從 0 排起。`isolated` 是 `true` 的單元在這一層沒有線連到同一層的其他單元，可能只連到這一層外面的單元、資料庫或外部服務。外部群組（`database`、`http`、`service:<產品>`、`other`）一律在最下面。
- `edges` 是這一層所有的線，畫面上也全部畫出來。跳層的線（有 `Api → Service → Core` 時的 `Api → Core`）一樣在這裡，它是程式碼裡真的有的依賴。
- `cycles` 是互相依賴的單元，裡面的線 `in_cycle` 是 `true`。
- 非類別的單元多兩個欄位：`kinds` 是底下各種類別卡的張數（C# 照型別宣告分 `class`、`record`、`struct`、`interface`、`enum`、`delegate`；前端檔案有元件算 `component`，沒有元件但有 `use` 開頭的函式算 `hook`，再來是 `operation`、`function`），認不出種類的不算。`nested_cycles` 是展開它之後，它那一層和底下每一層合計有幾個循環；沒有循環時不寫。想知道循環藏在哪，從最上層沿著有 `nested_cycles` 的單元往下查就好，不用每一層都展開。
- `upward` 是 `true` 的線，兩端都在這一層，起點在 core 排的順序裡排在終點後面，也就是「往回用」。畫面的相依矩陣照這個順序排，這種線落在對角線左下方。順序先照 `rank`，同一個循環的單元排在一起，循環裡拿掉 `cycle_breaks` 的線之後照用到的方向排，所以 `upward` 的線剛好就是 `cycle_breaks` 列的那幾條；不在循環裡的線不會是 `upward`。
- `cycle_breaks` 跟 `cycles` 同樣順序，每個循環一筆，告訴你拿掉哪幾條線就沒有環。`references` 是這些線的引用數合計；`exact` 是 `true` 時保證是引用數最少的一組（成員不超過 12 個），`false` 時是貪婪排法找的一組，不超過循環裡全部引用的一半，可能還有更省的。`edges` 是要拿掉的線，引用數少的排前面，每條的 `sites` 列出這些引用寫在哪：`path`、`line`、`kind`，以及兩端的 symbol id `from`、`to`（可以拿去 `query symbol`）。實作和覆寫的 `from` 是實作的那一方，`line` 是接上實作的那一行，不一定在兩端的檔案裡。`sites` 最多 10 筆，`count` 比筆數多就是沒列完。

  ```json
  "cycle_breaks": [
    {
      "references": 105,
      "exact": true,
      "edges": [
        {
          "from": "frontend:model", "to": "frontend:eform", "count": 1,
          "sites": [ { "path": "frontend/src/eform/productionRecord/model/tasks.ts", "line": 66, "kind": "implements",
                       "from": "ts:frontend/src/model/staffRoster.ts:staffSuggestions",
                       "to": "ts:frontend/src/eform/engine/models/fieldRules.ts:CodeFieldRules.listSuggestions" } ]
        },
        { "from": "frontend:eform", "to": "frontend:api", "count": 70, "sites": [ "..." ] }
      ]
    }
  ]
  ```

  跟使用者講的時候，先講只差一兩處的線（「`model` 只因為 `tasks.ts:66` 這一處實作才在循環裡」），再講整組要拿掉多少。最少的是引用數，不是改動量；搬一個介面可能一次解掉好幾處，這要你自己看程式碼判斷。
- `violations` 是違反專案自己邊界規則的線。digua 讀被分析的 repo 裡的 dependency-cruiser 設定（`.dependency-cruiser.cjs`、`.js`、`.json`），逐一判斷每個 import：線上的 `rules` 是線底下每個 import 都有被檢查時，檢查它的規則；`violated_rules` 是被違反的規則。兩個都是 `boundary_rules` 的位置，名稱和說明在那裡。`boundary_configs` 寫出每份設定檔讀得出來沒有、哪些規則因為條件不只路徑（例如 `circular`）而略過。ArchUnitNET、NetArchTest 這類寫在測試程式裡的規則讀不出方向，不會出現在線上。跟使用者講「這條線有沒有守住」時，以 `rules` 為準。
- 名稱對到好幾個單元時結束碼 2，附候選，挑一個 `id` 再問。

## 8. 看一個機制怎麼運作

使用者問「離線時資料存哪」「怎麼知道連上線、連上後做什麼」「草稿什麼時候清掉」這種跨好幾個檔案的機制時，用 `query mechanism`。它不認專案自己取的名字，認的是前端碰到瀏覽器平台 API 的地方（localStorage、sessionStorage、`online`／`offline`、`visibilitychange` 這類事件、`navigator.onLine`、自訂事件、計時器、service worker），從起點沿著同一個儲存 key 和呼叫往外長：

```bash
digua query mechanism "kind:connectivity kind:lifecycle channel:unsaved"
digua query mechanism "symbol:ForemanFigureQueue" --format text
```

起點用空白隔開，可以混著用：

- `kind:<種類>`：`storage`、`connectivity`、`lifecycle`、`event`、`timer`、`background`。
- `channel:<字>`：通道名稱裡有這段字，例如 `channel:draft` 對到 `localStorage:app.*.draft`。
- `symbol:<字>`：symbol id 裡有這段字（id 含檔案路徑，所以也能寫檔名）。專案自己包的機制用這個起點；名字對得到的 symbol（最多 5 個）另外畫出上下游。

回答的欄位：

- `channels`：用到的通道和碰到它的每個地方（`op` 是讀、寫、刪、掃、監聽、檢查等）。儲存的 key 寫成樣式，`*` 是執行時才決定的部分。兩個 key 有夠長的固定字、而且可能是同一個 key，或是同一個 key 函式產生的，就算同一個通道，會一起長進來。
- `triggers`：每個監聽或檢查的地方，`flows` 是事件觸發後呼叫的函式一路往下（最多 12 層），停在直接碰到儲存（`stores`）或送出 API 請求（`requests`）的 symbol。認不出觸發後呼叫誰時，樹根是監聽的 symbol 自己。
- `writers`：每個寫進儲存的地方，`callers` 往上找呼叫者（最多 4 層），停在頁面、入口、沒人呼叫的地方或監聽事件的地方。
- `starts`：`symbol:` 起點的 `callers` 和 `callees` 兩棵樹。
- `breaks`：靜態讀不準的地方：透過函式庫監聽（`library-listener`）、key 執行時才決定（`dynamic-key`）、key 是參數而呼叫端也讀不出來（`unresolved-parameter`）。回答使用者時要講出來，不要當成沒有。
- `tests`：測到機制裡檔案的測試，`classes` 是測到其中幾個。

使用者用 `digua serve` 開著畫面時，系統架構「路徑」分頁下面有一區「機制」，勾一個通道（或打函式名加 `symbol:` 起點），局部圖就畫出同一份回答：畫面問的是 `POST /api/mechanism`，跟你跑 `digua query mechanism` 走的是同一支 core 程式。想讓使用者自己看，可以請他在那裡勾同樣的通道；`tests` 畫面上不畫。

包一層的函式（例如 `readStored(key)` 裡呼叫 `localStorage.getItem(key)`），呼叫它的地方也會記一筆，`via` 是那個包裝函式，key 換成呼叫端傳的值。測試和 `mock` 資料夾裡的程式不算。讀不到 `node_modules`，所以經過 React hook 拿到的值（例如 `useState(() => new Queue())`）沒有型別，觸發後呼叫它的方法追不到，樹會比實際短。

## 寫筆記的原則

- 只寫查得到的事實和你的推論，推論要講清楚是推論。digua 本身不下「安全」「可以 merge」這種結論，筆記也不要替使用者下。
- 靜態分析追不到 reflection、event、跨服務呼叫、動態 DI 註冊。「查不到入口」不代表沒有影響，寫筆記時要講出來。
- 一則筆記講一件事，掛在最貼近的目標上。
