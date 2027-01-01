import { describe, expect, it } from 'vitest';
import type { ViewData } from '../../view-data/view-data';
import { buildArchitectureGuards } from '../../filter/architecture-guards';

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

describe('功能：檢核總覽', () => {
  describe('規則：缺規則、有違反或沒測到時標「注意」，圖示上的數字是有幾項要注意', () => {
    it('什麼規則和測試都沒有：除了循環相依，其他三項都標「注意」，數字是 3', () => {
      const guards = buildArchitectureGuards(createReport());

      expect(guards.checks.map((check) => [check.id, check.needsAttention])).toEqual([['cycles', false], ['boundaries', true], ['untested', true], ['codeRules', true]]);
      expect(guards.attentionCount).toBe(3);
    });

    it('有一個循環、一個重要的類別沒有測試：這兩項標「注意」，相依規則和程式碼規則不標，四項各寫一句結果', () => {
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
  });
});
