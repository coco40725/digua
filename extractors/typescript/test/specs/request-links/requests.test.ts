import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { loadFixtureSnapshot } from '../../fixture-snapshot.ts';

function describeRequests(fromSuffix: string): string[] {
  return loadFixtureSnapshot()
    .outbound_requests.filter((request) => request.from.endsWith(fromSuffix))
    .map((request) => (request.protocol === 'http' ? `${request.method} ${request.path}` : `${request.operation} ${request.root_fields.join(',')}`));
}

describe('功能：前端請求對到後端 API', () => {
  describe('規則：`fetch` 和 `axios` 送出的請求會讀出方法和路徑，會變動的段落寫成 `*`', () => {
    test('`fetch` 的選項寫 `post`，記成 `POST /api/stats`', () => {
      assert.deepEqual(describeRequests(':loadStats'), ['POST /api/stats']);
    });

    test('`axios.post` 記成 `POST /orders`', () => {
      assert.deepEqual(describeRequests(':orderApi.create'), ['POST /orders']);
    });

    test('前綴 `/api` 補上，訂單編號寫成 `*`，記成 `PUT /api/orders/*`', () => {
      assert.deepEqual(describeRequests(':orderApi.update'), ['PUT /api/orders/*']);
    });

    test('`axios` 存在類別的欄位裡，前綴照樣補上', () => {
      assert.deepEqual(describeRequests(':OrderService.list'), ['GET /api/orders']);
    });

    test('把網址和方法寫在設定物件裡，記成 `GET /api/orders/*/audit`', () => {
      assert.deepEqual(describeRequests(':loadAuditTrail'), ['GET /api/orders/*/audit']);
    });

    test('選項拆開再傳，`PATCH` 還讀得到', () => {
      assert.deepEqual(describeRequests(':patchProfile'), ['PATCH /api/profile/1']);
    });
  });

  describe('規則：經過自家包裝函式送出的請求，算在真正決定網址的地方', () => {
    test('刪除函式只收網址，請求算在呼叫它的地方', () => {
      assert.deepEqual(describeRequests(':orderApi.remove'), []);
      assert.deepEqual(describeRequests(':deleteOrder'), ['DELETE /api/orders/7']);
    });

    test('包裝函式只補 `/api`，建立客戶記成 `POST /api/customers`', () => {
      assert.deepEqual(describeRequests(':request'), []);
      assert.deepEqual(describeRequests(':createCustomer'), ['POST /api/customers']);
    });

    test('包了兩層，照樣找到 `GET /api/stats`', () => {
      assert.deepEqual(describeRequests(':loadStatsSummary'), ['GET /api/stats']);
    });

    test('網址和方法先裝進物件再送，記成 `PUT /customers/*`', () => {
      assert.deepEqual(describeRequests(':apiRequest'), []);
      assert.deepEqual(describeRequests(':saveCustomer'), ['PUT /customers/*']);
    });

    test('只傳結尾 `health`，記成 `GET /api/health`', () => {
      assert.deepEqual(describeRequests(':getJson'), []);
      assert.deepEqual(describeRequests(':loadHealth'), ['GET /api/health']);
    });

    test('更新訂單只收編號，請求算在它自己身上，不會算到編輯頁', () => {
      assert.deepEqual(describeRequests(':EditOrderPage'), []);
    });

    test('連線類別建立時給了前綴，日報表記成 `GET /api/reports/daily`', () => {
      assert.deepEqual(describeRequests(':ApiClient.get'), []);
      assert.deepEqual(describeRequests(':loadDailyReport'), ['GET /api/reports/daily']);
    });

    test('前綴在建構子裡才存起來，意見回饋記成 `POST /v2/feedback`', () => {
      assert.deepEqual(describeRequests(':sendFeedback'), ['POST /v2/feedback']);
    });

    test('網址由另一個函式組出來，記成 `GET /api/preview`', () => {
      assert.deepEqual(describeRequests(':loadPreview'), ['GET /api/preview']);
    });
  });

  describe('規則：網址或欄位有好幾種可能時全部列出，並標成可能的組合', () => {
    test('有封存和沒封存兩個網址都列', () => {
      assert.deepEqual(describeRequests(':searchOrders'), ['GET /api/orders', 'GET /api/orders/archived']);
    });

    test('新舊兩版網址都列', () => {
      assert.deepEqual(describeRequests(':loadEither'), ['GET /api/legacy/orders', 'GET /api/v2/orders']);
    });

    test('零售和批發兩種建立訂單都列', () => {
      assert.deepEqual(describeRequests(':createOrderMutation'), ['mutation createRetailOrder', 'mutation createWholesaleOrder']);
    });

    test('新增備註和更新備註都列', () => {
      assert.deepEqual(describeRequests(':useNoteSaver'), ['mutation updateOrderNote', 'mutation addOrderNote']);
    });

    test('有兩種可能的請求有標記，只有一種的沒有', () => {
      const speculativeSources = new Set(loadFixtureSnapshot().outbound_requests.filter((request) => request.speculative === true).map((request) => request.from.split(':').pop()));

      assert.ok(speculativeSources.has('loadEither'));
      assert.ok(speculativeSources.has('createOrderMutation'));
      assert.ok(!speculativeSources.has('orderApi.update'));
      assert.ok(!speculativeSources.has('ORDERS'));
    });
  });

  describe('規則：GraphQL 查詢會讀出是查詢還是修改，以及用到哪些欄位', () => {
    test('欄位取了別名，還是列原本的名稱 `currentCustomer`', () => {
      assert.deepEqual(describeRequests(':ORDERS'), ['query orders,currentCustomer']);
    });

    test('儲存訂單記成修改', () => {
      assert.deepEqual(describeRequests(':SAVE_ORDER'), ['mutation saveOrder']);
    });

    test('共用片段會展開，列出 `createRetailOrder.lines.id`', () => {
      const nestedFields = loadFixtureSnapshot().outbound_requests.flatMap((request) => (request.protocol === 'graphql' && request.from.endsWith(':createOrderMutation') ? (request.nested_fields ?? []) : []));

      assert.deepEqual([...new Set(nestedFields)].sort(), ['createRetailOrder.lines', 'createRetailOrder.lines.id', 'createWholesaleOrder.lines', 'createWholesaleOrder.lines.id']);
    });
  });

  describe('規則：沒加 `gql` 標記的 GraphQL 字串也認得，一般文字不會誤認', () => {
    test('一般字串寫的客戶查詢，記成查詢 `customer`', () => {
      assert.deepEqual(describeRequests(':CUSTOMER_QUERY'), ['query customer']);
    });

    test('說明文字剛好用 query 開頭，不算請求', () => {
      assert.deepEqual(describeRequests(':HELP_TEXT'), []);
    });
  });

  describe('規則：GraphQL 查詢由函式組出來時，會填進實際的值，算在真正送出的地方', () => {
    test('傳入名稱 `archiveOrder`，請求算在封存那邊', () => {
      assert.deepEqual(describeRequests(':mutateDocument'), []);
      assert.deepEqual(describeRequests(':useArchive'), ['mutation archiveOrder']);
    });
  });
});
