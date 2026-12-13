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
  it('marks boundaries and framework guards as uncovered when no real repo guards exist', () => {
    const guards = buildArchitectureGuards(createReport());

    expect(guards.checks.find((check) => check.id === 'boundaries')?.status).toBe('uncovered');
    expect(guards.checks.find((check) => check.id === 'framework-guards')?.status).toBe('uncovered');
    expect(guards.checks.find((check) => check.id === 'test-coverage')?.status).toBe('uncovered');
    expect(guards.checks.find((check) => check.id === 'cycles')?.status).toBe('pass');
    expect(guards.counts.uncovered).toBe(3);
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

    expect(guards.checks.find((check) => check.id === 'boundaries')?.status).toBe('pass');
    expect(guards.checks.find((check) => check.id === 'framework-guards')?.status).toBe('pass');
    expect(guards.checks.find((check) => check.id === 'cycles')?.status).toBe('block');
    expect(guards.checks.find((check) => check.id === 'test-coverage')?.status).toBe('warn');
    expect(guards.unitCoverage.get('backend:Api')).toEqual({ tested: 1, testable: 2, riskUncovered: 1, isPassive: false, tests: [] });
    expect(guards.unitCoverage.get('iface')?.isPassive).toBe(true);
    expect(guards.findingsByClass.get('svc-b')?.map((finding) => finding.checkId)).toEqual(['test-coverage', 'cycles']);
    expect(guards.checks.find((check) => check.id === 'boundaries')?.sources[0]?.rules).toEqual(['filter → 僅可相依 view-data, i18n']);
  });
});
