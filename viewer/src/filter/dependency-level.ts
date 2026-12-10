import type { DependencyEdge, DependencyLevel, DependencyMap, DependencyUnit, ExternalGroup } from '../view-data/architecture';

export interface DependencyCard {
  unit: DependencyUnit;
  rank: number;
  cycle?: number;
  isolated: boolean;
  expandable: boolean;
}

export interface DependencyLevelView {
  scope?: DependencyUnit;
  trail: DependencyUnit[];
  cards: DependencyCard[];
  outside: DependencyUnit[];
  externals: ExternalGroup[];
  edges: DependencyEdge[];
  cycles: string[][];
  skippedTestClasses: number;
  skippedRootFiles: number;
}

function findLevel(map: DependencyMap, scope: string | null): DependencyLevel | undefined {
  return map.levels.find((level) => (level.scope ?? null) === scope);
}

function listTrail(unitsById: ReadonlyMap<string, DependencyUnit>, unitId: string | undefined): DependencyUnit[] {
  const unit = unitId === undefined ? undefined : unitsById.get(unitId);

  return unit === undefined ? [] : [...listTrail(unitsById, unit.parent), unit];
}

function toCard(unitsById: ReadonlyMap<string, DependencyUnit>, ranked: DependencyLevel['units'][number]): DependencyCard[] {
  const unit = unitsById.get(ranked.id);

  return unit === undefined ? [] : [{ unit, rank: ranked.rank, cycle: ranked.cycle, isolated: ranked.isolated === true, expandable: unit.kind !== 'class' }];
}

export function selectDependencyLevel(map: DependencyMap, scope: string | null): DependencyLevelView | undefined {
  const level = findLevel(map, scope);

  if (level === undefined) {
    return undefined;
  }

  const unitsById = new Map(map.units.map((unit) => [unit.id, unit]));
  const insideIds = new Set(level.units.map((ranked) => ranked.id));
  const endIds = new Set(level.edges.flatMap((edge) => [edge.from, edge.to]).filter((endId) => !insideIds.has(endId)));
  const trail = listTrail(unitsById, level.scope);

  return {
    scope: trail.at(-1),
    trail,
    cards: level.units.flatMap((ranked) => toCard(unitsById, ranked)),
    outside: map.units.filter((unit) => endIds.has(unit.id)),
    externals: map.externals.filter((group) => endIds.has(group.id)),
    edges: level.edges,
    cycles: level.cycles ?? [],
    skippedTestClasses: map.skipped_test_classes ?? 0,
    skippedRootFiles: map.skipped_root_files ?? 0,
  };
}
