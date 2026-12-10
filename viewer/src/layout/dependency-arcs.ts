import type { PlacedDependencyNode } from './dependency-canvas';
import type { Box } from './gutter-grid';
import type { RoutePoint } from './gutter-spread';
import { ARC_BASE, ARC_GAP, ARC_IN, ARC_OUT, placeArcLanes, measureArcRoom, type ArcSpan } from './row-arcs';

export interface ArcPair {
  id: string;
  source: PlacedDependencyNode;
  target: PlacedDependencyNode;
}

export interface RowArcs {
  routes: Map<string, RoutePoint[]>;
  zones: Box[];
}

const ZONE_MARGIN = 4;

const normalizeCoordinate = (value: number) => Math.round(value * 10) / 10;

export const isArcPair = (source: PlacedDependencyNode, target: PlacedDependencyNode) => source.kind === 'unit' && target.kind === 'unit' && source.y === target.y && source.region === target.region;

function toSpan(pair: ArcPair): ArcSpan {
  return { id: pair.id, from: normalizeCoordinate(pair.source.x + pair.source.width * ARC_OUT), to: normalizeCoordinate(pair.target.x + pair.target.width * ARC_IN) };
}

function placeRow(pairs: readonly ArcPair[], routes: Map<string, RoutePoint[]>): Box {
  const spans = pairs.map(toSpan);
  const lanes = placeArcLanes(spans);
  const top = pairs[0]?.source.y ?? 0;
  const laneCount = Math.max(1, ...[...lanes.values()].map((lane) => lane + 1));

  spans.forEach((span) => {
    const laneY = normalizeCoordinate(top - ARC_BASE - (lanes.get(span.id) ?? 0) * ARC_GAP);

    routes.set(span.id, [{ x: span.from, y: top }, { x: span.from, y: laneY }, { x: span.to, y: laneY }, { x: span.to, y: top }]);
  });

  const xs = spans.flatMap((span) => [span.from, span.to]);

  return { left: Math.min(...xs) - ZONE_MARGIN, right: Math.max(...xs) + ZONE_MARGIN, top: top - measureArcRoom(laneCount) - ZONE_MARGIN, bottom: top - ARC_BASE + ZONE_MARGIN };
}

export function routeRowArcs(pairs: readonly ArcPair[]): RowArcs {
  const arcLines = new Map<string, ArcPair[]>();
  const routes = new Map<string, RoutePoint[]>();

  pairs.forEach((pair) => {
    const key = `${pair.source.region ?? ''}|${pair.source.y}`;

    arcLines.set(key, [...(arcLines.get(key) ?? []), pair]);
  });

  return { routes, zones: [...arcLines.values()].map((row) => placeRow(row, routes)) };
}

export function isUnderZone(node: PlacedDependencyNode, zones: readonly Box[]): boolean {
  return zones.some((zone) => zone.left < node.x + node.width && node.x < zone.right && zone.bottom <= node.y && node.y - zone.bottom < ARC_BASE);
}
