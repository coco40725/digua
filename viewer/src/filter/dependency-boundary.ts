import type { DependencyEdge, DependencyUnit, ExternalGroup } from '../view-data/architecture';
import { REGION_ORDER } from '../view-data/regions';
import type { DependencyLevelView } from './dependency-level';

export type BoundaryDirection = 'users' | 'used';

export interface BoundaryItem {
  id: string;
  direction: BoundaryDirection;
  unit?: DependencyUnit;
  external?: ExternalGroup;
  insideIds: string[];
  count: number;
}

export interface BoundaryChip {
  item: BoundaryItem;
  edge: DependencyEdge;
}

export interface DependencyBoundary {
  users: BoundaryItem[];
  used: BoundaryItem[];
  chipsByCard: ReadonlyMap<string, { users: BoundaryChip[]; used: BoundaryChip[] }>;
}

const compareNames = (one: string, other: string) => (one < other ? -1 : Number(one > other));

function compareUnits(one: DependencyUnit, other: DependencyUnit): number {
  return REGION_ORDER.indexOf(one.region) - REGION_ORDER.indexOf(other.region) || compareNames(one.name, other.name);
}

function createItem(direction: BoundaryDirection, outsideId: string, edges: readonly DependencyEdge[], ends: { unit?: DependencyUnit; external?: ExternalGroup }): BoundaryItem {
  const insideIds = edges.map((edge) => (direction === 'users' ? edge.to : edge.from));

  return { id: outsideId, direction, ...ends, insideIds: [...new Set(insideIds)], count: edges.reduce((sum, edge) => sum + edge.count, 0) };
}

function listItems(direction: BoundaryDirection, level: DependencyLevelView, edges: readonly DependencyEdge[]): BoundaryItem[] {
  const findOutsideId = (edge: DependencyEdge) => (direction === 'users' ? edge.from : edge.to);
  const listOutsideEdges = (outsideId: string) => edges.filter((edge) => findOutsideId(edge) === outsideId);
  const outsideIds = new Set(edges.map(findOutsideId));
  const units = level.outside.filter((unit) => outsideIds.has(unit.id)).sort(compareUnits);
  const externals = level.externals.filter((group) => outsideIds.has(group.id));

  return [
    ...units.map((unit) => createItem(direction, unit.id, listOutsideEdges(unit.id), { unit })),
    ...externals.map((external) => createItem(direction, external.id, listOutsideEdges(external.id), { external })),
  ];
}

const formatPairKey = (from: string, to: string) => `${from}->${to}`;

function listCardChips(boundaryItems: readonly BoundaryItem[], edgesByPair: ReadonlyMap<string, DependencyEdge>, cardId: string): BoundaryChip[] {
  return boundaryItems.flatMap((item) => {
    const edge = edgesByPair.get(item.direction === 'users' ? formatPairKey(item.id, cardId) : formatPairKey(cardId, item.id));

    return edge === undefined ? [] : [{ item, edge }];
  });
}

export function isInsideEdge(edge: DependencyEdge, insideIds: ReadonlySet<string>): boolean {
  return insideIds.has(edge.from) && insideIds.has(edge.to);
}

export function splitDependencyBoundary(level: DependencyLevelView): DependencyBoundary {
  const insideIds = new Set(level.cards.map((card) => card.unit.id));
  const userEdges = level.edges.filter((edge) => !insideIds.has(edge.from) && insideIds.has(edge.to));
  const usedEdges = level.edges.filter((edge) => insideIds.has(edge.from) && !insideIds.has(edge.to));
  const users = listItems('users', level, userEdges);
  const used = listItems('used', level, usedEdges);
  const edgesByPair = new Map(level.edges.map((edge) => [formatPairKey(edge.from, edge.to), edge]));
  const chipsByCard = new Map([...insideIds].map((cardId) => [cardId, { users: listCardChips(users, edgesByPair, cardId), used: listCardChips(used, edgesByPair, cardId) }]));

  return { users, used, chipsByCard };
}
