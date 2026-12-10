import type { CardModel } from '../lib/card-model';
import type { CardEdge } from '../lib/review-depth';

export function measureTestDepths(cardsById: ReadonlyMap<string, CardModel>, cardEdges: readonly CardEdge[]): Map<string, number> {
  const isCounted = (key: string) => cardsById.get(key)?.kind !== 'page' && ['frontend', 'backend'].includes(cardsById.get(key)?.region ?? '');
  const linked = cardEdges.filter(([parent, child]) => isCounted(child) && cardsById.get(parent)?.region === cardsById.get(child)?.region);
  const depths = new Map<string, number>();
  const walkFrom = (starts: readonly string[]) => {
    const queue = [...starts];

    starts.forEach((start) => depths.set(start, 0));

    while (queue.length > 0) {
      const current = queue.shift() ?? '';

      for (const [, child] of linked.filter(([parent]) => parent === current)) {
        if (!depths.has(child)) {
          depths.set(child, (depths.get(current) ?? 0) + 1);
          queue.push(child);
        }
      }
    }
  };

  walkFrom([...cardsById.keys()].filter((key) => isCounted(key) && !linked.some(([parent, child]) => child === key && isCounted(parent))));
  walkFrom([...cardsById.keys()].filter((key) => isCounted(key) && !depths.has(key)));

  return depths;
}
