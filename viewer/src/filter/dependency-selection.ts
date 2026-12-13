import type { DependencyLevelView } from './dependency-level';
import type { TraceDirection } from './edge-trace';
import type { CardNeighbors, NeighborCard } from '../view-data/card-neighbors';
import type { DependencyEdge } from '../view-data/architecture';

function mapTitles(level: DependencyLevelView): Map<string, string> {
  const titles = new Map<string, string>();

  level.cards.forEach((card) => titles.set(card.unit.id, card.unit.name));
  level.outside.forEach((unit) => titles.set(unit.id, unit.name));
  level.externals.forEach((group) => titles.set(group.id, group.name));

  return titles;
}

function addUniqueNeighbor(list: NeighborCard[], id: string, titles: ReadonlyMap<string, string>): void {
  if (!list.some((item) => item.id === id)) {
    list.push({ id, title: titles.get(id) ?? id });
  }
}

export function collectDependencyNeighbors(level: DependencyLevelView, unitId: string): CardNeighbors {
  const titles = mapTitles(level);
  const up: NeighborCard[] = [];
  const down: NeighborCard[] = [];

  for (const edge of level.edges) {
    if (edge.to === unitId && edge.from !== unitId) {
      addUniqueNeighbor(up, edge.from, titles);
    }

    if (edge.from === unitId && edge.to !== unitId) {
      addUniqueNeighbor(down, edge.to, titles);
    }
  }

  return { up, down };
}

function isDirectionMatch(edge: DependencyEdge, nodeId: string, direction: TraceDirection): boolean {
  const isUp = edge.to === nodeId && (direction === 'both' || direction === 'up');
  const isDown = edge.from === nodeId && (direction === 'both' || direction === 'down');

  return isUp || isDown;
}

export function isEdgeMatchedByPins(edge: DependencyEdge, pins: ReadonlyMap<string, TraceDirection>, hoveredId?: string): boolean {
  if (hoveredId !== undefined) {
    return edge.from === hoveredId || edge.to === hoveredId;
  }

  for (const [nodeId, direction] of pins) {
    if (isDirectionMatch(edge, nodeId, direction)) return true;
  }

  return false;
}

export function describePinnedEdgeDirection(edge: DependencyEdge, pins: ReadonlyMap<string, TraceDirection>, hoveredId?: string): 'up' | 'down' | undefined {
  if (hoveredId !== undefined) {
    if (edge.to === hoveredId) return 'up';
    if (edge.from === hoveredId) return 'down';

    return undefined;
  }

  for (const [nodeId, direction] of pins) {
    if (edge.to === nodeId && (direction === 'both' || direction === 'up')) return 'up';
    if (edge.from === nodeId && (direction === 'both' || direction === 'down')) return 'down';
  }

  return undefined;
}

export function filterDependencyLevel(level: DependencyLevelView, hiddenIds: ReadonlySet<string>, pinnedIds?: ReadonlySet<string>): DependencyLevelView {
  if (hiddenIds.size === 0) {
    return level;
  }

  const isKept = (id: string) => pinnedIds?.has(id) === true || !hiddenIds.has(id);
  const cards = level.cards.filter((card) => isKept(card.unit.id));
  const outside = level.outside.filter((unit) => isKept(unit.id));
  const externals = level.externals.filter((group) => isKept(group.id));
  const keptIds = new Set([...cards.map((card) => card.unit.id), ...outside.map((unit) => unit.id), ...externals.map((group) => group.id)]);
  const edges = level.edges.filter((edge) => keptIds.has(edge.from) && keptIds.has(edge.to));
  const cycles = level.cycles.map((cycle) => cycle.filter((id) => keptIds.has(id))).filter((cycle) => cycle.length >= 2);

  return { ...level, cards, outside, externals, edges, cycles };
}
