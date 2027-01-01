import { describe, expect, it } from 'vitest';
import type { BoundaryRuleSummary } from '../../view-data/architecture';
import { countGuardedEdges, findEdgeGuard } from '../../filter/edge-guards';

const RULES: BoundaryRuleSummary[] = [
  { tool: 'dependency-cruiser', config: 'web/.dependency-cruiser.cjs', name: 'components-not-upper', comment: '元件層只吃 props' },
  { tool: 'dependency-cruiser', config: 'web/.dependency-cruiser.cjs', name: 'layer-model' },
];

describe('功能：相依規則', () => {
  describe('規則：線的每一對都有規則檢查，才算有守住，並寫出規則名', () => {
    it('兩條規則都檢查到，列出兩條的名字', () => {
      const guard = findEdgeGuard({ rules: [1], violated_rules: [0] }, RULES);

      expect(guard.guarded).toBe(true);
      expect(guard.rules.map((rule) => rule.name)).toEqual(['layer-model']);
      expect(guard.violatedRules.map((rule) => rule.name)).toEqual(['components-not-upper']);
    });

    it('只有違反、沒有全部檢查到，不算守住', () => {
      expect(findEdgeGuard({ violated_rules: [0] }, RULES).guarded).toBe(false);
      expect(findEdgeGuard(undefined, RULES).guarded).toBe(false);
    });

    it('一層三條線守住一條，寫 1/3', () => {
      expect(countGuardedEdges([{ rules: [0] }, {}, { rules: [] }])).toEqual({ guarded: 1, total: 3 });
    });
  });
});
