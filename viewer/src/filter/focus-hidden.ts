import type { CardModel, EdgeModel } from '../view-data/card-model';
import type { CardNeighbors } from '../view-data/card-neighbors';
import type { LayoutGroup, LayoutStructure } from '../view-data/layout-groups';

export type NeighborSide = keyof CardNeighbors;

const SIDES: readonly NeighborSide[] = ['up', 'down'];

export function formatHiddenKey(side: NeighborSide, cardId: string): string {
  return `${side}:${cardId}`;
}

function hasStart(card: CardModel, startIds: ReadonlySet<string>): boolean {
  return startIds.has(card.id) || card.members.some((row) => startIds.has(row.id));
}

function filterGroup(group: LayoutGroup, keptIds: ReadonlySet<string>): LayoutGroup {
  const children = group.children.flatMap((child): (LayoutGroup | string)[] => {
    if (typeof child === 'string') {
      return keptIds.has(child) ? [child] : [];
    }

    const kept = filterGroup(child, keptIds);

    return kept.children.length > 0 ? [kept] : [];
  });

  return { ...group, children };
}

function listSideKeys(neighborsByCard: ReadonlyMap<string, CardNeighbors>, startCardIds: ReadonlySet<string>): Map<string, Set<string>> {
  const keysByCard = new Map<string, Set<string>>();
  const startNeighbors = [...neighborsByCard].filter(([scopeKey]) => startCardIds.has(scopeKey)).map(([, neighbors]) => neighbors);

  for (const neighbors of startNeighbors) {
    SIDES.forEach((side) => neighbors[side].forEach((neighbor) => keysByCard.set(neighbor.id, new Set([...(keysByCard.get(neighbor.id) ?? []), formatHiddenKey(side, neighbor.id)]))));
  }

  return keysByCard;
}

function isCardHidden(card: CardModel, hiddenKeys: ReadonlySet<string>, keysByCard: ReadonlyMap<string, ReadonlySet<string>>): boolean {
  const keys = [...(keysByCard.get(card.id) ?? [])];

  return keys.length > 0 && keys.every((key) => hiddenKeys.has(key));
}

function isEdgeHidden(edge: EdgeModel, hiddenKeys: ReadonlySet<string>, startCardIds: ReadonlySet<string>): boolean {
  const hiddenUpstream = startCardIds.has(edge.target) && hiddenKeys.has(formatHiddenKey('up', edge.source));
  const hiddenDownstream = startCardIds.has(edge.source) && hiddenKeys.has(formatHiddenKey('down', edge.target));

  return hiddenUpstream || hiddenDownstream;
}

export function filterHiddenNeighbors(neighborsByCard: ReadonlyMap<string, CardNeighbors>, hiddenKeys: ReadonlySet<string>): Map<string, CardNeighbors> {
  return new Map([...neighborsByCard].map(([scopeKey, neighbors]) => [scopeKey, {
    up: neighbors.up.filter((neighbor) => !hiddenKeys.has(formatHiddenKey('up', neighbor.id))),
    down: neighbors.down.filter((neighbor) => !hiddenKeys.has(formatHiddenKey('down', neighbor.id))),
  }]));
}

export function removeFocusCards(structure: LayoutStructure, hiddenKeys: ReadonlySet<string>, startIds: ReadonlySet<string>, neighborsByCard: ReadonlyMap<string, CardNeighbors> = new Map()): LayoutStructure {
  if (hiddenKeys.size === 0) {
    return structure;
  }

  const startCardIds = new Set(structure.cards.filter((card) => hasStart(card, startIds)).map((card) => card.id));
  const keysByCard = listSideKeys(neighborsByCard, startCardIds);
  const cards = structure.cards.filter((card) => startCardIds.has(card.id) || !isCardHidden(card, hiddenKeys, keysByCard));
  const keptIds = new Set(cards.map((card) => card.id));
  const groups = structure.groups.map((group) => filterGroup(group, keptIds)).filter((group) => group.children.length > 0);
  const edges = structure.edges.filter((edge) => keptIds.has(edge.source) && keptIds.has(edge.target) && !isEdgeHidden(edge, hiddenKeys, startCardIds));

  return { groups, cards, edges };
}
