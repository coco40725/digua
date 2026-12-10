import { describe, expect, it } from 'vitest';
import { filterSections, findGroupLabel, groupSectionEntries } from './catalog-groups';
import type { CatalogEntry } from '../view-data/entry-catalog';

const entry = (kind: string, label: string, routeSummary = ''): CatalogEntry => ({
  key: `${kind}:${label}`, kind, label, section: undefined, isTest: false, paths: [], summary: '',
  routes: routeSummary === '' ? [] : [{ key: label, label: 'PUT /orders/{id}', summary: routeSummary, writes: true, paths: [] }],
});

describe('入口清單再分一層', () => {
  it('頁面看路由第一段，API 看 /api 底下那一段，GraphQL 看 Query／Mutation，排程看類別', () => {
    expect(findGroupLabel(entry('page', '/orders/:id/edit'))).toBe('/orders');
    expect(findGroupLabel(entry('page', '/*'))).toBe('/');
    expect(findGroupLabel(entry('http', 'GET /api/orders/{id}'))).toBe('/api/orders');
    expect(findGroupLabel(entry('http', 'GET /health'))).toBe('/health');
    expect(findGroupLabel(entry('graphql', 'Mutation.updateOrder'))).toBe('Mutation');
    expect(findGroupLabel(entry('job', 'DataSyncScheduler.DoWorkAsync'))).toBe('DataSyncScheduler');
  });

  it('一區 6 個以內不分組，超過才依名稱分組並照字母排', () => {
    const few = { label: 'API', entries: [entry('http', 'GET /api/orders'), entry('http', 'GET /api/users')] };
    const many = { label: 'API', entries: ['orders', 'orders/{id}', 'users', 'users/{id}', 'carts', 'carts/{id}', 'health'].map((path) => entry('http', `GET /api/${path}`)) };

    expect(groupSectionEntries(few).map((group) => group.label)).toEqual(['']);
    expect(groupSectionEntries(many).map((group) => [group.label, group.entries.length])).toEqual([
      ['/api/carts', 2], ['/api/health', 1], ['/api/orders', 2], ['/api/users', 2],
    ]);
  });
});

describe('搜尋入口', () => {
  const sections = [
    { label: '頁面', entries: [entry('page', '/orders/:id/edit', '寫入 shop.order_audit'), entry('page', '/customers/:id')] },
    { label: 'API', entries: [entry('http', 'GET /api/customers/{id}')] },
  ];

  it('名字或路線碰到的表都找得到，不分大小寫，沒有符合的區整個拿掉', () => {
    expect(filterSections(sections, 'ORDER_AUDIT').map((section) => [section.label, section.entries.map((found) => found.label)])).toEqual([['頁面', ['/orders/:id/edit']]]);
    expect(filterSections(sections, 'customers').map((section) => section.entries.length)).toEqual([1, 1]);
  });

  it('沒打字就全部留著', () => {
    expect(filterSections(sections, ' ')).toEqual(sections);
  });
});
