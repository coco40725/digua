import { describe, expect, it } from 'vitest';
import { findMemberSymbol, resolveCard } from './card-keys';
import type { GraphNode } from './report-model';

const node = (id: string, name: string): GraphNode => ({ id, name, layer: 'backend' });

describe('從卡片的方法列找回它的 symbol', () => {
  const nodes = [
    node('cs:Shop.Api:M:Shop.Api.Orders.OrderService.Load(System.Int32)', 'OrderService.Load'),
    node('cs:Shop.Api:M:Shop.Api.Orders.OrderService.Load(System.String)', 'OrderService.Load'),
    node('cs:Shop.Api:M:Shop.Api.Orders.OrderService.Save', 'OrderService.Save'),
  ];
  const classKey = resolveCard(nodes[0]?.id ?? '', nodes[0]).key;

  it('用類別和方法名找到對應的 symbol；同名的多載取第一個', () => {
    expect(findMemberSymbol(nodes, classKey, 'Load')).toBe(nodes[0]?.id);
    expect(findMemberSymbol(nodes, classKey, 'Save')).toBe(nodes[2]?.id);
  });

  it('找不到的方法回 undefined', () => {
    expect(findMemberSymbol(nodes, classKey, 'Delete')).toBeUndefined();
  });
});
