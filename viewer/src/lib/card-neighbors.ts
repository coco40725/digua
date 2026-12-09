export interface NeighborCard {
  id: string;
  title: string;
}

export interface CardNeighbors {
  up: NeighborCard[];
  down: NeighborCard[];
}

function addNeighbor(neighborsByCard: Map<string, CardNeighbors>, cardId: string, side: keyof CardNeighbors, neighbor: NeighborCard): void {
  const neighbors = neighborsByCard.get(cardId) ?? { up: [], down: [] };

  if (!neighbors[side].some((known) => known.id === neighbor.id)) {
    neighbors[side].push(neighbor);
  }

  neighborsByCard.set(cardId, neighbors);
}

type NeighborEdge = readonly [source: string, target: string, offChange?: boolean];

export function mapCardNeighbors(cardEdges: readonly NeighborEdge[], cards: ReadonlyMap<string, { title: string }>): Map<string, CardNeighbors> {
  const neighborsByCard = new Map<string, CardNeighbors>();
  const describe = (id: string): NeighborCard => ({ id, title: cards.get(id)?.title ?? id });

  for (const [source, target, offChange] of cardEdges) {
    if (!cards.has(source) || !cards.has(target)) {
      continue;
    }

    addNeighbor(neighborsByCard, target, 'up', describe(source));

    if (offChange !== true) {
      addNeighbor(neighborsByCard, source, 'down', describe(target));
    }
  }

  return neighborsByCard;
}
