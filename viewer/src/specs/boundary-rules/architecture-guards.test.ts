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

describe('功能：相依規則', () => {
  describe('規則：寫出有幾條規則、哪條線違反哪一條；規則讀不出來時也標「注意」', () => {
    it('只找到一份讀不出方向的規則：標「注意」，寫「找到 1 份規則，但讀不出方向」', () => {
      const report = createReport({
        coverage: { projects: [], unresolved_count: 0, request_target_count: 0, unmatched_request_targets: [], unreached: [], guard_sources: [{ kind: 'dependency_boundary', tool: 'ArchUnitNET', path: 'tests/LayerTests.cs', rules: ['TheService_DoesNotNewUpTheInfrastructure'] }] },
      });
      const boundaries = buildArchitectureGuards(report).checks.find((check) => check.id === 'boundaries');

      expect(boundaries?.needsAttention).toBe(true);
      expect(boundaries?.summary).toBe('找到 1 份規則，但讀不出方向');
    });

    it('`web` 裡有一條線違反 `ui-not-data`：寫出是哪一條；設定檔讀不出來時，沒有違反也標「注意」', () => {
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
});
