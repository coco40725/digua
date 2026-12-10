import { readRawPath } from './raw/relations';
import type { CollapseCardData } from './raw/view-data';
import type { ImpactPath } from './review-units';

export interface CollapseLinks {
  order: readonly string[];
  parentsByCard: ReadonlyMap<string, readonly string[]>;
  childrenByCard: ReadonlyMap<string, readonly string[]>;
}

function mergeList(target: Map<string, string[]>, card: string, linked: readonly string[]): void {
  const known = target.get(card) ?? [];

  target.set(card, [...known, ...linked.filter((key, index) => !known.includes(key) && linked.indexOf(key) === index)]);
}

export function mergeCollapseLinks(pathCards: readonly (readonly CollapseCardData[])[]): CollapseLinks {
  const parentsByCard = new Map<string, string[]>();
  const childrenByCard = new Map<string, string[]>();
  const order = new Set<string>();

  for (const entry of pathCards.flat()) {
    order.add(entry.card);
    mergeList(parentsByCard, entry.card, entry.parents);
    mergeList(childrenByCard, entry.card, entry.children);
  }

  return { order: [...order], parentsByCard, childrenByCard };
}

export function listCollapseCards(path: ImpactPath): readonly CollapseCardData[] {
  return readRawPath(path).collapseCards ?? [];
}
