import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { extractInlineProject } from '../../inline-snapshot.ts';

const SNAPSHOT = extractInlineProject({
  'src/client.ts': `
export async function gql<Result>(query: string, variables: Record<string, unknown>): Promise<Result> {
  const response = await fetch('/api/graphql', { method: 'POST', body: JSON.stringify({ query, variables }) });

  return response.json();
}
`,
  'src/queries.ts': `
export const VALUE_FRAGMENT = \`fragment V on CellValue { kind }\`;
export const DETAIL_FRAGMENT = \`fragment Detail on Order { id lines { id } value { ...V } }\`;

export interface ResultMutation {
  operationName: string;
  args: string;
  call: string;
  resultSelection: string;
}

export const ORDER_FRAGMENTS = [VALUE_FRAGMENT, DETAIL_FRAGMENT];

export const buildResultMutation = (fragments: readonly string[], { operationName, args, call, resultSelection }: ResultMutation): string => \`\${fragments.join('\\n')}
mutation \${operationName}(\${args}) { result: \${call} { \${resultSelection} } }\`;

const buildOrderMutation = (operationName: string, args: string, call: string, resultSelection = '...Detail'): string =>
  buildResultMutation(ORDER_FRAGMENTS, { operationName, args, call, resultSelection });

const detailMutation = (operationName: string, args: string, call: string): string =>
  buildResultMutation([VALUE_FRAGMENT, DETAIL_FRAGMENT], { operationName, args, call, resultSelection: '...Detail' });

export const ORDER_SAVE_MUTATION = buildOrderMutation('OrderSave', '$input: SaveOrderInput!', 'saveOrder(input: $input)');

export const LINE_STATE_MUTATION = detailMutation('LineState', '$id: Long!', 'setLineState(id: $id)');

export const ORDER_GET_QUERY = \`\${ORDER_FRAGMENTS.join('\\n')}
query OrderGet($id: Long!) { order(id: $id) { ...Detail } }\`;
`,
  'src/catalog.ts': `
import { gql } from './client.ts';

export const PAGE_SIZE = 50;

export const catalogQuery = (name: string, where: string, extraSelection = ''): string => \`query \${name}($skip: Int! = 0) {
  products(skip: $skip, take: \${PAGE_SIZE}, where: \${where}) { items { id \${extraSelection}name } }
}\`;

export const CATALOG_QUERY = catalogQuery('Catalog', '{ kind: { eq: RETAIL } }');

export function loadCategory(kind: string) {
  const category = kind.toUpperCase();

  return gql(catalogQuery(\`Catalog_\${category}\`, \`{ kind: { eq: \${category} } }\`), {});
}

export const linesQuery = (ids: number[]): string => \`query Lines {
  lines(take: \${Math.max(ids.length, 1)}, where: { id: { in: [\${ids.join(', ')}] } }) { id }
}\`;

export function loadLines(orders: { id: number }[]) {
  const ids = orders.map((order) => order.id);

  return gql(linesQuery(ids), {});
}
`,
  'src/orderCalls.ts': `
import { gql } from './client.ts';
import { LINE_STATE_MUTATION, ORDER_GET_QUERY, ORDER_SAVE_MUTATION } from './queries.ts';

export function saveOrder(input: unknown) {
  return gql(ORDER_SAVE_MUTATION, { input });
}

export function setLineState(id: number) {
  return gql(LINE_STATE_MUTATION, { id });
}

export function loadOrder(id: number) {
  return gql(ORDER_GET_QUERY, { id });
}
`,
});

function describeRequests(fromSuffix: string): string[] {
  return SNAPSHOT.outbound_requests
    .filter((request) => request.from.endsWith(fromSuffix))
    .map((request) => (request.protocol === 'graphql' ? `${request.operation} ${request.root_fields.join(',')}` : `${request.method} ${request.path}`));
}

function listNestedFields(fromSuffix: string): string[] {
  return SNAPSHOT.outbound_requests.flatMap((request) => (request.protocol === 'graphql' && request.from.endsWith(fromSuffix) ? (request.nested_fields ?? []) : [])).sort();
}

describe('功能：前端請求對到後端 API', () => {
  describe('規則：GraphQL 查詢由函式組出來時，會填進實際的值，算在真正送出的地方', () => {
    test('片段放在陣列裡再接起來，片段裡的欄位都在', () => {
      assert.deepEqual(describeRequests(':ORDER_GET_QUERY'), ['query order']);
      assert.deepEqual(listNestedFields(':ORDER_GET_QUERY'), ['order.id', 'order.lines', 'order.lines.id', 'order.value', 'order.value.kind']);
    });

    test('組查詢的函式收一個物件，讀得到裡面的欄位名 `setLineState`', () => {
      assert.deepEqual(describeRequests(':LINE_STATE_MUTATION'), ['mutation setLineState']);
    });

    test('隔了一層函式才組出來，`saveOrder` 和底下的欄位都在', () => {
      assert.deepEqual(describeRequests(':ORDER_SAVE_MUTATION'), ['mutation saveOrder']);
      assert.ok(listNestedFields(':ORDER_SAVE_MUTATION').includes('saveOrder.lines.id'));
    });

    test('只負責組字串的函式，自己不算送出請求', () => {
      assert.deepEqual(describeRequests(':buildResultMutation'), []);
      assert.deepEqual(describeRequests(':buildOrderMutation'), []);
    });

    test('每頁筆數用常數帶入，查詢照樣讀得懂', () => {
      assert.deepEqual(describeRequests(':CATALOG_QUERY'), ['query products']);
      assert.deepEqual(listNestedFields(':CATALOG_QUERY'), ['products.items', 'products.items.id', 'products.items.name']);
    });

    test('篩選條件算不出來，還是知道查的是 `products` 和 `lines`', () => {
      assert.deepEqual(describeRequests(':loadCategory'), ['query products']);
      assert.deepEqual(describeRequests(':loadLines'), ['query lines']);
    });
  });
});
