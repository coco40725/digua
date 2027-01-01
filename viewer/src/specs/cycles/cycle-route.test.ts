import { describe, expect, it } from 'vitest';
import { buildCycleRoute } from '../../view-data/cycle-route';
import type { DependencyDetailLevel } from '../../view-data/dependency-edge-details';
import type { ViewData } from '../../view-data/view-data';

const PARTS = 'frontend:dialogs/parts';
const LIST = 'ts:web/src/dialogs/MissingList.tsx';
const AREA = 'ts:web/src/dialogs/parts/Area.tsx';
const NOTICE = 'ts:web/src/dialogs/parts/Notice.tsx';
const SEALED = 'ts:web/src/dialogs/Sealed.tsx';

function buildClass(key: string, name: string): object {
  return { key, name, path: key.slice('ts:'.length), kind: 'component', members: [name] };
}

function buildReport(withSealed = false): ViewData {
  const sealedNodes = withSealed ? [{ id: `${SEALED}:Sealed`, card: SEALED, layer: 'page', name: 'Sealed', member: 'Sealed', location: { path: 'web/src/dialogs/Sealed.tsx', start_line: 5, end_line: 9 } }] : [];
  const sealedEdges = withSealed ? [{ id: 'e3', from: `${NOTICE}:Notice`, to: `${SEALED}:Sealed`, kind: 'renders' }, { id: 'e4', from: `${SEALED}:Sealed`, to: `${AREA}:Area`, kind: 'renders' }] : [];
  const sealedClasses = withSealed ? [buildClass(SEALED, 'Sealed.tsx')] : [];
  const sealedUnits = withSealed ? [{ id: SEALED, name: 'Sealed.tsx', kind: 'class', region: 'frontend', parent: 'frontend:dialogs', class_count: 1 }] : [];

  return {
    version: 1,
    base: 'a',
    head: 'a',
    review: { units: [], changes: [] },
    cards: [],
    nodes: [
      { id: `${AREA}:Area`, card: AREA, layer: 'page', name: 'Area', member: 'Area', location: { path: 'web/src/dialogs/parts/Area.tsx', start_line: 17, end_line: 30 } },
      { id: `${LIST}:MissingList`, card: LIST, layer: 'page', name: 'MissingList', member: 'MissingList', location: { path: 'web/src/dialogs/MissingList.tsx', start_line: 9, end_line: 40 } },
      { id: `${NOTICE}:Notice`, card: NOTICE, layer: 'page', name: 'Notice', member: 'Notice', location: { path: 'web/src/dialogs/parts/Notice.tsx', start_line: 3, end_line: 12 } },
      ...sealedNodes,
    ],
    edges: [
      { id: 'e1', from: `${AREA}:Area`, to: `${LIST}:MissingList`, kind: 'renders' },
      { id: 'e2', from: `${LIST}:MissingList`, to: `${NOTICE}:Notice`, kind: 'renders' },
      ...sealedEdges,
    ],
    architecture: {
      map: {
        projects: [{ name: 'web', path: 'web', region: 'frontend', modules: [{ name: 'dialogs', classes: [buildClass(AREA, 'Area.tsx'), buildClass(LIST, 'MissingList.tsx'), buildClass(NOTICE, 'Notice.tsx'), ...sealedClasses] }] }],
        entrypoints: [],
      },
      dependencies: {
        units: [
          { id: 'frontend:dialogs', name: 'dialogs', kind: 'folder', region: 'frontend', class_count: 3 },
          { id: PARTS, name: 'parts', kind: 'folder', region: 'frontend', parent: 'frontend:dialogs', class_count: 2 },
          { id: LIST, name: 'MissingList.tsx', kind: 'class', region: 'frontend', parent: 'frontend:dialogs', class_count: 1 },
          { id: AREA, name: 'Area.tsx', kind: 'class', region: 'frontend', parent: PARTS, class_count: 1 },
          { id: NOTICE, name: 'Notice.tsx', kind: 'class', region: 'frontend', parent: PARTS, class_count: 1 },
          ...sealedUnits,
        ],
        externals: [],
        levels: [],
      },
    },
  } as unknown as ViewData;
}

const LEVEL: DependencyDetailLevel = {
  edges: [
    { from: PARTS, to: LIST, count: 1, kinds: { calls: 1 }, in_cycle: true },
    { from: LIST, to: PARTS, count: 2, kinds: { calls: 2 }, in_cycle: true },
  ],
  cycles: [[PARTS, LIST]],
  cycleBreaks: [{
    references: 2,
    exact: true,
    edges: [{ from: LIST, to: PARTS, count: 2, sites: [{ path: 'web/src/dialogs/MissingList.tsx', line: 15, kind: 'calls', from: `${LIST}:MissingList`, to: `${NOTICE}:Notice` }] }],
  }],
};

describe('功能：循環相依', () => {
  describe('規則：看得到循環怎麼繞一圈，每個成員都有自己的路', () => {
    it('檔案直接放在資料夾底下也看得出來', () => {
      const route = buildCycleRoute(buildReport(), LEVEL, 'frontend:dialogs', 0);

      expect(route?.members).toEqual([
        { id: PARTS, label: 'dialogs/parts/' },
        { id: LIST, label: 'dialogs/MissingList.tsx' },
      ]);
    });

    it('一圈寫成檔案接檔案，繞回原來的資料夾', () => {
      const route = buildCycleRoute(buildReport(), LEVEL, 'frontend:dialogs', 0);

      expect(route?.loops.map((loop) => loop.map((line) => line.map((file) => file.label)))).toEqual([[['dialogs/parts/Area.tsx', 'dialogs/MissingList.tsx', 'dialogs/parts/Notice.tsx']]]);
    });

    it('三個成員互相用到，每個都有一條經過它的圈', () => {
      const level: DependencyDetailLevel = {
        edges: [...LEVEL.edges, { from: PARTS, to: SEALED, count: 1, kinds: { calls: 1 }, in_cycle: true }, { from: SEALED, to: PARTS, count: 1, kinds: { calls: 1 }, in_cycle: true }],
        cycles: [[PARTS, LIST, SEALED]],
        cycleBreaks: LEVEL.cycleBreaks,
      };
      const route = buildCycleRoute(buildReport(true), level, 'frontend:dialogs', 0);
      const files = route?.loops.map((loop) => loop.flat().map((file) => file.label)) ?? [];

      expect(files).toHaveLength(2);
      expect(files.flat()).toContain('dialogs/Sealed.tsx');
    });

    it('兩個類別寫在同一個檔案裡：檔名後面加上類別名稱，寫成 `Api/Result.cs (Result)` 和 `Api/Result.cs (Result<T>)`', () => {
      const path = 'Api/Result.cs';
      const classes = [{ key: 'one', name: 'Result', path, kind: 'class', members: [] }, { key: 'two', name: 'Result<T>', path, kind: 'class', members: [] }];
      const units = classes.map((cls) => ({ id: cls.key, name: cls.name, kind: 'class', region: 'backend', parent: 'backend:Api', class_count: 1 }));
      const base = buildReport();
      const report = { ...base, architecture: { map: { projects: [{ name: 'Api', path: 'Api', region: 'backend', modules: [{ name: 'Api', classes }] }] }, dependencies: { units, externals: [], levels: [] } } } as unknown as ViewData;
      const level: DependencyDetailLevel = { edges: [{ from: 'one', to: 'two', count: 1, kinds: { calls: 1 }, in_cycle: true }, { from: 'two', to: 'one', count: 1, kinds: { calls: 1 }, in_cycle: true }], cycles: [['one', 'two']], cycleBreaks: [] };

      expect(buildCycleRoute(report, level, 'backend:Api', 0)?.members.map((member) => member.label)).toEqual(['Api/Result.cs (Result)', 'Api/Result.cs (Result<T>)']);
    });
  });
});
