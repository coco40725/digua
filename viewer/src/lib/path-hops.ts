import { formatMemberName, resolveCard } from './card-keys';
import type { GraphNode } from './report-model';
import type { ImpactPath, PathHop } from './review-units';

export function listPathHops(path: ImpactPath, nodes: ReadonlyMap<string, GraphNode>, edgeKinds: ReadonlyMap<string, string>): PathHop[] {
  if (path.hops !== undefined) {
    return path.hops;
  }

  return path.symbolIds.map((symbolId, index) => {
    const kind = index === 0 ? 'entry' : (edgeKinds.get(`${path.symbolIds[index - 1] ?? ''}>${symbolId}`) ?? 'calls');
    const name = path.names[index] ?? symbolId;

    if (/^(table|external):/.test(symbolId)) {
      return { target: symbolId, name, kind };
    }

    const node = nodes.get(symbolId);

    return { target: `class:${resolveCard(symbolId, node).key}`, member: formatMemberName(symbolId, node), name, kind };
  });
}
