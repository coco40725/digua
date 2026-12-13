import { describe, expect, it } from 'vitest';
import type { DependencyLevelView } from './dependency-level';
import { collectDependencyNeighbors, filterDependencyLevel } from './dependency-selection';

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

describe('dependency-selection', () => {
  it('收集相依地圖選取卡片的上下游鄰居（包含本層與外部）', () => {
    const neighbors = collectDependencyNeighbors(level, 'b');

    expect(neighbors.up).toEqual([{ id: 'out:api', title: 'Ims.Api' }, { id: 'a', title: 'A' }]);
    expect(neighbors.down).toEqual([{ id: 'c', title: 'C' }, { id: 'ext:db', title: 'Orders' }]);
  });

  it('隱藏指定節點時一併濾掉相關邊，且永遠保留所有已選取的卡片', () => {
    const filtered = filterDependencyLevel(level, new Set(['a', 'b', 'ext:db']), new Set(['b']));

    expect(filtered.cards.map((card) => card.unit.id)).toEqual(['b', 'c']);
    expect(filtered.externals).toEqual([]);
    expect(filtered.edges.map((edge) => `${edge.from}>${edge.to}`)).toEqual(['out:api>b', 'b>c']);
  });
});
