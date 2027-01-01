import { describe, expect, it } from 'vitest';
import type { CardModel, RegionBox } from '../view-data/card-model';
import { compactColumns } from './column-compaction';
import type { LaidOutCanvas } from './elk-result';
import type { LayoutGroup } from '../view-data/layout-groups';

function buildCard(id: string, box: { x: number; y: number; height: number }): CardModel {
  return { id, width: 300, ...box } as unknown as CardModel;
}

function buildRegion(key: string, level: number, box: { x: number; y: number; width: number; height: number }): RegionBox {
  return { region: 'backend', key, level, empty: false, ...box };
}

function buildGroup(id: string, level: number, children: LayoutGroup['children']): LayoutGroup {
  return { id, region: 'backend', label: id, level, children };
}

const groups = [buildGroup('backend', 0, ['a', 'b', 'c', buildGroup('infra', 1, ['d'])])];

function buildSparseLayout(): LaidOutCanvas {
  return {
    cards: [
      buildCard('a', { x: 40, y: 400, height: 100 }),
      buildCard('b', { x: 40, y: 900, height: 120 }),
      buildCard('c', { x: 500, y: 160, height: 80 }),
      buildCard('d', { x: 536, y: 1300, height: 90 }),
    ],
    regions: [
      buildRegion('backend', 0, { x: 0, y: 0, width: 900, height: 1600 }),
      buildRegion('infra', 1, { x: 500, y: 1200, width: 372, height: 300 }),
    ],
    routes: new Map([['edge', [{ x: 0, y: 0 }, { x: 1, y: 1 }]]]),
  };
}

const compacted = compactColumns(buildSparseLayout(), groups);

describe('不是規則：計算細節', () => {
  it('ELK 的線不再適用，交給直線路由重畫', () => {
    expect(compacted.routes.size).toBe(0);
  });
});
