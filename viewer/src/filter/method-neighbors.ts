import type { EdgeModel } from '../view-data/card-model';

export function listMethodNeighbors(edges: readonly EdgeModel[], startIds: ReadonlySet<string>): Set<string> {
  const methodStarts = [...startIds].filter((startId) => startId.includes('#'));
  const incoming = new Set(methodStarts.map((startId) => `in:${startId}`));
  const outgoing = new Set(methodStarts.map((startId) => `out:${startId}`));

  return new Set(edges.flatMap((edge) => [
    ...(edge.targetHandle !== undefined && incoming.has(edge.targetHandle) ? [edge.source] : []),
    ...(edge.sourceHandle !== undefined && outgoing.has(edge.sourceHandle) ? [edge.target] : []),
  ]));
}
