import type { CardModel } from '../view-data/card-model';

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
