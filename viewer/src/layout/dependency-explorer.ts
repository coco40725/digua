import { splitDependencyBoundary, type BoundaryItem } from '../filter/dependency-boundary';
import type { DependencyCard, DependencyLevelView } from '../filter/dependency-level';
import { formatUnitName } from '../filter/unit-facts';
import type { DependencyEdge, DependencyUnit } from '../view-data/architecture';
import { describeBoundaryTone, isBoundaryOpenable } from './boundary-layout';
import { findCommonPrefix, shortenMatrixName, type MatrixName } from './matrix-names';
import { describeBoundaryName } from './outside-names';

export type ExplorerFilter = 'all' | 'cycle' | 'violation' | 'entry' | 'leaf';
export type ExplorerRelationTone = 'plain' | 'outside' | 'database' | 'external' | 'cycle' | 'violation';

export interface ExplorerUnit {
  id: string;
  card: DependencyCard;
  shortName: MatrixName;
  insideInCount: number;
  insideOutCount: number;
  outsideInCount: number;
  outsideOutCount: number;
  inCount: number;
  outCount: number;
  hasCycle: boolean;
  hasViolation: boolean;
}

export interface ExplorerLayer {
  key: string;
  rank?: number;
  kind: 'top' | 'middle' | 'bottom' | 'isolated';
  step?: number;
  units: ExplorerUnit[];
}

export interface ExplorerCycle {
  index: number;
  members: ExplorerUnit[];
  edgeCount: number;
}

export interface ExplorerRelation {
  id: string;
  name: string;
  shortName: MatrixName;
  edge: DependencyEdge;
  tone: ExplorerRelationTone;
  isInside: boolean;
  isOpenable: boolean;
  unit?: DependencyUnit;
  item?: BoundaryItem;
}

export interface ExplorerFocus {
  unit: ExplorerUnit;
  usedByInside: ExplorerRelation[];
  usedByOutside: ExplorerRelation[];
  usesInside: ExplorerRelation[];
  usesOutside: ExplorerRelation[];
  cycle?: ExplorerCycle;
}

export interface DependencyExplorer {
  prefix: string;
  units: ExplorerUnit[];
  unitsById: ReadonlyMap<string, ExplorerUnit>;
  layers: ExplorerLayer[];
  cycles: ExplorerCycle[];
  cycleUnitCount: number;
  violationUnitCount: number;
  entryCount: number;
  leafCount: number;
  defaultFocusId?: string;
}

const RELATION_PRIORITY: Readonly<Record<ExplorerRelationTone, number>> = {
  violation: 0,
  cycle: 1,
  plain: 2,
  outside: 3,
  database: 4,
  external: 5,
};

function isEntryUnit(unit: ExplorerUnit): boolean {
  return !unit.card.isolated && unit.insideInCount === 0 && unit.insideOutCount > 0;
}

function isLeafUnit(unit: ExplorerUnit): boolean {
  return !unit.card.isolated && unit.insideInCount > 0 && unit.insideOutCount === 0;
}

function countDirection(cardId: string, edges: readonly DependencyEdge[], insideIds: ReadonlySet<string>, direction: 'in' | 'out'): { inside: number; outside: number; violation: boolean } {
  const matched = edges.filter((edge) => (direction === 'in' ? edge.to === cardId : edge.from === cardId));
  const inside = matched.filter((edge) => insideIds.has(direction === 'in' ? edge.from : edge.to)).length;

  return { inside, outside: matched.length - inside, violation: matched.some((edge) => edge.violation === true) };
}

function countEdges(cardId: string, edges: readonly DependencyEdge[], insideIds: ReadonlySet<string>): Pick<ExplorerUnit, 'insideInCount' | 'insideOutCount' | 'outsideInCount' | 'outsideOutCount' | 'inCount' | 'outCount' | 'hasViolation'> {
  const incoming = countDirection(cardId, edges, insideIds, 'in');
  const outgoing = countDirection(cardId, edges, insideIds, 'out');

  return {
    insideInCount: incoming.inside,
    insideOutCount: outgoing.inside,
    outsideInCount: incoming.outside,
    outsideOutCount: outgoing.outside,
    inCount: incoming.inside + incoming.outside,
    outCount: outgoing.inside + outgoing.outside,
    hasViolation: incoming.violation || outgoing.violation,
  };
}

function toExplorerUnit(card: DependencyCard, prefix: string, edges: readonly DependencyEdge[], insideIds: ReadonlySet<string>): ExplorerUnit {
  return {
    id: card.unit.id,
    card,
    shortName: shortenMatrixName(formatUnitName(card.unit), prefix),
    ...countEdges(card.unit.id, edges, insideIds),
    hasCycle: card.cycle !== undefined,
  };
}

function describeRankKind(index: number, total: number): 'top' | 'middle' | 'bottom' {
  if (index === 0) return 'top';
  if (index === total - 1) return 'bottom';

  return 'middle';
}

function groupLayers(units: readonly ExplorerUnit[]): ExplorerLayer[] {
  const byRank = new Map<number, ExplorerUnit[]>();
  const unlinked: ExplorerUnit[] = [];

  for (const unit of units) {
    if (unit.card.isolated) {
      unlinked.push(unit);
    } else {
      byRank.set(unit.card.rank, [...(byRank.get(unit.card.rank) ?? []), unit]);
    }
  }

  const sortedRanks = [...byRank.entries()].sort(([one], [other]) => one - other);
  const rankedLayers: ExplorerLayer[] = sortedRanks.map(([rank, group], index) => ({
    key: `rank:${rank}`,
    rank,
    kind: describeRankKind(index, sortedRanks.length),
    step: index + 1,
    units: group,
  }));

  return unlinked.length === 0 ? rankedLayers : [...rankedLayers, { key: 'isolated', kind: 'isolated', units: unlinked }];
}

function buildCycles(level: DependencyLevelView, unitsById: ReadonlyMap<string, ExplorerUnit>): ExplorerCycle[] {
  return level.cycles.map((memberIds, index) => {
    const memberSet = new Set(memberIds);
    const members = memberIds
      .flatMap((memberId) => {
        const found = unitsById.get(memberId);

        return found === undefined ? [] : [found];
      })
      .sort((one, other) => one.card.order - other.card.order);
    const edgeCount = level.edges.filter((edge) => memberSet.has(edge.from) && memberSet.has(edge.to)).length;

    return { index, members, edgeCount };
  });
}

function selectDefaultFocus(units: readonly ExplorerUnit[], cycles: readonly ExplorerCycle[]): string | undefined {
  const firstCycleMember = cycles[0]?.members[0];

  if (firstCycleMember !== undefined) {
    return firstCycleMember.id;
  }

  const mostConnected = [...units].sort((one, other) => (other.insideOutCount + other.insideInCount) - (one.insideOutCount + one.insideInCount) || other.outCount - one.outCount || one.card.order - other.card.order)[0];

  return mostConnected?.id ?? units[0]?.id;
}

export function buildDependencyExplorer(level: DependencyLevelView): DependencyExplorer {
  const sortedCards = [...level.cards].sort((one, other) => one.order - other.order);
  const insideIds = new Set(sortedCards.map((card) => card.unit.id));
  const prefix = findCommonPrefix(sortedCards.map((card) => card.unit.name));
  const units = sortedCards.map((card) => toExplorerUnit(card, prefix, level.edges, insideIds));
  const unitsById = new Map(units.map((unit) => [unit.id, unit]));
  const layers = groupLayers(units);
  const cycles = buildCycles(level, unitsById);

  return {
    prefix,
    units,
    unitsById,
    layers,
    cycles,
    cycleUnitCount: units.filter((unit) => unit.hasCycle).length,
    violationUnitCount: units.filter((unit) => unit.hasViolation).length,
    entryCount: units.filter(isEntryUnit).length,
    leafCount: units.filter(isLeafUnit).length,
    defaultFocusId: selectDefaultFocus(units, cycles),
  };
}

function matchUnitFilter(unit: ExplorerUnit, filter: ExplorerFilter): boolean {
  if (filter === 'cycle') return unit.hasCycle;
  if (filter === 'violation') return unit.hasViolation;
  if (filter === 'entry') return isEntryUnit(unit);
  if (filter === 'leaf') return isLeafUnit(unit);

  return true;
}

export function filterExplorerLayers(explorer: DependencyExplorer, filter: ExplorerFilter, query: string): ExplorerLayer[] {
  const needle = query.trim().toLowerCase();

  return explorer.layers.flatMap((layer) => {
    const kept = layer.units.filter((unit) => matchUnitFilter(unit, filter) && (needle === '' || unit.card.unit.name.toLowerCase().includes(needle)));

    return kept.length === 0 ? [] : [{ ...layer, units: kept }];
  });
}

function describeInsideTone(edge: DependencyEdge): ExplorerRelationTone {
  if (edge.violation === true) return 'violation';
  if (edge.in_cycle === true || edge.upward === true) return 'cycle';

  return 'plain';
}

function describeOutsideTone(edge: DependencyEdge, item: BoundaryItem): ExplorerRelationTone {
  if (edge.violation === true) return 'violation';

  const boundaryTone = describeBoundaryTone(item);

  return boundaryTone === 'unit' ? 'outside' : boundaryTone;
}

function compareRelations(one: ExplorerRelation, other: ExplorerRelation): number {
  return RELATION_PRIORITY[one.tone] - RELATION_PRIORITY[other.tone] || other.edge.count - one.edge.count || one.name.localeCompare(other.name);
}

function toInsideRelation(target: ExplorerUnit, edge: DependencyEdge): ExplorerRelation {
  return {
    id: target.id,
    name: target.card.unit.name,
    shortName: target.shortName,
    edge,
    tone: describeInsideTone(edge),
    isInside: true,
    isOpenable: true,
    unit: target.card.unit,
  };
}

function toOutsideRelation(item: BoundaryItem, edge: DependencyEdge): ExplorerRelation {
  const name = describeBoundaryName(item);

  return {
    id: item.id,
    name,
    shortName: shortenMatrixName(name, ''),
    edge,
    tone: describeOutsideTone(edge, item),
    isInside: false,
    isOpenable: isBoundaryOpenable(item),
    unit: item.unit,
    item,
  };
}

function collectRelations(
  focusId: string,
  direction: 'in' | 'out',
  lookup: { level: DependencyLevelView; explorer: DependencyExplorer; boundary: ReadonlyMap<string, BoundaryItem> },
): { inside: ExplorerRelation[]; outside: ExplorerRelation[] } {
  const inside: ExplorerRelation[] = [];
  const outside: ExplorerRelation[] = [];

  for (const edge of lookup.level.edges) {
    const isMatch = direction === 'in' ? edge.to === focusId && edge.from !== focusId : edge.from === focusId && edge.to !== focusId;

    if (!isMatch) continue;

    const peerId = direction === 'in' ? edge.from : edge.to;
    const insideUnit = lookup.explorer.unitsById.get(peerId);
    const outsideItem = lookup.boundary.get(peerId);

    if (insideUnit !== undefined) inside.push(toInsideRelation(insideUnit, edge));
    else if (outsideItem !== undefined) outside.push(toOutsideRelation(outsideItem, edge));
  }

  return { inside: inside.sort(compareRelations), outside: outside.sort(compareRelations) };
}

export function buildExplorerFocus(explorer: DependencyExplorer, level: DependencyLevelView, focusId: string | undefined): ExplorerFocus | undefined {
  const unit = focusId === undefined ? undefined : explorer.unitsById.get(focusId);

  if (unit === undefined) {
    return undefined;
  }

  const boundary = splitDependencyBoundary(level);
  const usedBy = collectRelations(unit.id, 'in', { level, explorer, boundary: new Map(boundary.users.map((item) => [item.id, item])) });
  const uses = collectRelations(unit.id, 'out', { level, explorer, boundary: new Map(boundary.used.map((item) => [item.id, item])) });
  const cycle = unit.card.cycle === undefined ? undefined : explorer.cycles.find((candidate) => candidate.index === unit.card.cycle);

  return { unit, usedByInside: usedBy.inside, usedByOutside: usedBy.outside, usesInside: uses.inside, usesOutside: uses.outside, cycle };
}
