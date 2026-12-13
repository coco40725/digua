import type { DependencyEdge, DependencyUnit, GuardSource } from '../view-data/architecture';

export interface EdgeGuardMatch {
  guarded: boolean;
  sources: GuardSource[];
  matchedRules: string[];
}

function collectUnitNames(unitId: string, unitsById: ReadonlyMap<string, DependencyUnit>): string[] {
  const names: string[] = [];
  let cursor: string | undefined = unitId;

  for (let depth = 0; depth < 16 && cursor !== undefined; depth += 1) {
    const unit = unitsById.get(cursor);

    if (unit === undefined) break;

    names.push(unit.name.toLowerCase());
    cursor = unit.parent;
  }

  return names;
}

function isGovernedNameMatch(unitName: string, governedName: string): boolean {
  const target = governedName.toLowerCase();

  return unitName === target || unitName.endsWith(`.${target}`) || target.endsWith(`.${unitName}`);
}

function isUnitChainMatched(unitNames: readonly string[], governedUnits: readonly string[]): boolean {
  return unitNames.some((unitName) => governedUnits.some((governed) => isGovernedNameMatch(unitName, governed)));
}

function isRuleMatched(rule: string, fromNames: readonly string[], toNames: readonly string[]): boolean {
  const lowered = rule.toLowerCase();

  return fromNames.some((name) => lowered.includes(name)) || toNames.some((name) => lowered.includes(name));
}

export function findEdgeGuard(
  fromId: string,
  toId: string,
  unitsById: ReadonlyMap<string, DependencyUnit>,
  boundarySources: readonly GuardSource[],
): EdgeGuardMatch {
  const fromUnit = unitsById.get(fromId);
  const toUnit = unitsById.get(toId);
  const fromNames = collectUnitNames(fromId, unitsById);
  const toNames = collectUnitNames(toId, unitsById);
  const hasDeclaredLayers = fromUnit?.layer !== undefined && toUnit?.layer !== undefined;
  const matchedSources = boundarySources.filter((source) => {
    const governed = source.governed_units ?? [];

    if (governed.length === 0) {
      return hasDeclaredLayers && source.tool === 'digua-architecture';
    }

    return isUnitChainMatched(fromNames, governed) || isUnitChainMatched(toNames, governed);
  });

  if (!hasDeclaredLayers && matchedSources.length === 0) {
    return { guarded: false, sources: [], matchedRules: [] };
  }

  const matchedRules = matchedSources
    .flatMap((source) => (source.rules ?? []).filter((rule) => isRuleMatched(rule, fromNames, toNames)))
    .slice(0, 6);

  return { guarded: true, sources: matchedSources, matchedRules };
}

export function countGuardedEdges(
  edges: readonly DependencyEdge[],
  unitsById: ReadonlyMap<string, DependencyUnit>,
  boundarySources: readonly GuardSource[],
): { guarded: number; total: number } {
  const guarded = edges.filter((edge) => findEdgeGuard(edge.from, edge.to, unitsById, boundarySources).guarded).length;

  return { guarded, total: edges.length };
}
