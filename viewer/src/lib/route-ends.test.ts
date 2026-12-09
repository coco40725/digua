import { describe, expect, it } from 'vitest';
import demoText from '../../demo/report.json?raw';
import mockText from '../../demo/mock-extensions.json?raw';
import { buildEntryCatalog } from './entry-catalog';
import { parseReport } from './parse-report';
import { describeRouteEnds, type RouteEnd } from './route-ends';

const report = parseReport(JSON.stringify({ ...JSON.parse(demoText), ...JSON.parse(mockText) }));
const catalog = buildEntryCatalog(report);
const findEntry = (label: string) => catalog.find((entry) => entry.label === label);
const end = (name: string, writes: boolean, isTable = true): RouteEnd => ({ target: `table:${name}`, name, writes, isTable, trail: [] });

describe('系統架構的路徑列到終點', () => {
  it('頁面列出它打的每支 API，寫入的排前面，每支後面寫它最後碰到什麼', () => {
    const page = findEntry('/orders/:id/edit');

    expect(page?.summary).toBe('3 支 API');
    expect(page?.routes.map((route) => route.label)).toEqual(['Mutation.updateOrder', 'PUT /orders/{id}', 'Query.order']);
    expect(page?.routes.at(-1)?.summary).toBe('讀 2 張表');
  });

  it('兩支 API 碰到同一張表時各自都列，不會只算到先走到的那支', () => {
    const page = findEntry('/orders/:id/edit');
    const withOrders = page?.routes.filter((route) => route.paths.some((path) => path.names.at(-1) === 'shop.orders'));

    expect(withOrders?.map((route) => route.label)).toEqual(['Mutation.updateOrder', 'PUT /orders/{id}', 'Query.order']);
  });

  it('API 和排程列出寫入、讀取的表和外部服務，寫入在前，摘要分開數', () => {
    const api = findEntry('POST /checkout');

    expect(api?.routes.map((route) => route.label)).toEqual(['寫入 shop.order_items', '寫入 shop.orders', '寫入 shop.payments', 'payment-gateway', 'Redis order-cache']);
    expect(api?.summary).toBe('寫入 3 張表，2 個外部服務');
    expect(findEntry('ReconcileJob.RunAsync')?.routes.length).toBeGreaterThan(0);
  });

  it('終點摘要：寫入列名字，超過兩張寫「等 N 張」，讀只寫數量，都沒有就說沒碰到資料表', () => {
    expect(describeRouteEnds([end('a', true), end('b', true), end('c', true), end('d', false), end('Redis', false, false)])).toBe('寫入 a、b 等 3 張，讀 1 張表，Redis');
    expect(describeRouteEnds([])).toBe('沒碰到資料表');
  });
});
