# Sketch brief v2 (shared by all four cards)

Write ONE self-contained HTML sketch of the first viewport. Hard rules: exactly 1440x900 (html,body width:1440px;height:900px;overflow:hidden), inline <style>, NO JavaScript, nothing fetched (system fonts: "Noto Sans TC","PingFang TC",system-ui for UI; ui-monospace only for code identifiers, routes, table names). Under 220 lines. Traditional Chinese UI copy, Taiwan usage, full-width punctuation. It must read as a real, buildable working product screen made of standard web components (segmented control, list, checkboxes, buttons, cards, inline SVG for lines). The visual world contributes only palette, type, density and ONE signature move; never a poster.

## Product

"digua 影響報告" (report.html). digua reads a merge request's diff, traces each changed method up to the entrypoints that reach it and down to the DB tables it writes/reads. Readers: an MR reviewer with 2 minutes ("which pages/APIs does this MR touch, what gets written") and the MR author who drills into call chains.

## The owner's pinned requirement (from their hand sketch)

The unit of viewing is a PAGE or an API, not a single change. Pick a page (or, for backend-only repos, an API) and see its whole impact, grouped into SYSTEM REGIONS: 前端 | 後端 | 資料庫 (and 外部服務, which digua cannot trace yet). Everything related to the selected page lights up; changed nodes are highlighted MORE than the merely related ones. The user can choose which path(s) to show.

## Shell (all cards)

- Top bar: "digua 影響報告", MR info "!42 · feature/order-edit → main", a segmented control 「頁面 3」「API 4」「改動 6」 with 頁面 active, search input「找頁面、API、方法（/）」, 「說明」 button.
- Left list (~300px) = the MR overview for the active unit. Header 「受影響的頁面 · 3」 and a sort hint 「依走到的改動數排序」. Rows (route monospace, gray second line):
  - /orders/:id/edit — 走到 3 個改動 · 寫入 2 張表 — SELECTED
  - /orders — 走到 1 個改動 · 只讀
  - /checkout — 走到 2 個改動 · 寫入 1 張表
  - muted row at the bottom: /* — 測試路由，不計入
- Main header: caption 「/orders/:id/edit 會走到 3 個改動，寫入 2 張表」 and a path chooser row: 「路徑 3 條」 with three toggle chips (checkbox style, all on): ① 儲存訂單 → OrderRepository.SaveAsync ② 儲存訂單 → OrderService.UpdateAsync ③ 載入訂單 → OrderRepository.LoadAsync, plus a 「只看這條」 affordance hint. Show path ① emphasised (as if hovered/focused) and ② ③ normal.
- Canvas: four system regions with headings: 前端 · 後端 · 資料庫 · 外部服務. 外部服務 is a narrow, quiet dashed region with the note 「digua 目前追不到外部服務」 and nothing inside.
- Nodes (uniform cards, small kind tag, name, gray second line):
  - 前端: page /orders/:id/edit (頁面) → OrderEditPage (元件, OrderEdit.tsx) → OrderForm (元件) → useUpdateOrder (hook) → UPDATE_ORDER (GraphQL 文件, mutation updateOrder); also useOrder (hook) → ORDER_QUERY (GraphQL 文件, query order).
  - 後端: Mutation.updateOrder (GraphQL resolver) → OrderService.UpdateAsync (CHANGED 內容修改, OrderService.cs:31) → IOrderRepository.SaveAsync (介面) → OrderRepository.SaveAsync (CHANGED 內容修改, OrderRepository.cs:48); Query.order (GraphQL resolver) → OrderRepository.LoadAsync (CHANGED 簽章改變, OrderRepository.cs:22).
  - 資料庫: shop.orders (UPDATE 寫入), shop.order_items (INSERT／DELETE 寫入), shop.customers (SELECT 讀取, muted).
  - One unrelated backend node shown dimmed to prove "related lights up, unrelated dims": CheckoutHandler.PlaceAsync (dimmed, 不在這頁的路徑上).
- Edges: request edges from GraphQL documents (前端) to resolvers (後端) cross the region boundary; writes to tables in red; reads thin gray.
- A small always-visible legend on the canvas and zoom buttons ＋ － ⤢ bottom-right.
- Three emphasis levels must be obvious at a glance: CHANGED (strongest) > RELATED to the selected page (normal, lit) > UNRELATED (dimmed ~35%).

## Verify

cd /tmp/claude-1000/s/487893259488/scratchpad/pw and run a tiny node script: `import { chromium } from 'playwright'`, launch with executablePath process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell', viewport 1440x900, goto the file:// URL, screenshot to the png path you were given, Read it, fix overlaps/cut-offs/unreadable text in one round. Report the file path and one line on what you drew. Do not modify any other file.
