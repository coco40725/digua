import { describe, expect, it } from 'vitest';
import { filterSections, findGroupLabel, groupSectionEntries } from '../../filter/catalog-groups';
import type { CatalogEntry } from '../../view-data/entry-catalog';

const entry = (kind: string, label: string, routeSummary = ''): CatalogEntry => ({
  key: `${kind}:${label}`, kind, label, section: undefined, isTest: false, paths: [], summary: '',
  routes: routeSummary === '' ? [] : [{ key: label, label: 'PUT /orders/{id}', summary: routeSummary, writes: true, paths: [] }],
});

const sections = [
  { label: '頁面', entries: [entry('page', '/orders/:id/edit', '寫入 shop.order_audit'), entry('page', '/customers/:id')] },
  { label: 'API', entries: [entry('http', 'GET /api/customers/{id}')] },
];

describe('功能：入口清單和路線', () => {
  describe('規則：可以用入口名字或碰到的表找', () => {
    it('大小寫不分，沒有符合的那一區整塊不列', () => {
      expect(filterSections(sections, 'ORDER_AUDIT').map((section) => [section.label, section.entries.map((found) => found.label)])).toEqual([['頁面', ['/orders/:id/edit']]]);
      expect(filterSections(sections, 'customers').map((section) => section.entries.length)).toEqual([1, 1]);
    });

    it('沒打字就全部列出', () => {
      expect(filterSections(sections, ' ')).toEqual(sections);
    });
  });

  describe('規則：一區超過 6 個入口才分組，照名字排', () => {
    it('6 個以內直接列，超過才分組', () => {
      const few = { label: 'API', entries: [entry('http', 'GET /api/orders'), entry('http', 'GET /api/users')] };
      const many = { label: 'API', entries: ['orders', 'orders/{id}', 'users', 'users/{id}', 'carts', 'carts/{id}', 'health'].map((path) => entry('http', `GET /api/${path}`)) };

      expect(groupSectionEntries(few).map((group) => group.label)).toEqual(['']);
      expect(groupSectionEntries(many).map((group) => [group.label, group.entries.length])).toEqual([
        ['/api/carts', 2], ['/api/health', 1], ['/api/orders', 2], ['/api/users', 2],
      ]);
    });

    it('頁面看網址第一段，API 看 `/api` 後面那段，GraphQL 看是查詢還是修改，排程看類別', () => {
      expect(findGroupLabel(entry('page', '/orders/:id/edit'))).toBe('/orders');
      expect(findGroupLabel(entry('page', '/*'))).toBe('/');
      expect(findGroupLabel(entry('http', 'GET /api/orders/{id}'))).toBe('/api/orders');
      expect(findGroupLabel(entry('http', 'GET /health'))).toBe('/health');
      expect(findGroupLabel(entry('graphql', 'Mutation.updateOrder'))).toBe('Mutation');
      expect(findGroupLabel(entry('job', 'DataSyncScheduler.DoWorkAsync'))).toBe('DataSyncScheduler');
    });
  });
});
