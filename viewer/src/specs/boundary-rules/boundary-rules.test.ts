import { describe, expect, it } from 'vitest';
import type { BoundaryRuleSummary, DependencyMap, GuardSource } from '../../view-data/architecture';
import type { ViewData } from '../../view-data/view-data';
import { buildBoundaryRules } from '../../filter/boundary-rules';

const CONFIG = 'web/.dependency-cruiser.cjs';
const CRUISER: BoundaryRuleSummary = { tool: 'dependency-cruiser', config: CONFIG, name: 'ui-not-data', comment: 'ui 不 import data' };
const REFERENCE: BoundaryRuleSummary = { tool: 'ProjectReference', config: 'src/Api/Api.csproj', name: 'ProjectReference', comment: 'Api → Core' };

function createReport(dependencies: Partial<DependencyMap>, guardSources: GuardSource[] = []): ViewData {
  return {
    version: 1,
    base: 'a',
    head: 'b',
    nodes: [],
    cards: [],
    changes: [],
    tables: [],
    review: { changes: [], units: [] },
    coverage: { projects: [], unresolved_count: 0, request_target_count: 0, unmatched_request_targets: [], unreached: [], guard_sources: guardSources },
    architecture: { map: { projects: [] }, dependencies: { units: [], externals: [], levels: [], ...dependencies } },
  };
}

describe('功能：相依規則', () => {
  describe('規則：列出真的拿來檢查的規則，讀不懂的規則和設定檔另外列', () => {
    it('規則照設定檔分開列；後端的專案參考自己一份，寫成 `Api → Core`', () => {
      const { ruleSets } = buildBoundaryRules(createReport({ boundary_rules: [CRUISER, REFERENCE] }));

      expect(ruleSets.map((ruleSet) => [ruleSet.title, ruleSet.ruleCount, ruleSet.groups[0]?.ruleRows])).toEqual([
        [CONFIG, 1, [{ names: ['ui-not-data'], note: 'ui 不 import data' }]],
        ['後端專案參考（ProjectReference）', 1, [{ names: ['Api → Core'], note: 'src/Api/Api.csproj' }]],
      ]);
    });

    it('讀不懂 `no-circular`：照名稱列在略過的規則裡', () => {
      const configs = [{ tool: 'dependency-cruiser', path: CONFIG, status: 'read' as const, skipped_rules: ['no-circular'] }];

      expect(buildBoundaryRules(createReport({ boundary_configs: configs })).skippedRules).toEqual(['no-circular']);
    });

    it('同一個工具已經有測試檔：只裝了套件的 `.csproj` 不列；已經讀到規則的設定檔也不重複列', () => {
      const source = (tool: string, path: string): GuardSource => ({ kind: 'dependency_boundary', tool, path });
      const sources = [source('ArchUnitNET', 'tests/Guards.csproj'), source('ArchUnitNET', 'tests/LayerTests.cs'), source('NetArchTest', 'other/Other.csproj'), source('dependency-cruiser', CONFIG)];
      const configs = [{ tool: 'dependency-cruiser', path: CONFIG, status: 'read' as const }];

      expect(buildBoundaryRules(createReport({ boundary_configs: configs }, sources)).unreadSources.map((unread) => unread.path)).toEqual(['tests/LayerTests.cs', 'other/Other.csproj']);
    });
  });

  describe('規則：前端、後端各寫出幾條線有規則管、幾條沒有', () => {
    it('前端兩條線，一條有規則、一條沒有：各算 1 條；後端沒有線就不列', () => {
      const units = ['ui', 'data'].map((name) => ({ id: name, name, kind: 'folder' as const, region: 'frontend' as const, class_count: 1 }));
      const edges = [{ from: 'ui', to: 'data', count: 1, kinds: {}, rules: [0] }, { from: 'data', to: 'ui', count: 1, kinds: {} }];

      expect(buildBoundaryRules(createReport({ units, levels: [{ units: [], edges }], boundary_rules: [CRUISER] })).lines).toEqual([{ region: 'frontend', guarded: 1, unguarded: 1 }]);
    });
  });
});
