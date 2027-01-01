import { describe, expect, it } from 'vitest';
import type { DependencyLevelView } from '../../filter/dependency-level';
import { collectDependencyNeighbors, filterDependencyLevel } from '../../filter/dependency-selection';

const level: DependencyLevelView = {
  trail: [],
  cards: [
    { unit: { id: 'a', name: 'A', kind: 'class', region: 'backend', class_count: 0 }, rank: 0, order: 0, isolated: false, expandable: false },
    { unit: { id: 'b', name: 'B', kind: 'class', region: 'backend', class_count: 0 }, rank: 1, order: 1, isolated: false, expandable: false },
    { unit: { id: 'c', name: 'C', kind: 'class', region: 'backend', class_count: 0 }, rank: 2, order: 2, isolated: false, expandable: false },
  ],
  outside: [{ id: 'out:api', name: 'Ims.Api', kind: 'project', region: 'backend', class_count: 5 }],
  externals: [{ id: 'ext:db', name: 'Orders', kind: 'database', members: ['Orders'], count: 1 }],
  edges: [
    { from: 'out:api', to: 'b', count: 2, kinds: { calls: 2 } },
    { from: 'a', to: 'b', count: 1, kinds: { calls: 1 } },
    { from: 'b', to: 'c', count: 1, kinds: { calls: 1 } },
    { from: 'b', to: 'ext:db', count: 1, kinds: { reads: 1 } },
  ],
  cycles: [],
  cycleBreaks: [],
  skippedTestClasses: 0,
  skippedRootFiles: 0,
};

describe('功能：選取和上下游', () => {
  describe('規則：左邊列出選取的上下游，跟圖上的線一致', () => {
    it('相依地圖選單元，外面的單元和資料庫也列', () => {
      const neighbors = collectDependencyNeighbors(level, 'b');

      expect(neighbors.up).toEqual([{ id: 'out:api', title: 'Ims.Api' }, { id: 'a', title: 'A' }]);
      expect(neighbors.down).toEqual([{ id: 'c', title: 'C' }, { id: 'ext:db', title: 'Orders' }]);
    });
  });

  describe('規則：在相依地圖隱藏單元，連它的線一起不見，選到的不會被隱藏', () => {
    it('隱藏 A 和資料庫，兩張卡和它們的線都不見，選到的 B 還在', () => {
      const filtered = filterDependencyLevel(level, new Set(['a', 'b', 'ext:db']), new Set(['b']));

      expect(filtered.cards.map((card) => card.unit.id)).toEqual(['b', 'c']);
      expect(filtered.externals).toEqual([]);
      expect(filtered.edges.map((edge) => `${edge.from}>${edge.to}`)).toEqual(['out:api>b', 'b>c']);
    });
  });
});
