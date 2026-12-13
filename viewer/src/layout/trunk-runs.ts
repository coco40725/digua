import type { RoutePoint } from './gutter-spread';

const isVertical = (start: RoutePoint, end: RoutePoint) => start.x === end.x;
const isSamePoint = (one: RoutePoint | undefined, other: RoutePoint | undefined) => one !== undefined && other !== undefined && one.x === other.x && one.y === other.y;

function isSameStart(points: readonly RoutePoint[], others: readonly RoutePoint[], index: number): boolean {
  const [start, end] = [points[index], points[index + 1]];
  const [otherStart, otherEnd] = [others[index], others[index + 1]];

  return isSamePoint(start, otherStart) && start !== undefined && end !== undefined && otherEnd !== undefined && isVertical(start, end) === isVertical(start, otherEnd);
}

function countSharedPrefix(routes: readonly (readonly RoutePoint[])[], exits: readonly string[], route: number): number {
  const points = routes[route] ?? [];
  const siblings = routes.filter((_, other) => other !== route && exits[other] === exits[route]);
  const segmentIndexes = points.slice(1).map((_, index) => index);
  const firstApart = segmentIndexes.findIndex((index) => !siblings.some((others) => isSameStart(points, others, index)));

  return firstApart === -1 ? segmentIndexes.length : firstApart;
}

export function classifySegments(routes: readonly (readonly RoutePoint[])[], exits: readonly string[], bundles: readonly string[]): string[][] {
  return routes.map((points, route) => {
    const sharedPrefix = countSharedPrefix(routes, exits, route);

    const lastIndex = points.length - 2;

    return points.slice(1).map((_, index) => (index < sharedPrefix && index < lastIndex ? exits[route] : bundles[route]) ?? String(route));
  });
}
