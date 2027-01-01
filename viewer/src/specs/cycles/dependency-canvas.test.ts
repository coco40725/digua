import { describe, expect, it } from 'vitest';
import { type DependencyLevelView } from '../../filter/dependency-level';
import type { DependencyEdge, DependencyUnit } from '../../view-data/architecture';
import { type DependencyCanvas } from '../../layout/dependency-canvas';
import { placeDependencyCanvas } from '../../layout/dependency-edges';

const createUnit = (id: string, kind: DependencyUnit['kind'] = 'project', region: DependencyUnit['region'] = 'backend'): DependencyUnit => ({ id, name: id, kind, region, class_count: 3 });

function createLevel(ranks: Record<string, number>, edges: DependencyEdge[], extra: Partial<DependencyLevelView> = {}): DependencyLevelView {
  return {
    trail: [],
    cards: Object.entries(ranks).map(([id, rank]) => ({ unit: createUnit(id), rank, order: 0, isolated: false, expandable: true })),
    outside: [],
    externals: [],
    edges,
    cycles: [],
    cycleBreaks: [],
    skippedTestClasses: 0,
    skippedRootFiles: 0,
    ...extra,
  };
}

const findNode = (canvas: DependencyCanvas, id: string) => canvas.nodes.find((node) => node.id === id);
const listCards = (canvas: DependencyCanvas) => canvas.nodes.filter((node) => node.kind === 'unit');

describe('功能：循環相依', () => {
  describe('規則：互相用到的單元收在同一個框裡，框內不畫線，進出的線照畫', () => {
    it('三個單元互相用到，外面一個框，框內沒有線', () => {
      const cycleCard = (id: string) => ({ unit: createUnit(id), rank: 0, cycle: 0, order: 0, isolated: false, expandable: true });
      const inCycle = [
        { from: 'Orders', to: 'Billing', count: 2, kinds: { calls: 2 }, in_cycle: true },
        { from: 'Billing', to: 'Orders', count: 1, kinds: { calls: 1 }, in_cycle: true, violation: true },
        { from: 'Billing', to: 'Shipping', count: 5, kinds: { references: 5 }, in_cycle: true },
        { from: 'Shipping', to: 'Orders', count: 3, kinds: { calls: 3 }, in_cycle: true },
      ];
      const canvas = placeDependencyCanvas(createLevel({}, inCycle, { cards: ['Shipping', 'Orders', 'Billing'].map(cycleCard) }));
      const frame = findNode(canvas, 'frame:cycle:0');

      expect(findNode(canvas, 'matrix:cycle:0')).toBeUndefined();
      expect(frame?.cycleSize).toBe(3);
      expect(canvas.edges).toEqual([]);
    });

    it('`Orders` 和 `Billing` 在框裡，外面的 `Lone` 連進來的線還在', () => {
      const cycleCard = (id: string) => ({ unit: createUnit(id), rank: 0, cycle: 0, order: 0, isolated: false, expandable: true });
      const level = createLevel({}, [
        { from: 'Orders', to: 'Billing', count: 1, kinds: { calls: 1 }, in_cycle: true },
        { from: 'Billing', to: 'Orders', count: 1, kinds: { calls: 1 }, in_cycle: true },
        { from: 'Lone', to: 'Orders', count: 1, kinds: { calls: 1 } },
      ], { cards: [cycleCard('Orders'), { unit: createUnit('Lone'), rank: 0, order: 0, isolated: false, expandable: true }, cycleCard('Billing')] });
      const canvas = placeDependencyCanvas(level);
      const frame = findNode(canvas, 'frame:cycle:0');
      const inside = listCards(canvas).filter((node) => frame !== undefined && node.x >= frame.x && node.x + node.width <= frame.x + frame.width && node.y >= frame.y && node.y + node.height <= frame.y + frame.height);

      expect(inside.map((node) => node.id).sort()).toEqual(['Billing', 'Orders']);
      expect(frame?.cycleSize).toBe(2);
      expect(findNode(canvas, 'matrix:cycle:0')).toBeUndefined();
      expect(canvas.edges.map((edge) => edge.id)).toEqual(['Lone->Orders']);
    });
  });
});
