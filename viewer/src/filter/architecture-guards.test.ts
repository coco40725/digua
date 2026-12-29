import { describe, expect, it } from 'vitest';
import type { ViewData } from '../view-data/view-data';
import { buildArchitectureGuards } from './architecture-guards';

function createReport(overrides: Partial<ViewData> = {}): ViewData {
  return {
    version: 1,
    base: 'a',
    head: 'b',
    coverage: { projects: [], unresolved_count: 0, request_target_count: 0, unmatched_request_targets: [], unreached: [] },
    nodes: [],
    cards: [],
    changes: [],
    tables: [],
    review: { changes: [], units: [] },
    ...overrides,
  };
}

describe('buildArchitectureGuards', () => {
  it('什麼規則和測試都沒有時，除了循環都要注意，圖示列數的就是這幾項', () => {
    const guards = buildArchitectureGuards(createReport());

    expect(guards.checks.map((check) => [check.id, check.needsAttention])).toEqual([['cycles', false], ['boundaries', true], ['untested', true], ['codeRules', true]]);
    expect(guards.attentionCount).toBe(3);
  });

  it('recognizes real repo guard sources and rolls up unit coverage and cycle severities', () => {
    const report = createReport({
      coverage: {
        projects: [],
        unresolved_count: 0,
        request_target_count: 0,
        unmatched_request_targets: [],
        unreached: [],
        guard_sources: [
          { kind: 'dependency_boundary', tool: 'dependency-cruiser', path: 'viewer/.dependency-cruiser.cjs', rules: ['filter → 僅可相依 view-data, i18n'] },
          { kind: 'architecture_test', tool: 'NetArchTest', path: 'tests/ArchTests.cs', rules: ['Domain_Should_Not_Depend_On_Infra'] },
        ],
      },
      architecture: {
        map: {
          projects: [{
            name: 'Api',
            path: 'Api/Api.csproj',
            region: 'backend',
            modules: [{
              name: 'Api',
              classes: [
                { key: 'svc-a', name: 'ServiceA', path: 'Api/ServiceA.cs', kind: 'class', members: [] },
                { key: 'svc-b', name: 'ServiceB', path: 'Api/ServiceB.cs', kind: 'class', members: [] },
                { key: 'iface', name: 'IService', path: 'Api/IService.cs', kind: 'interface', members: [] },
              ],
            }],
          }],
        },
        dependencies: {
          units: [
            { id: 'backend:Api', name: 'Api', kind: 'project', region: 'backend', class_count: 3 },
            { id: 'svc-a', name: 'ServiceA', kind: 'class', region: 'backend', parent: 'backend:Api', class_count: 1 },
            { id: 'svc-b', name: 'ServiceB', kind: 'class', region: 'backend', parent: 'backend:Api', class_count: 1 },
            { id: 'iface', name: 'IService', kind: 'class', region: 'backend', parent: 'backend:Api', class_count: 1 },
          ],
          externals: [],
          levels: [{
            scope: 'backend:Api',
            units: [{ id: 'svc-a', rank: 0, cycle: 0 }, { id: 'svc-b', rank: 0, cycle: 0 }],
            edges: [],
            cycles: [['svc-a', 'svc-b']],
          }],
          boundary_rules: [{ tool: 'dependency-cruiser', config: 'viewer/.dependency-cruiser.cjs', name: 'filter-only-view-data' }],
        },
        test_coverage: {
          test_class_count: 1,
          testable_class_count: 2,
          tested_class_count: 1,
          tests_by_class: { 'svc-a': [{ key: 't1', name: 'ServiceATests', path: 'Tests/ServiceATests.cs' }] },
          high_risk_uncovered: ['svc-b'],
          orphan_classes: [],
        },
      },
    });

    const guards = buildArchitectureGuards(report);

    expect(guards.checks.map((check) => [check.id, check.needsAttention])).toEqual([['cycles', true], ['boundaries', false], ['untested', true], ['codeRules', false]]);
    expect(guards.checks.map((check) => check.summary)).toEqual(['1 個循環', '讀到 1 條規則，沒有違反', '1 個入口、寫資料表或呼叫外部服務的類別，沒有測試引用', '複雜度和未使用的 import／using 都有規則']);
    expect(guards.unitCoverage.get('backend:Api')).toEqual({ tested: 1, testable: 2, riskUncovered: 1, isPassive: false, tests: [] });
    expect(guards.unitCoverage.get('iface')?.isPassive).toBe(true);
    expect(guards.findingsByClass.get('svc-b')?.map((finding) => finding.checkId)).toEqual(['untested', 'cycles']);
  });

  it('只有讀不出方向的規則時要注意，摘要寫找到幾份、讀不出方向', () => {
    const report = createReport({
      coverage: { projects: [], unresolved_count: 0, request_target_count: 0, unmatched_request_targets: [], unreached: [], guard_sources: [{ kind: 'dependency_boundary', tool: 'ArchUnitNET', path: 'tests/LayerTests.cs', rules: ['TheService_DoesNotNewUpTheInfrastructure'] }] },
    });
    const boundaries = buildArchitectureGuards(report).checks.find((check) => check.id === 'boundaries');

    expect(boundaries?.needsAttention).toBe(true);
    expect(boundaries?.summary).toBe('找到 1 份規則，但讀不出方向');
  });

  it('違反的線寫出違反哪條規則；有設定檔讀不出來時，沒有違反也要注意', () => {
    const level = { scope: 'frontend:web', units: [], edges: [{ from: 'frontend:web/ui', to: 'frontend:web/data', count: 1, kinds: {}, violation: true, violated_rules: [0] }], cycles: [] };
    const units = [{ id: 'frontend:web', name: 'web', kind: 'folder' as const, region: 'frontend' as const, class_count: 2 }, { id: 'frontend:web/ui', name: 'ui', kind: 'folder' as const, region: 'frontend' as const, parent: 'frontend:web', class_count: 1 }, { id: 'frontend:web/data', name: 'data', kind: 'folder' as const, region: 'frontend' as const, parent: 'frontend:web', class_count: 1 }];
    const rules = [{ tool: 'dependency-cruiser', config: 'web/.dependency-cruiser.cjs', name: 'ui-not-data' }];
    const violated = createReport({ architecture: { map: { projects: [] }, dependencies: { units, externals: [], levels: [level], boundary_rules: rules } } });
    const unreadable = createReport({ architecture: { map: { projects: [] }, dependencies: { units, externals: [], levels: [{ ...level, edges: [] }], boundary_rules: rules, boundary_configs: [{ tool: 'dependency-cruiser', path: 'web/.dependency-cruiser.cjs', status: 'unreadable', reason: 'require is not defined' }] } } });
    const violatedCheck = buildArchitectureGuards(violated).checks.find((check) => check.id === 'boundaries');

    expect(violatedCheck?.summary).toBe('1 條線違反規則');
    expect(violatedCheck?.findings[0]).toMatchObject({ reason: '在 web，違反 ui-not-data', cause: 'ui-not-data' });
    expect(buildArchitectureGuards(unreadable).checks.find((check) => check.id === 'boundaries')).toMatchObject({ needsAttention: true, summary: 'web/.dependency-cruiser.cjs 讀不出來，裡面的規則沒有檢查' });
  });
});
