import type { CardModel, EdgeModel } from '../view-data/card-model';
import { buildBusRoute } from './row-routes';

export function mergeCardEdges(edges: readonly EdgeModel[], cardsById: ReadonlyMap<string, CardModel>): EdgeModel[] {
  const mergedByKey = new Map<string, EdgeModel>();

  for (const edge of edges) {
    const key = `${edge.source}>${edge.target}|${edge.kind}`;
    const known = mergedByKey.get(key);

    if (known === undefined) {
      const cardEdge: EdgeModel = { ...edge, id: `card:${key}`, sourceHandle: 'out', targetHandle: 'in', routeKey: undefined };

      mergedByKey.set(key, { ...cardEdge, route: edge.cardRoute ?? buildBusRoute(cardEdge, cardsById, edge.trace === 'up' ? 'target' : 'source') });
    } else if (edge.affected === true) {
      mergedByKey.set(key, { ...known, affected: true });
    }
  }

  return [...mergedByKey.values()];
}
