import type { CardModel } from './card-model';

export type CardEdge = readonly [source: string, target: string, offChange?: boolean];

export type RevealDirection = 'down' | 'up' | 'both' | 'hidden';

export interface CardReveal {
  key: string;
  direction: RevealDirection;
}

interface RevealRequest {
  cards: ReadonlyMap<string, CardModel>;
  cardEdges: readonly CardEdge[];
  changesOnly?: boolean;
  reveals?: readonly CardReveal[];
}

function listRevealNeighbors(reveal: CardReveal, request: RevealRequest): string[] {
  const downstream = reveal.direction === 'down' || reveal.direction === 'both' ? request.cardEdges.filter(([source, , offChange]) => source === reveal.key && offChange !== true).map(([, target]) => target) : [];
  const upstream = reveal.direction === 'up' || reveal.direction === 'both' ? request.cardEdges.filter(([, target]) => target === reveal.key).map(([source]) => source) : [];

  return [...downstream, ...upstream].filter((neighbor) => neighbor !== reveal.key && request.cards.has(neighbor));
}

export function mapRevealedCards(request: RevealRequest): Map<string, string> {
  const ownerByRevealed = new Map<string, string>();

  if (request.changesOnly !== true) {
    return ownerByRevealed;
  }

  for (const reveal of request.reveals ?? []) {
    listRevealNeighbors(reveal, request).filter((neighbor) => !ownerByRevealed.has(neighbor)).forEach((neighbor) => ownerByRevealed.set(neighbor, reveal.key));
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

export type ReachLookup = (cardKey: string) => ReadonlySet<string>;

export function createReachLookup(cardEdges: readonly CardEdge[]): ReachLookup {
  const reachByCard = new Map<string, Set<string>>();

  return (cardKey) => {
    const known = reachByCard.get(cardKey) ?? walkLinked([cardKey], cardEdges, 0);

    reachByCard.set(cardKey, known);

    return known;
  };
}

export function isOutsideReach(shownSource: string, actualSource: string, findReach: ReachLookup): boolean {
  return shownSource !== actualSource && !findReach(shownSource).has(actualSource);
}
