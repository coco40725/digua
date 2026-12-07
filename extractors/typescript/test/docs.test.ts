import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractInlineProject } from './inline-snapshot.ts';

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

test('a JSDoc comment gives the summary, parameter and return descriptions', () => {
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

test('a component without a return annotation returns JSX.Element', () => {
  assert.deepEqual(findDoc('OrderForm'), { summary: 'Shows the order form.', signature: 'export function OrderForm(): JSX.Element', returns: { type: 'JSX.Element' } });
});

test('an arrow function takes its JSDoc from the variable statement and its types from the checker', () => {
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

test('a function without JSDoc still gets its signature', () => {
  assert.deepEqual(findDoc('undocumented'), { signature: 'export function undocumented(flag: boolean): boolean', params: [{ name: 'flag', type: 'boolean' }], returns: { type: 'boolean' } });
});

test('a GraphQL operation uses its operation header as the signature', () => {
  assert.deepEqual(findDoc('UPDATE_ORDER'), { summary: 'Updates one order.', signature: 'mutation UpdateOrder($id: ID!, $total: Float)' });
});
