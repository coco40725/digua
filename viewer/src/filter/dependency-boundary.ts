import type { DependencyEdge, DependencyUnit, ExternalGroup } from '../view-data/architecture';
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

export interface BoundaryLink {
  item: BoundaryItem;
  edge: DependencyEdge;
}

interface CardLinks {
  users: BoundaryLink[];
  used: BoundaryLink[];
}

export interface DependencyBoundary {
  users: BoundaryItem[];
  used: BoundaryItem[];
  linksByCard: ReadonlyMap<string, CardLinks>;
}

const describeSortName = (item: BoundaryItem) => (item.unit?.name ?? item.external?.name ?? item.id).toLowerCase();
const compareNames = (one: string, other: string) => (one < other ? -1 : Number(one > other));

function compareItems(one: BoundaryItem, other: BoundaryItem): number {
  return other.insideIds.length - one.insideIds.length || compareNames(describeSortName(one), describeSortName(other)) || compareNames(one.id, other.id);
}

function createItem(direction: BoundaryDirection, outsideId: string, edges: readonly DependencyEdge[], ends: { unit?: DependencyUnit; external?: ExternalGroup }): BoundaryItem {
  const insideIds = edges.map((edge) => (direction === 'users' ? edge.to : edge.from));

  return { id: outsideId, direction, ...ends, insideIds: [...new Set(insideIds)], count: edges.reduce((sum, edge) => sum + edge.count, 0) };
}

function listItems(direction: BoundaryDirection, level: DependencyLevelView, edges: readonly DependencyEdge[]): BoundaryItem[] {
  const findOutsideId = (edge: DependencyEdge) => (direction === 'users' ? edge.from : edge.to);
  const listOutsideEdges = (outsideId: string) => edges.filter((edge) => findOutsideId(edge) === outsideId);
  const outsideIds = new Set(edges.map(findOutsideId));
  const units = level.outside.filter((unit) => outsideIds.has(unit.id));
  const externals = level.externals.filter((group) => outsideIds.has(group.id));

  return [
    ...units.map((unit) => createItem(direction, unit.id, listOutsideEdges(unit.id), { unit })),
    ...externals.map((external) => createItem(direction, external.id, listOutsideEdges(external.id), { external })),
  ].sort(compareItems);
}

const formatPairKey = (from: string, to: string) => `${from}->${to}`;

function listCardLinks(boundaryItems: readonly BoundaryItem[], edgesByPair: ReadonlyMap<string, DependencyEdge>, cardId: string): BoundaryLink[] {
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
  const linksByCard = new Map([...insideIds].map((cardId) => [cardId, { users: listCardLinks(users, edgesByPair, cardId), used: listCardLinks(used, edgesByPair, cardId) }]));

  return { users, used, linksByCard };
}
