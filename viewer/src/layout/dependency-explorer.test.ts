import { describe, expect, it } from 'vitest';
import type { DependencyLevelView } from '../filter/dependency-level';
import { buildDependencyExplorer, buildExplorerFocus, filterExplorerLayers } from './dependency-explorer';

function createLevel(): DependencyLevelView {
  return {
    scope: { id: 'backend:Ims.Service/MesSync', name: 'MesSync', kind: 'folder', region: 'backend', class_count: 5 },
    trail: [{ id: 'backend:Ims.Service/MesSync', name: 'MesSync', kind: 'folder', region: 'backend', class_count: 5 }],
    cards: [
      { unit: { id: 'runner', name: 'MesRunner', kind: 'class', region: 'backend', class_count: 0 }, rank: 0, order: 0, isolated: false, expandable: false },
      { unit: { id: 'alpha', name: 'MesAlpha', kind: 'class', region: 'backend', class_count: 0 }, rank: 1, order: 1, cycle: 0, isolated: false, expandable: false },
      { unit: { id: 'beta', name: 'MesBeta', kind: 'class', region: 'backend', class_count: 0 }, rank: 1, order: 2, cycle: 0, isolated: false, expandable: false },
      { unit: { id: 'errors', name: 'MesErrors', kind: 'class', region: 'backend', class_count: 0 }, rank: 2, order: 3, isolated: false, expandable: false },
      { unit: { id: 'lone', name: 'MesLone', kind: 'class', region: 'backend', class_count: 0 }, rank: 0, order: 4, isolated: true, expandable: false },
    ],
    outside: [{ id: 'backend:Ims.Api', name: 'Ims.Api', kind: 'project', region: 'backend', class_count: 10 }],
    externals: [{ id: 'database', name: 'database', kind: 'database', members: ['mes_sync_run'], count: 2 }],
    edges: [
      { from: 'backend:Ims.Api', to: 'runner', count: 2, kinds: { calls: 2 } },
      { from: 'runner', to: 'alpha', count: 5, kinds: { calls: 5 } },
      { from: 'alpha', to: 'beta', count: 4, in_cycle: true, kinds: { calls: 4 } },
      { from: 'beta', to: 'alpha', count: 1, in_cycle: true, upward: true, kinds: { calls: 1 } },
      { from: 'beta', to: 'errors', count: 3, kinds: { calls: 3 } },
      { from: 'beta', to: 'database', count: 2, kinds: { writes: 2 } },
    ],
    cycles: [['alpha', 'beta']],
    cycleBreaks: [{ references: 1, exact: true, edges: [{ from: 'beta', to: 'alpha', count: 1, sites: [{ path: 'MesBeta.cs', line: 12, kind: 'calls', from: 'Run', to: 'Step' }] }] }],
    skippedTestClasses: 0,
    skippedRootFiles: 0,
  };
}

describe('buildDependencyExplorer', () => {
  it('照 core 的 rank 分組，孤立單元收在最後，並抓出共同前綴與循環成員', () => {
    const explorer = buildDependencyExplorer(createLevel());

    expect(explorer.prefix).toBe('Mes');
    expect(explorer.layers.map((layer) => [layer.key, layer.kind])).toEqual([
      ['rank:0', 'top'],
      ['rank:1', 'middle'],
      ['rank:2', 'bottom'],
      ['isolated', 'isolated'],
    ]);
    expect(explorer.cycles).toHaveLength(1);
    expect(explorer.cycles[0]?.members.map((member) => member.id)).toEqual(['alpha', 'beta']);
    expect(explorer.cycles[0]?.edgeCount).toBe(2);
    expect(explorer.defaultFocusId).toBe('alpha');
    expect(explorer.entryCount).toBe(1);
    expect(explorer.leafCount).toBe(1);
  });

  it('可依循環、入口、底層與關鍵字篩選，並省略空的分層', () => {
    const explorer = buildDependencyExplorer(createLevel());

    expect(filterExplorerLayers(explorer, 'cycle', '').flatMap((layer) => layer.units.map((unit) => unit.id))).toEqual(['alpha', 'beta']);
    expect(filterExplorerLayers(explorer, 'entry', '').flatMap((layer) => layer.units.map((unit) => unit.id))).toEqual(['runner']);
    expect(filterExplorerLayers(explorer, 'leaf', '').flatMap((layer) => layer.units.map((unit) => unit.id))).toEqual(['errors']);
    expect(filterExplorerLayers(explorer, 'all', 'error').map((layer) => layer.key)).toEqual(['rank:2']);
  });

  it('聚焦單一單元時拆分內部與外部上下游，循環邊排在最前面', () => {
    const level = createLevel();
    const explorer = buildDependencyExplorer(level);
    const focus = buildExplorerFocus(explorer, level, 'beta');

    expect(focus?.usedByInside.map((relation) => [relation.id, relation.tone])).toEqual([['alpha', 'cycle']]);
    expect(focus?.usesInside.map((relation) => [relation.id, relation.tone])).toEqual([
      ['alpha', 'cycle'],
      ['errors', 'plain'],
    ]);
    expect(focus?.usesOutside.map((relation) => [relation.id, relation.tone])).toEqual([['database', 'database']]);
  });
});
