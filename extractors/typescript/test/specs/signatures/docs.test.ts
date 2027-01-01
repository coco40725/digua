import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { extractInlineProject } from '../../inline-snapshot.ts';

const SNAPSHOT = extractInlineProject({
  'src/orders.tsx': `
import { gql } from '@apollo/client';

/**
 * Saves the order total.
 *
 * Skips the write when nothing changed.
 * @param id The order id.
 * @param total - The new total.
 * @returns Whether anything was written.
 */
export function saveTotal(id: number, total: number): boolean {
  return id > total;
}

/** Shows the order form. */
export function OrderForm() {
  return <form />;
}

/**
 * Formats a price for display.
 * @param amount The amount in cents.
 */
export const formatPrice = (amount: number, currency = 'TWD') => \`\${currency} \${amount}\`;

export function undocumented(flag: boolean) {
  return flag;
}

/** Updates one order. */
export const UPDATE_ORDER = gql\`
  mutation UpdateOrder($id: ID!, $total: Float) {
    updateOrder(id: $id, total: $total) { id }
  }
\`;
`,
});

function findDoc(name: string) {
  return SNAPSHOT.symbols.find((symbol) => symbol.id === `ts:src/orders.tsx:${name}`)?.doc;
}

describe('功能：方法的簽章和說明', () => {
  describe('規則：會列出方法的簽章：修飾字、參數、預設值和回傳型別', () => {
    test('元件沒寫回傳型別，列成 `JSX.Element`', () => {
      assert.deepEqual(findDoc('OrderForm'), { summary: 'Shows the order form.', signature: 'export function OrderForm(): JSX.Element', returns: { type: 'JSX.Element' } });
    });

    test('GraphQL 查詢用開頭那一行當簽章', () => {
      assert.deepEqual(findDoc('UPDATE_ORDER'), { summary: 'Updates one order.', signature: 'mutation UpdateOrder($id: ID!, $total: Float)' });
    });
  });

  describe('規則：寫在程式註解裡的說明，會帶出摘要、參數和回傳值', () => {
    test('存總額的函式列出摘要、兩個參數和回傳說明', () => {
      assert.deepEqual(findDoc('saveTotal'), {
        summary: 'Saves the order total.\n\nSkips the write when nothing changed.',
        signature: 'export function saveTotal(id: number, total: number): boolean',
        params: [
          { name: 'id', type: 'number', description: 'The order id.' },
          { name: 'total', type: 'number', description: 'The new total.' },
        ],
        returns: { type: 'boolean', description: 'Whether anything was written.' },
      });
    });

    test('箭頭函式讀得到寫在變數上方的說明，沒寫的型別也補上', () => {
      assert.deepEqual(findDoc('formatPrice'), {
        summary: 'Formats a price for display.',
        signature: 'export const formatPrice = (amount: number, currency?: string): string',
        params: [
          { name: 'amount', type: 'number', description: 'The amount in cents.' },
          { name: 'currency', type: 'string' },
        ],
        returns: { type: 'string' },
      });
    });
  });

  describe('規則：沒寫說明的方法，還是有簽章', () => {
    test('沒寫說明的函式，列出簽章、參數和回傳型別', () => {
      assert.deepEqual(findDoc('undocumented'), { signature: 'export function undocumented(flag: boolean): boolean', params: [{ name: 'flag', type: 'boolean' }], returns: { type: 'boolean' } });
    });
  });
});
