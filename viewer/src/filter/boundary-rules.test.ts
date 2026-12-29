import { describe, expect, it } from 'vitest';
import type { BoundaryRuleSummary, DependencyMap, GuardSource } from '../view-data/architecture';
import type { ViewData } from '../view-data/view-data';
import { buildBoundaryRules } from './boundary-rules';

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

describe('相依規則', () => {
  it('依設定檔列真正讀到的規則；專案參考自成一份，名稱寫誰參考誰', () => {
    const { ruleSets } = buildBoundaryRules(createReport({ boundary_rules: [CRUISER, REFERENCE] }));

    expect(ruleSets.map((ruleSet) => [ruleSet.title, ruleSet.ruleCount, ruleSet.groups[0]?.ruleRows])).toEqual([
      [CONFIG, 1, [{ names: ['ui-not-data'], note: 'ui 不 import data' }]],
      ['後端專案參考（ProjectReference）', 1, [{ names: ['Api → Core'], note: 'src/Api/Api.csproj' }]],
    ]);
  });

  it('分前端、後端數有規則和沒有規則的線，沒有線的那一區不列', () => {
    const units = ['ui', 'data'].map((name) => ({ id: name, name, kind: 'folder' as const, region: 'frontend' as const, class_count: 1 }));
    const edges = [{ from: 'ui', to: 'data', count: 1, kinds: {}, rules: [0] }, { from: 'data', to: 'ui', count: 1, kinds: {} }];

    expect(buildBoundaryRules(createReport({ units, levels: [{ units: [], edges }], boundary_rules: [CRUISER] })).lines).toEqual([{ region: 'frontend', guarded: 1, unguarded: 1 }]);
  });

  it('digua 讀不懂的規則照名稱列出來', () => {
    const configs = [{ tool: 'dependency-cruiser', path: CONFIG, status: 'read' as const, skipped_rules: ['no-circular'] }];

    expect(buildBoundaryRules(createReport({ boundary_configs: configs })).skippedRules).toEqual(['no-circular']);
  });

  it('只裝了套件的 .csproj 在有測試檔時不列；已經讀到規則的設定檔也不重複列', () => {
    const source = (tool: string, path: string): GuardSource => ({ kind: 'dependency_boundary', tool, path });
    const sources = [source('ArchUnitNET', 'tests/Guards.csproj'), source('ArchUnitNET', 'tests/LayerTests.cs'), source('NetArchTest', 'other/Other.csproj'), source('dependency-cruiser', CONFIG)];
    const configs = [{ tool: 'dependency-cruiser', path: CONFIG, status: 'read' as const }];

    expect(buildBoundaryRules(createReport({ boundary_configs: configs }, sources)).unreadSources.map((unread) => unread.path)).toEqual(['tests/LayerTests.cs', 'other/Other.csproj']);
  });
});
