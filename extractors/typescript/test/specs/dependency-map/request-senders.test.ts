import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { extractInlineProject } from '../../inline-snapshot.ts';

const SNAPSHOT = extractInlineProject({
  'src/api/client.ts': `
export async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  return fetch(\`/api\${path}\`, init);
}

export async function gql<Result>(query: string, variables: Record<string, unknown>): Promise<Result> {
  const response = await fetch('/graphql', { method: 'POST', body: JSON.stringify({ query, variables }) });

  return response.json();
}
`,
  'src/platform/session.ts': `
import { apiFetch } from '../api/client.ts';

export function fetchSession(): Promise<Response> {
  return apiFetch('/auth/me');
}
`,
  'src/eform/patrolReads.ts': `
import { gql } from '../api/client.ts';

export const PATROL_BOOKS_QUERY = \`query PatrolBooks { patrolBooks { id } }\`;

export function loadPatrolBooks() {
  return gql(PATROL_BOOKS_QUERY, {});
}

export function loadShelf() {
  return gql(\`query Shelf { shelf { id } }\`, {});
}
`,
  'src/api/orders.ts': `
export function loadOrders(): Promise<Response> {
  return fetch('/api/orders');
}
`,
});

function describeSenders(): string[] {
  return SNAPSHOT.outbound_requests.map((request) => `${request.from} via ${request.via ?? '-'}`).sort();
}

describe('功能：相依地圖', () => {
  describe('規則：前端請求會記下是經過哪個函式送出去的，直接送的不記', () => {
    test('查登入狀態記成經過共用的請求函式，GraphQL 查詢記成經過 GraphQL 連線，直接 `fetch` 的訂單不記', () => {
      assert.deepEqual(describeSenders(), [
        'ts:src/api/client.ts:gql via -',
        'ts:src/api/orders.ts:loadOrders via -',
        'ts:src/eform/patrolReads.ts:PATROL_BOOKS_QUERY via ts:src/api/client.ts:gql',
        'ts:src/eform/patrolReads.ts:loadShelf via ts:src/api/client.ts:gql',
        'ts:src/platform/session.ts:fetchSession via ts:src/api/client.ts:apiFetch',
      ]);
    });
  });
});
