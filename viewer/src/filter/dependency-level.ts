import type { CycleBreak, DependencyEdge, DependencyLevel, DependencyMap, DependencyUnit, ExternalGroup } from '../view-data/architecture';

export interface CycleLinks {
  usedBy: number;
  uses: number;
}

export interface DependencyCard {
  unit: DependencyUnit;
  rank: number;
  order: number;
  cycle?: number;
  cycleLinks?: CycleLinks;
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
  cycleBreaks: CycleBreak[];
  skippedTestClasses: number;
  skippedRootFiles: number;
}

export type DependencyLayout = 'graph' | 'explorer';

export const EXPLORER_UNIT_THRESHOLD = 25;

export function selectDefaultLayout(level: Pick<DependencyLevel, 'scope' | 'units'>): DependencyLayout {
  return level.scope !== undefined && level.scope !== null && level.units.length >= EXPLORER_UNIT_THRESHOLD ? 'explorer' : 'graph';
}

function findLevel(map: DependencyMap, scope: string | null): DependencyLevel | undefined {
  return map.levels.find((level) => (level.scope ?? null) === scope);
}

export function listTrail(unitsById: ReadonlyMap<string, DependencyUnit>, unitId: string | undefined): DependencyUnit[] {
  const unit = unitId === undefined ? undefined : unitsById.get(unitId);

  return unit === undefined ? [] : [...listTrail(unitsById, unit.parent), unit];
}

function countCycleLinks(unitId: string, cycleEdges: readonly DependencyEdge[]): CycleLinks {
  return { usedBy: cycleEdges.filter((edge) => edge.to === unitId).length, uses: cycleEdges.filter((edge) => edge.from === unitId).length };
}

function toCard(unitsById: ReadonlyMap<string, DependencyUnit>, ranked: DependencyLevel['units'][number], context: { cycleEdges: readonly DependencyEdge[]; position: number }): DependencyCard[] {
  const unit = unitsById.get(ranked.id);
  const cycleLinks = ranked.cycle === undefined ? undefined : countCycleLinks(ranked.id, context.cycleEdges);

  return unit === undefined ? [] : [{ unit, rank: ranked.rank, order: ranked.order ?? context.position, cycle: ranked.cycle, cycleLinks, isolated: ranked.isolated === true, expandable: unit.kind !== 'class' }];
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
  const cycleEdges = level.edges.filter((edge) => edge.in_cycle === true);

  return {
    scope: trail.at(-1),
    trail,
    cards: level.units.flatMap((ranked, position) => toCard(unitsById, ranked, { cycleEdges, position })),
    outside: map.units.filter((unit) => endIds.has(unit.id)),
    externals: map.externals.filter((group) => endIds.has(group.id)),
    edges: level.edges,
    cycles: level.cycles ?? [],
    cycleBreaks: level.cycle_breaks ?? [],
    skippedTestClasses: map.skipped_test_classes ?? 0,
    skippedRootFiles: map.skipped_root_files ?? 0,
  };
}
