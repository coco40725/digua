import { describe, expect, it } from 'vitest';
import type { BoundaryRuleSummary } from '../view-data/architecture';
import { countGuardedEdges, findEdgeGuard } from './edge-guards';

const RULES: BoundaryRuleSummary[] = [
  { tool: 'dependency-cruiser', config: 'web/.dependency-cruiser.cjs', name: 'components-not-upper', comment: '元件層只吃 props' },
  { tool: 'dependency-cruiser', config: 'web/.dependency-cruiser.cjs', name: 'layer-model' },
];

describe('邊界防線', () => {
  it('線上寫了檢查它的規則才算有守住，規則照位置換成名字', () => {
    const guard = findEdgeGuard({ rules: [1], violated_rules: [0] }, RULES);

    expect(guard.guarded).toBe(true);
    expect(guard.rules.map((rule) => rule.name)).toEqual(['layer-model']);
    expect(guard.violatedRules.map((rule) => rule.name)).toEqual(['components-not-upper']);
  });

  it('只有違反、沒有每一對都被檢查的線，不算有守住', () => {
    expect(findEdgeGuard({ violated_rules: [0] }, RULES).guarded).toBe(false);
    expect(findEdgeGuard(undefined, RULES).guarded).toBe(false);
  });

  it('一層裡有守住的線照 rules 數', () => {
    expect(countGuardedEdges([{ rules: [0] }, {}, { rules: [] }])).toEqual({ guarded: 1, total: 3 });
  });
});
