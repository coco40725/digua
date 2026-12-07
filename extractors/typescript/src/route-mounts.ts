import type { GraphBuffer } from './graph-buffer.ts';

export interface RouteMount {
  id: string;
  ownerId: string | undefined;
  localPath: string;
}

const MAX_REACHED_SYMBOLS = 20000;
const MAX_MOUNT_DEPTH = 8;

export function resolveRouteMounts(mounts: readonly RouteMount[], buffer: GraphBuffer): void {
  const targetsById = groupEdgeTargets(buffer);
  const reachedById = new Map<string, Set<string>>();
  const fullPathById = new Map<string, string>();
  const resolver = { mounts, targetsById, reachedById, fullPathById };

  for (const mount of mounts) {
    const fullPath = computeFullPath(mount, resolver, 0);

    buffer.updateRoute(mount.id, fullPath);
  }
}

interface MountResolver {
  mounts: readonly RouteMount[];
  targetsById: Map<string, string[]>;
  reachedById: Map<string, Set<string>>;
  fullPathById: Map<string, string>;
}

function computeFullPath(mount: RouteMount, resolver: MountResolver, depth: number): string {
  const cached = resolver.fullPathById.get(mount.id);

  if (cached !== undefined) {
    return cached;
  }

  const parentPaths = depth >= MAX_MOUNT_DEPTH ? [] : listParentPaths(mount, resolver, depth);
  const longestParentPath = parentPaths.sort((left, right) => right.length - left.length)[0];
  const fullPath = longestParentPath === undefined ? mount.localPath : joinRoutePaths(removeTrailingWildcard(longestParentPath), mount.localPath);

  resolver.fullPathById.set(mount.id, fullPath);

  return fullPath;
}

function listParentPaths(mount: RouteMount, resolver: MountResolver, depth: number): string[] {
  const ownerId = mount.ownerId;

  if (ownerId === undefined) {
    return [];
  }

  return resolver.mounts
    .filter((candidate) => candidate.ownerId !== ownerId && findReached(candidate.id, resolver).has(ownerId))
    .map((parent) => computeFullPath(parent, resolver, depth + 1));
}

function findReached(startId: string, resolver: MountResolver): Set<string> {
  const cached = resolver.reachedById.get(startId);

  if (cached !== undefined) {
    return cached;
  }

  const reached = new Set<string>([startId]);
  const queue = [startId];

  while (queue.length > 0 && reached.size < MAX_REACHED_SYMBOLS) {
    const nextTargets = (resolver.targetsById.get(queue.shift() as string) ?? []).filter((target) => !reached.has(target));

    for (const target of nextTargets) {
      reached.add(target);
      queue.push(target);
    }
  }

  resolver.reachedById.set(startId, reached);

  return reached;
}

function groupEdgeTargets(buffer: GraphBuffer): Map<string, string[]> {
  const targetsById = new Map<string, string[]>();

  for (const edge of buffer.listEdges()) {
    const targets = targetsById.get(edge.from) ?? [];

    targets.push(edge.to);
    targetsById.set(edge.from, targets);
  }

  return targetsById;
}

function removeTrailingWildcard(routePath: string): string {
  return routePath.replace(/\/?\*$/, '').replace(/\/+$/, '');
}

export function joinRoutePaths(basePath: string, childPath: string): string {
  const trimmedChild = childPath.replace(/^\/+/, '');

  if (trimmedChild.length === 0) {
    return basePath.length === 0 ? '/' : basePath;
  }

  return `${basePath.replace(/\/+$/, '')}/${trimmedChild}`;
}
