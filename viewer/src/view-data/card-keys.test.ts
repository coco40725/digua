import { describe, expect, it } from 'vitest';
import type { ViewData, ViewNode } from './view-data';
import { findMemberSymbol, formatMemberName, resolveCard } from './card-keys';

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

describe('節點畫在哪張卡', () => {
  it('卡片和列名照 ViewData 的 card、member', () => {
    expect(resolveCard(report, nodes[0]?.id ?? '')).toEqual({ key: CLASS_KEY, kind: 'class', title: 'OrderService', region: 'backend' });
    expect(formatMemberName(report, nodes[2]?.id ?? '')).toBe('Save');
  });

  it('ViewData 裡沒有的 id 自己當一張卡', () => {
    expect(resolveCard(report, 'cs:Unknown')).toEqual({ key: 'cs:Unknown', kind: 'class', title: 'cs:Unknown', region: 'backend' });
  });
});

describe('從卡片的方法列找回它的 symbol', () => {
  it('用類別和方法名找到對應的 symbol；同名的多載取第一個', () => {
    expect(findMemberSymbol(report, CLASS_KEY, 'Load')).toBe(nodes[0]?.id);
    expect(findMemberSymbol(report, CLASS_KEY, 'Save')).toBe(nodes[2]?.id);
  });

  it('沒改動、不在審核路線上的方法也找得到，例如只看架構的報告', () => {
    const unchanged = { ...node('cs:Shop.Api:M:Shop.Api.Orders.OrderService.List', 'List'), change: undefined };
    const architectureReport = { ...report, nodes: [...nodes, unchanged] } as unknown as ViewData;

    expect(findMemberSymbol(architectureReport, CLASS_KEY, 'List')).toBe(unchanged.id);
  });

  it('找不到的方法回 undefined', () => {
    expect(findMemberSymbol(report, CLASS_KEY, 'Delete')).toBeUndefined();
  });
});
