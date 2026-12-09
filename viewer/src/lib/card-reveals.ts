import type { CardModel } from './card-model';

export type CardEdge = readonly [source: string, target: string, offChange?: boolean];

export interface CardPin {
  key: string;
  owner: string;
}

interface RevealRequest {
  cards: ReadonlyMap<string, CardModel>;
  changesOnly?: boolean;
  pins?: readonly CardPin[];
}

export function mapRevealedCards(request: RevealRequest): Map<string, string> {
  const ownerByRevealed = new Map<string, string>();

  if (request.changesOnly !== true) {
    return ownerByRevealed;
  }

  for (const pin of request.pins ?? []) {
    if (request.cards.has(pin.key) && pin.key !== pin.owner && !ownerByRevealed.has(pin.key)) {
      ownerByRevealed.set(pin.key, pin.owner);
    }
  }

  return ownerByRevealed;
}

export function walkLinked(starts: readonly string[], cardEdges: readonly CardEdge[], from: 0 | 1): Set<string> {
  const reached = new Set(starts);
  const queue = [...starts];

  while (queue.length > 0) {
    const current = queue.shift() ?? '';
    const next = cardEdges.filter((edge) => edge[from] === current && !(from === 0 && edge[2] === true)).map((edge) => (from === 0 ? edge[1] : edge[0])).filter((key) => !reached.has(key));

    next.forEach((key) => reached.add(key));
    queue.push(...next);
  }

  return reached;
}
