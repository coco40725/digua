import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractInlineProject } from './inline-snapshot.ts';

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

test('using a constant value is a reference, not a call', () => {
  assert.deepEqual(listEdgeKinds('ts:src/OrderList.tsx:OrderList', 'ts:src/forms.ts:FORM_NAMES'), ['references']);
});

test('using a GraphQL document constant is a reference', () => {
  assert.deepEqual(listEdgeKinds('ts:src/OrderList.tsx:OrderList', 'ts:src/forms.ts:ORDERS_QUERY'), ['references']);
});

test('a function handed over as a callback is still a call', () => {
  assert.deepEqual(listEdgeKinds('ts:src/OrderList.tsx:OrderList', 'ts:src/forms.ts:formatOrder'), ['calls']);
});

test('calling a function is a call', () => {
  assert.deepEqual(listEdgeKinds('ts:src/OrderList.tsx:OrderTitle', 'ts:src/forms.ts:formatOrder'), ['calls']);
});
