import type { BoundaryRuleSummary, DependencyEdge } from '../view-data/architecture';

export interface EdgeGuardMatch {
  guarded: boolean;
  rules: BoundaryRuleSummary[];
  violatedRules: BoundaryRuleSummary[];
}

type GuardedEdge = Pick<DependencyEdge, 'rules' | 'violated_rules'>;

function listRulesAt(indexes: readonly number[] | undefined, boundaryRules: readonly BoundaryRuleSummary[]): BoundaryRuleSummary[] {
  return (indexes ?? []).map((index) => boundaryRules[index]).filter((rule): rule is BoundaryRuleSummary => rule !== undefined);
}

export function findEdgeGuard(edge: GuardedEdge | undefined, boundaryRules: readonly BoundaryRuleSummary[]): EdgeGuardMatch {
  const rules = listRulesAt(edge?.rules, boundaryRules);

  return { guarded: rules.length > 0, rules, violatedRules: listRulesAt(edge?.violated_rules, boundaryRules) };
}

export function countGuardedEdges(edges: readonly GuardedEdge[]): { guarded: number; total: number } {
  const guarded = edges.filter((edge) => (edge.rules ?? []).length > 0).length;

  return { guarded, total: edges.length };
}
