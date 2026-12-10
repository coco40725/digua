import type { Box } from './gutter-grid';

export interface RoutePoint {
  x: number;
  y: number;
}

interface Segment {
  route: number;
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

function describeSegment(points: readonly RoutePoint[], route: number, index: number): Segment {
  const start = points[index] as RoutePoint;
  const end = points[index + 1] as RoutePoint;
  const before = points[index - 1] ?? start;
  const after = points[index + 2] ?? end;
  const vertical = start.x === end.x;
  const [low, high] = vertical ? [Math.min(start.y, end.y), Math.max(start.y, end.y)] : [Math.min(start.x, end.x), Math.max(start.x, end.x)];

  return { route, index, vertical, low, high, coordinate: vertical ? start.x : start.y, fixed: index === 0 || index === points.length - 2, order: vertical ? before.x + after.x : before.y + after.y };
}

function listSegments(routes: readonly (readonly RoutePoint[])[]): Segment[] {
  return routes.flatMap((points, route) => points.slice(1).map((_, index) => describeSegment(points, route, index)));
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

  return clusters.map((cluster) => cluster.members).filter((members) => new Set(members.map((member) => member.route)).size > 1);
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

function measureOffsets(cluster: readonly Segment[], room: number): { sorted: Segment[]; step: number; pivot: number } {
  const sorted = [...cluster].sort((one, other) => one.order - other.order || one.route - other.route);
  const fixedIndex = sorted.findIndex((segment) => segment.fixed);
  const pivot = fixedIndex === -1 ? (sorted.length - 1) / 2 : fixedIndex;
  const reach = Math.max(1, ...sorted.map((_, index) => Math.abs(index - pivot)));

  return { sorted, pivot, step: Math.min(SPREAD_STEP, room / reach) };
}

function isClashing(placed: readonly Segment[], segment: Segment, coordinate: number): boolean {
  return placed.some((other) => other.route !== segment.route && other.vertical === segment.vertical && Math.abs(other.coordinate - coordinate) < MIN_GAP && Math.min(other.high, segment.high) - Math.max(other.low, segment.low) > OVERLAP);
}

function selectOffset(placed: readonly Segment[], segment: Segment, wanted: number, room: number): number {
  const candidates = [wanted, ...[1, 2, 3, 4].flatMap((step) => [wanted + (step * SPREAD_STEP) / 2, wanted - (step * SPREAD_STEP) / 2])].filter((offset) => Math.abs(offset) <= room);

  return candidates.find((offset) => !isClashing(placed, segment, segment.coordinate + offset)) ?? wanted;
}

function placeCluster(cluster: readonly Segment[], room: number, placed: Segment[]): Map<Segment, number> {
  const { sorted, pivot, step } = measureOffsets(cluster, room);
  const offsets = new Map<Segment, number>();

  sorted.forEach((segment, index) => {
    const offset = segment.fixed ? 0 : selectOffset(placed, segment, (index - pivot) * step, room);

    offsets.set(segment, offset);
    placed.push({ ...segment, coordinate: segment.coordinate + offset });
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

function splitLanesOnce(routes: readonly (readonly RoutePoint[])[], boxes: readonly Box[]): RoutePoint[][] {
  const spread = routes.map((points) => [...points]);
  const segments = listSegments(routes);
  const clusters = groupSharedLanes(segments);
  const clustered = new Set(clusters.flat());
  const placed = segments.filter((segment) => !clustered.has(segment));

  for (const cluster of clusters) {
    const offsets = placeCluster(cluster, measureRoom(cluster, boxes), placed);

    offsets.forEach((offset, segment) => moveSegment(spread[segment.route] as RoutePoint[], segment, offset));
  }

  return spread;
}

export function splitSharedLanes(routes: readonly (readonly RoutePoint[])[], boxes: readonly Box[]): RoutePoint[][] {
  return Array.from({ length: SPREAD_ROUNDS }).reduce<RoutePoint[][]>((spread) => splitLanesOnce(spread, boxes), routes.map((points) => [...points]));
}
