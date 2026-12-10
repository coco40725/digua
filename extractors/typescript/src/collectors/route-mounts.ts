import type { SnapshotBuilder } from '../snapshot/snapshot-builder.ts';

export interface RouteMount {
  id: string;
  ownerId: string | undefined;
  localPath: string;
}

const MAX_REACHED_SYMBOLS = 20000;
const MAX_MOUNT_DEPTH = 8;
const MAX_MOUNT_PATHS = 20;

export function resolveRouteMounts(mounts: readonly RouteMount[], builder: SnapshotBuilder): void {
  const resolver: MountResolver = { mounts, targetsById: groupEdgeTargets(builder), reachedById: new Map(), fullPathsById: new Map() };
  const fullPathsByMount = mounts.map((mount) => [mount, computeFullPaths(mount, resolver, 0)] as const);

  for (const [mount, fullPaths] of fullPathsByMount) {
    builder.updateRoute(mount.id, fullPaths[0] ?? mount.localPath);
    fullPaths.slice(1).forEach((fullPath, index) => builder.cloneRoute(mount.id, `${mount.id}@${index + 2}`, fullPath));
  }
}

interface MountResolver {
  mounts: readonly RouteMount[];
  targetsById: Map<string, string[]>;
  reachedById: Map<string, Set<string>>;
  fullPathsById: Map<string, string[]>;
}

function computeFullPaths(mount: RouteMount, resolver: MountResolver, depth: number): string[] {
  const cached = resolver.fullPathsById.get(mount.id);

  if (cached !== undefined) {
    return cached;
  }

  resolver.fullPathsById.set(mount.id, [mount.localPath]);

  const parents = depth >= MAX_MOUNT_DEPTH ? [] : listNearestParents(mount, resolver);
  const parentPaths = parents.flatMap((parent) => computeFullPaths(parent, resolver, depth + 1));
  const fullPaths = parentPaths.length === 0 ? [mount.localPath] : [...new Set(parentPaths.map((parentPath) => joinRoutePaths(removeTrailingWildcard(parentPath), mount.localPath)))].slice(0, MAX_MOUNT_PATHS);

  resolver.fullPathsById.set(mount.id, fullPaths);

  return fullPaths;
}

function listNearestParents(mount: RouteMount, resolver: MountResolver): RouteMount[] {
  const ownerId = mount.ownerId;

  if (ownerId === undefined) {
    return [];
  }

  const candidates = resolver.mounts.filter((candidate) => candidate.ownerId !== ownerId && findReached(candidate.id, resolver).has(ownerId));

  return candidates.filter((parent) => !candidates.some((nested) => isNestedUnder(nested, parent, resolver)));
}

function isNestedUnder(nested: RouteMount, parent: RouteMount, resolver: MountResolver): boolean {
  return nested.ownerId !== undefined && nested.ownerId !== parent.ownerId && findReached(parent.id, resolver).has(nested.ownerId);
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

function groupEdgeTargets(builder: SnapshotBuilder): Map<string, string[]> {
  const targetsById = new Map<string, string[]>();

  for (const edge of builder.listEdges()) {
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
