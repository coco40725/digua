import type { RoutePoint } from './gutter-spread';

export interface TrunkRun {
  start: RoutePoint;
  end: RoutePoint;
  routes: number[];
}

interface LabeledSegment {
  route: number;
  label: string;
  vertical: boolean;
  coordinate: number;
  low: number;
  high: number;
}

const MIN_RUN = 1;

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

function describeSegments(routes: readonly (readonly RoutePoint[])[], labels: readonly (readonly string[])[]): LabeledSegment[] {
  return routes.flatMap((points, route) => points.slice(1).map((end, index) => {
    const start = points[index] as RoutePoint;
    const vertical = isVertical(start, end);
    const [from, to] = vertical ? [start.y, end.y] : [start.x, end.x];

    return { route, label: labels[route]?.[index] ?? String(route), vertical, coordinate: vertical ? start.x : start.y, low: Math.min(from, to), high: Math.max(from, to) };
  }));
}

function toPoint(segment: LabeledSegment, along: number): RoutePoint {
  return segment.vertical ? { x: segment.coordinate, y: along } : { x: along, y: segment.coordinate };
}

function splitLane(lane: readonly LabeledSegment[]): TrunkRun[] {
  const cuts = [...new Set(lane.flatMap((segment) => [segment.low, segment.high]))].sort((one, other) => one - other);
  const first = lane[0] as LabeledSegment;

  return cuts.slice(1).flatMap((high, index) => {
    const low = cuts[index] as number;
    const routes = [...new Set(lane.filter((segment) => segment.low <= low && segment.high >= high).map((segment) => segment.route))].sort((one, other) => one - other);

    return routes.length > 1 && high - low >= MIN_RUN ? [{ start: toPoint(first, low), end: toPoint(first, high), routes }] : [];
  });
}

function mergeRuns(runs: readonly TrunkRun[]): TrunkRun[] {
  return runs.reduce<TrunkRun[]>((joined, run) => {
    const last = joined.at(-1);

    if (last !== undefined && isSamePoint(last.end, run.start) && last.routes.join() === run.routes.join()) {
      joined[joined.length - 1] = { ...last, end: run.end };
    } else {
      joined.push(run);
    }

    return joined;
  }, []);
}

export function listTrunkRuns(routes: readonly (readonly RoutePoint[])[], labels: readonly (readonly string[])[]): TrunkRun[] {
  const lanes = new Map<string, LabeledSegment[]>();

  for (const segment of describeSegments(routes, labels)) {
    const key = `${segment.label}|${segment.vertical}|${segment.coordinate}`;

    lanes.set(key, [...(lanes.get(key) ?? []), segment]);
  }

  return [...lanes.values()].flatMap((lane) => mergeRuns(splitLane(lane)));
}
