import { describeDispatchRelation } from './dispatch-edges';

export interface NeighborCard {
  id: string;
  title: string;
  relation?: string;
}

export interface CardNeighbors {
  up: NeighborCard[];
  down: NeighborCard[];
}

function addNeighbor(neighborsByCard: Map<string, CardNeighbors>, cardId: string, side: keyof CardNeighbors, neighbor: NeighborCard): void {
  const neighbors = neighborsByCard.get(cardId) ?? { up: [], down: [] };

  const known = neighbors[side].find((candidate) => candidate.id === neighbor.id);

  if (known === undefined) {
    neighbors[side].push(neighbor);
  } else if (known.relation !== undefined && neighbor.relation === undefined) {
    delete known.relation;
  }

  neighborsByCard.set(cardId, neighbors);
}

type NeighborEdge = readonly [source: string, target: string, offChange?: boolean, kind?: string];

export function mapCardNeighbors(cardEdges: readonly NeighborEdge[], cards: ReadonlyMap<string, { title: string }>): Map<string, CardNeighbors> {
  const neighborsByCard = new Map<string, CardNeighbors>();
  const describe = (id: string, relation: string | undefined): NeighborCard => ({ id, title: cards.get(id)?.title ?? id, ...(relation ? { relation } : {}) });

  for (const [source, target, offChange, kind] of cardEdges) {
    if (!cards.has(source) || !cards.has(target)) {
      continue;
    }

    addNeighbor(neighborsByCard, target, 'up', describe(source, describeDispatchRelation(kind, 'up')));

    if (offChange !== true) {
      addNeighbor(neighborsByCard, source, 'down', describe(target, describeDispatchRelation(kind, 'down')));
    }
  }

  return neighborsByCard;
}
