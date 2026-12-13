import type { DependencyEdge } from './architecture';

function mapCycleAdjacency(edges: readonly DependencyEdge[]): Map<string, string[]> {
  const adjacency = new Map<string, string[]>();

  for (const edge of edges) {
    const next = adjacency.get(edge.from) ?? [];

    next.push(edge.to);
    adjacency.set(edge.from, next);
  }

  return adjacency;
}

function expandLoopFrontier(
  frontier: readonly (readonly string[])[],
  adjacency: ReadonlyMap<string, readonly string[]>,
  visited: Set<string>,
  anchor: string,
): { closed?: string[]; next: string[][] } {
  const next: string[][] = [];

  for (const trail of frontier) {
    for (const target of adjacency.get(trail.at(-1) ?? '') ?? []) {
      if (target === anchor) return { closed: [...trail, anchor], next };
      if (visited.has(target)) continue;

      visited.add(target);
      next.push([...trail, target]);
    }
  }

  return { next };
}

export function findShortestLoop(edges: readonly DependencyEdge[], members: readonly string[], startId: string | undefined): string[] {
  const anchor = startId !== undefined && members.includes(startId) ? startId : members[0];

  if (anchor === undefined) return [];

  const adjacency = mapCycleAdjacency(edges);
  const visited = new Set<string>([anchor]);
  let frontier: string[][] = [[anchor]];

  for (let step = 0; step < members.length && frontier.length > 0; step += 1) {
    const outcome = expandLoopFrontier(frontier, adjacency, visited, anchor);

    if (outcome.closed !== undefined) return outcome.closed;

    frontier = outcome.next;
  }

  return [];
}

export function mapLoopEdgeOrder(loopIds: readonly string[]): Map<string, number> {
  const order = new Map<string, number>();

  for (let index = 0; index + 1 < loopIds.length; index += 1) {
    order.set(`${loopIds[index]}->${loopIds[index + 1]}`, index);
  }

  return order;
}
