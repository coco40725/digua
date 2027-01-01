import { describe, expect, it } from 'vitest';
import type { ViewData, ViewNode } from '../../view-data/view-data';
import { findMemberSymbol } from '../../view-data/card-keys';

const CLASS_KEY = 'cs:Shop.Api.Orders.OrderService';
const node = (id: string, member: string): ViewNode => ({ id, name: `OrderService.${member}`, member, card: CLASS_KEY, layer: 'backend', change: 'body' });
const nodes = [
  node('cs:Shop.Api:M:Shop.Api.Orders.OrderService.Load(System.Int32)', 'Load'),
  node('cs:Shop.Api:M:Shop.Api.Orders.OrderService.Load(System.String)', 'Load'),
  node('cs:Shop.Api:M:Shop.Api.Orders.OrderService.Save', 'Save'),
];
const report = {
  nodes,
  edges: [],
  cards: [{ key: CLASS_KEY, kind: 'class', title: 'OrderService', region: 'backend' }],
  review: { changes: [], units: [] },
} as unknown as ViewData;

describe('功能：詳細資料', () => {
  describe('規則：從方法看細節只看那個方法，看完整檔案才換成整個檔案', () => {
    it('沒改動的方法也打得開細節，只看架構的報告一樣可以', () => {
      const unchanged = { ...node('cs:Shop.Api:M:Shop.Api.Orders.OrderService.List', 'List'), change: undefined };
      const architectureReport = { ...report, nodes: [...nodes, unchanged] } as unknown as ViewData;

      expect(findMemberSymbol(architectureReport, CLASS_KEY, 'List')).toBe(unchanged.id);
    });
  });
});
