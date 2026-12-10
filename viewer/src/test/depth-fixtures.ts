import type { CardModel } from '../view-data/card-model';
import { mergeCollapseLinks, type CollapseLinks } from '../view-data/collapse-links';

export function createCollapseLinks(chains: readonly (readonly string[])[]): CollapseLinks {
  const pairs = chains.flatMap((chain) => chain.slice(1).map((child, index) => [chain[index] ?? child, child] as const));
  const cards = [...new Set(chains.flat())];

  return mergeCollapseLinks([cards.map((card) => ({
    card,
    parents: pairs.filter(([, child]) => child === card).map(([parent]) => parent),
    children: pairs.filter(([parent]) => parent === card).map(([, child]) => child),
  }))]);
}

export function createTestDepths(cardsById: ReadonlyMap<string, CardModel>, depthsByCard: Readonly<Record<string, number>>): Map<string, number> {
  const counted = [...cardsById.values()].filter((card) => card.kind !== 'page' && ['frontend', 'backend'].includes(card.region));

  return new Map(counted.map((card) => [card.id, depthsByCard[card.id] ?? 0]));
}
