import type { Box } from './gutter-grid';

export interface RoutePoint {
  x: number;
  y: number;
}

interface Segment {
  route: number;
  bundle: string;
  index: number;
  vertical: boolean;
  coordinate: number;
  low: number;
  high: number;
  fixed: boolean;
  order: number;
}

const SPREAD_STEP = 6;
const MIN_ROOM = 10;
const OVERLAP = 0.5;
const MIN_GAP = 3;
const SPREAD_ROUNDS = 3;

const normalizeCoordinate = (value: number) => Math.round(value * 10) / 10;

function describeSegment(points: readonly RoutePoint[], route: number, index: number, bundle: string): Segment {
  const start = points[index] as RoutePoint;
  const end = points[index + 1] as RoutePoint;
  const before = points[index - 1] ?? start;
  const after = points[index + 2] ?? end;
  const vertical = start.x === end.x;
  const [low, high] = vertical ? [Math.min(start.y, end.y), Math.max(start.y, end.y)] : [Math.min(start.x, end.x), Math.max(start.x, end.x)];

  return { route, bundle, index, vertical, low, high, coordinate: vertical ? start.x : start.y, fixed: index === points.length - 2, order: vertical ? before.x + after.x : before.y + after.y };
}

function listSegments(routes: readonly (readonly RoutePoint[])[], bundles: readonly (readonly string[])[]): Segment[] {
  return routes.flatMap((points, route) => points.slice(1).map((_, index) => describeSegment(points, route, index, bundles[route]?.[index] ?? String(route))));
}

function splitOverlaps(segments: readonly Segment[]): Segment[][] {
  const sorted = [...segments].sort((one, other) => one.low - other.low);
  const clusters: { members: Segment[]; high: number }[] = [];

  for (const segment of sorted) {
    const open = clusters.at(-1);

    if (open !== undefined && segment.low < open.high - OVERLAP) {
      open.members.push(segment);
      open.high = Math.max(open.high, segment.high);
    } else {
      clusters.push({ members: [segment], high: segment.high });
    }
  }

  return clusters.map((cluster) => cluster.members).filter((members) => new Set(members.map((member) => member.bundle)).size > 1);
}

function groupSharedLanes(segments: readonly Segment[]): Segment[][] {
  const lanes = new Map<string, Segment[]>();

  segments.forEach((segment) => lanes.set(`${segment.vertical}|${segment.coordinate}`, [...(lanes.get(`${segment.vertical}|${segment.coordinate}`) ?? []), segment]));

  return [...lanes.values()].flatMap(splitOverlaps);
}

function measureRoom(cluster: readonly Segment[], boxes: readonly Box[]): number {
  const first = cluster[0] as Segment;
  const low = Math.min(...cluster.map((segment) => segment.low));
  const high = Math.max(...cluster.map((segment) => segment.high));
  const spans = boxes.flatMap((box) => {
    const [along, across] = first.vertical ? [[box.top, box.bottom], [box.left, box.right]] : [[box.left, box.right], [box.top, box.bottom]];

    return (along[0] ?? 0) < high && (along[1] ?? 0) > low ? [across] : [];
  });
  const before = Math.max(Number.NEGATIVE_INFINITY, ...spans.flatMap((span) => ((span[1] ?? 0) <= first.coordinate ? [span[1] ?? 0] : [])));
  const after = Math.min(Number.POSITIVE_INFINITY, ...spans.flatMap((span) => ((span[0] ?? 0) >= first.coordinate ? [span[0] ?? 0] : [])));

  return Math.max(0, Math.min(first.coordinate - before, after - first.coordinate) - MIN_ROOM);
}

function measureOffsets(cluster: readonly Segment[], room: number): { bundles: string[]; step: number; pivot: number } {
  const sorted = [...cluster].sort((one, other) => one.order - other.order || one.route - other.route);
  const bundles = [...new Set(sorted.map((segment) => segment.bundle))];
  const fixedBundle = sorted.find((segment) => segment.fixed)?.bundle;
  const pivot = fixedBundle === undefined ? (bundles.length - 1) / 2 : bundles.indexOf(fixedBundle);
  const reach = Math.max(1, ...bundles.map((_, index) => Math.abs(index - pivot)));

  return { bundles, pivot, step: Math.min(SPREAD_STEP, room / reach) };
}

function isClashing(placed: readonly Segment[], segment: Segment, coordinate: number): boolean {
  return placed.some((other) => other.bundle !== segment.bundle && other.vertical === segment.vertical && Math.abs(other.coordinate - coordinate) < MIN_GAP && Math.min(other.high, segment.high) - Math.max(other.low, segment.low) > OVERLAP);
}

function selectOffset(placed: readonly Segment[], members: readonly Segment[], wanted: number, room: number): number {
  const candidates = [wanted, ...[1, 2, 3, 4].flatMap((step) => [wanted + (step * SPREAD_STEP) / 2, wanted - (step * SPREAD_STEP) / 2])].filter((offset) => Math.abs(offset) <= room);

  return candidates.find((offset) => members.every((segment) => !isClashing(placed, segment, segment.coordinate + offset))) ?? wanted;
}

function placeCluster(cluster: readonly Segment[], room: number, placed: Segment[]): Map<Segment, number> {
  const { bundles, pivot, step } = measureOffsets(cluster, room);
  const offsets = new Map<Segment, number>();

  bundles.forEach((bundle, index) => {
    const members = cluster.filter((segment) => segment.bundle === bundle);
    const offset = members.some((segment) => segment.fixed) ? 0 : selectOffset(placed, members, (index - pivot) * step, room);

    members.forEach((segment) => {
      offsets.set(segment, offset);
      placed.push({ ...segment, coordinate: segment.coordinate + offset });
    });
  });

  return offsets;
}

function moveSegment(points: RoutePoint[], segment: Segment, offset: number): void {
  const axis = segment.vertical ? 'x' : 'y';

  for (const index of [segment.index, segment.index + 1]) {
    const point = points[index] as RoutePoint;

    points[index] = { ...point, [axis]: normalizeCoordinate(point[axis] + offset) };
  }
}

function splitLanesOnce(routes: readonly (readonly RoutePoint[])[], boxes: readonly Box[], bundles: readonly (readonly string[])[]): RoutePoint[][] {
  const spread = routes.map((points) => [...points]);
  const segments = listSegments(routes, bundles);
  const clusters = groupSharedLanes(segments);
  const clustered = new Set(clusters.flat());
  const placed = segments.filter((segment) => !clustered.has(segment));

  for (const cluster of clusters) {
    const offsets = placeCluster(cluster, measureRoom(cluster, boxes), placed);

    offsets.forEach((offset, segment) => moveSegment(spread[segment.route] as RoutePoint[], segment, offset));
  }

  return spread;
}

export function splitSharedLanes(routes: readonly (readonly RoutePoint[])[], boxes: readonly Box[], bundles: readonly (readonly string[])[] = []): RoutePoint[][] {
  return Array.from({ length: SPREAD_ROUNDS }).reduce<RoutePoint[][]>((spread) => splitLanesOnce(spread, boxes, bundles), routes.map((points) => [...points]));
}
