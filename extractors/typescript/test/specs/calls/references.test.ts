import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { extractInlineProject } from '../../inline-snapshot.ts';

const SNAPSHOT = extractInlineProject({
  'src/forms.ts': `
function localizeForm(name: string) {
  return name.toUpperCase();
}

export const FORM_NAMES = ['a', 'b'].map(localizeForm);

export const ORDERS_QUERY = \`query Orders { orders { id } }\`;

export function formatOrder(id: number) {
  return String(id);
}
`,
  'src/OrderList.tsx': `
import { FORM_NAMES, ORDERS_QUERY, formatOrder } from './forms.ts';

declare function useQuery(document: string): number[];

export function OrderList() {
  const ids = useQuery(ORDERS_QUERY);
  const labels = ids.map(formatOrder);

  return <ul>{FORM_NAMES.concat(labels).map((label) => <li key={label}>{label}</li>)}</ul>;
}

export function OrderTitle() {
  return <h1>{formatOrder(1)}</h1>;
}
`,
});

function listEdgeKinds(from: string, to: string): string[] {
  return SNAPSHOT.edges.filter((edge) => edge.from === from && edge.to === to).map((edge) => edge.kind).sort();
}

describe('功能：找出誰呼叫誰', () => {
  describe('規則：一般的呼叫會連到被呼叫的程式，包括別的專案；框架自己的方法不列', () => {
    test('標題元件呼叫格式化函式，只記成呼叫', () => {
      assert.deepEqual(listEdgeKinds('ts:src/OrderList.tsx:OrderTitle', 'ts:src/forms.ts:formatOrder'), ['calls']);
    });
  });

  describe('規則：把函式當參數傳出去，也算用到那個函式', () => {
    test('同樣的寫法只記成呼叫，不記成引用', () => {
      assert.deepEqual(listEdgeKinds('ts:src/OrderList.tsx:OrderList', 'ts:src/forms.ts:formatOrder'), ['calls']);
    });
  });

  describe('規則：用到常數算引用，不算呼叫', () => {
    test('清單用到表單名稱常數，記成引用', () => {
      assert.deepEqual(listEdgeKinds('ts:src/OrderList.tsx:OrderList', 'ts:src/forms.ts:FORM_NAMES'), ['references']);
    });

    test('清單用到 GraphQL 查詢常數，記成引用', () => {
      assert.deepEqual(listEdgeKinds('ts:src/OrderList.tsx:OrderList', 'ts:src/forms.ts:ORDERS_QUERY'), ['references']);
    });
  });
});
