import type { DependencyLevelView } from '../filter/dependency-level';
import type { DependencyEdge } from '../view-data/architecture';
import { placeDependencyNodes, type DependencyCanvas, type DependencyTone, type PlacedDependencyEdge, type PlacedDependencyNode } from './dependency-canvas';
import { buildGutterGrid, expandBox, listGridLines, locateGridNode, type Box, type GutterGrid } from './gutter-grid';
import { listPathSegments, findGutterPath } from './gutter-search';
import { splitSharedLanes, type RoutePoint } from './gutter-spread';
import { formatRoutePath } from './route-path';

export interface RoutedDependencyEdge {
  id: string;
  edge: DependencyEdge;
  tone: DependencyTone;
  points: RoutePoint[];
}

type Side = 'top' | 'bottom';

interface Endpoint {
  key: string;
  node: PlacedDependencyNode;
  side: Side;
  other: PlacedDependencyNode;
}

interface DrawnEdge {
  id: string;
  edge: DependencyEdge;
  source: PlacedDependencyNode;
  target: PlacedDependencyNode;
  side: Side;
}

interface Terminal {
  port: RoutePoint;
  stub: RoutePoint;
  side: Side;
}

interface RoutePlan {
  ends: [Terminal, Terminal];
  areas: ReadonlySet<number>;
}

const CLEARANCE = 14;
const MIN_STUB = CLEARANCE + 2;
const MAX_STUB = 24;
const NEAR_MARGIN = 20;
const END_CROWD = 10;
const PORT_MARGIN = 0.15;
const PORT_STAGGER = 5;
const REGION_LABEL = { inset: 8, width: 160, height: 44 };
const CYCLE_LABEL = { width: 240, height: 28 };
const LABEL_MARGIN = 4;
const FRAME_KINDS: ReadonlySet<PlacedDependencyNode['kind']> = new Set(['region', 'cycle']);

const normalizeCoordinate = (value: number) => Math.round(value * 10) / 10;
const measureCenter = (node: PlacedDependencyNode) => node.x + node.width / 2;
const compareNames = (one: string, other: string) => (one < other ? -1 : Number(one > other));
const toBox = (node: Pick<PlacedDependencyNode, 'x' | 'y' | 'width' | 'height'>): Box => ({ left: node.x, top: node.y, right: node.x + node.width, bottom: node.y + node.height });

function describeTone(edge: DependencyEdge, externalIds: ReadonlySet<string>): DependencyTone {
  if (edge.violation === true) {
    return 'violation';
  }

  if (edge.in_cycle === true) {
    return 'cycle';
  }

  return externalIds.has(edge.to) ? 'external' : 'plain';
}

function measureLabel(frame: PlacedDependencyNode): Box {
  const label = frame.kind === 'region' ? REGION_LABEL : { ...CYCLE_LABEL, inset: 0 };

  return { left: frame.x + label.inset, top: frame.y, right: frame.x + Math.min(frame.width - label.inset, label.inset + label.width), bottom: frame.y + label.height };
}

export function listDependencyObstacles(nodes: readonly PlacedDependencyNode[]): { cards: Box[]; labels: Box[] } {
  return { cards: nodes.filter((node) => !FRAME_KINDS.has(node.kind)).map(toBox), labels: nodes.filter((node) => FRAME_KINDS.has(node.kind)).map(measureLabel) };
}

const selectSourceSide = (source: PlacedDependencyNode, target: PlacedDependencyNode): Side => (target.y >= source.y + source.height ? 'bottom' : 'top');

function placePorts(endpoints: readonly Endpoint[]): Map<string, RoutePoint> {
  const groups = new Map<string, Endpoint[]>();
  const ports = new Map<string, RoutePoint>();

  endpoints.forEach((endpoint) => groups.set(`${endpoint.node.id}|${endpoint.side}`, [...(groups.get(`${endpoint.node.id}|${endpoint.side}`) ?? []), endpoint]));

  for (const group of groups.values()) {
    const sorted = [...group].sort((one, other) => measureCenter(one.other) - measureCenter(other.other) || compareNames(one.key, other.key));

    sorted.forEach((endpoint, index) => {
      const share = PORT_MARGIN + ((1 - 2 * PORT_MARGIN) * (index + 1)) / (sorted.length + 1);

      const stagger = endpoint.side === 'top' ? 0 : PORT_STAGGER;

      ports.set(endpoint.key, { x: normalizeCoordinate(endpoint.node.x + endpoint.node.width * share + stagger), y: endpoint.side === 'top' ? endpoint.node.y : endpoint.node.y + endpoint.node.height });
    });
  }

  return ports;
}

function measureStub(port: RoutePoint, side: Side, boxes: readonly Box[]): number {
  const facing = boxes.filter((box) => box.left - CLEARANCE < port.x && port.x < box.right + CLEARANCE);
  const gaps = facing.flatMap((box) => {
    const gap = side === 'top' ? port.y - box.bottom : box.top - port.y;

    return gap > 0 ? [gap] : [];
  });

  return Math.min(MAX_STUB, Math.max(MIN_STUB, Math.min(Number.POSITIVE_INFINITY, ...gaps) / 2));
}

function placeTerminal(port: RoutePoint, side: Side, boxes: readonly Box[]): Terminal {
  const stub = measureStub(port, side, boxes);

  return { port, side, stub: { x: port.x, y: normalizeCoordinate(side === 'top' ? port.y - stub : port.y + stub) } };
}

function compactRoute(points: readonly RoutePoint[]): RoutePoint[] {
  const distinct = points.filter((point, index) => index === 0 || point.x !== points[index - 1]?.x || point.y !== points[index - 1]?.y);

  return distinct.filter((point, index) => {
    const before = distinct[index - 1];
    const after = distinct[index + 1];

    return before === undefined || after === undefined || !((before.x === point.x && point.x === after.x) || (before.y === point.y && point.y === after.y));
  });
}

function readGridPoint(grid: GutterGrid, node: number): RoutePoint {
  return { x: grid.xs[Math.floor(node / grid.ys.length)] ?? 0, y: grid.ys[node % grid.ys.length] ?? 0 };
}

function markCrowd(segments: readonly number[], crowd: Map<number, number>): void {
  const readAxis = (segment: number | undefined) => (segment ?? 0) & 1;
  const firstTurn = segments.findIndex((segment) => readAxis(segment) !== readAxis(segments[0]));
  const lastTurn = segments.length - 1 - [...segments].reverse().findIndex((segment) => readAxis(segment) !== readAxis(segments.at(-1)));

  segments.forEach((segment, index) => {
    const isEnd = firstTurn === -1 || index < firstTurn || index > lastTurn;

    crowd.set(segment, (crowd.get(segment) ?? 0) + (isEnd ? END_CROWD : 1));
  });
}

const findCardSideSegment = (node: number, side: Side) => (side === 'top' ? node * 2 + 1 : (node - 1) * 2 + 1);

function routeTerminals(grid: GutterGrid, plan: RoutePlan, crowd: Map<number, number>): RoutePoint[] {
  const [start, end] = plan.ends;
  const ends: [number, number] = [locateGridNode(grid, start.stub.x, start.stub.y), locateGridNode(grid, end.stub.x, end.stub.y)];
  const forbidden = new Set([findCardSideSegment(ends[0], start.side), findCardSideSegment(ends[1], end.side)]);
  const nodes = findGutterPath(grid, ends, { crowd, areas: plan.areas, forbidden });

  markCrowd(listPathSegments(grid, nodes ?? []), crowd);

  const middle = nodes === undefined ? [start.stub, end.stub] : nodes.map((node) => readGridPoint(grid, node));

  return compactRoute([start.port, ...middle, end.port]);
}

const describeRoutingOrder = (edge: DependencyEdge) => Number(edge.in_cycle === true) + 2 * Number(edge.implied === true);

function listDrawnEdges(level: DependencyLevelView, nodes: readonly PlacedDependencyNode[]): DrawnEdge[] {
  const nodesById = new Map(nodes.filter((node) => !FRAME_KINDS.has(node.kind)).map((node) => [node.id, node]));
  const drawn = level.edges.flatMap((edge) => {
    const source = nodesById.get(edge.from);
    const target = nodesById.get(edge.to);

    return source === undefined || target === undefined || source === target ? [] : [{ edge, source, target, id: `${edge.from}->${edge.to}`, side: selectSourceSide(source, target) }];
  });

  return drawn;
}

function sortRoutingOrder(drawn: readonly DrawnEdge[]): number[] {
  return drawn.map((_, index) => index).sort((one, other) => describeRoutingOrder((drawn[one] as DrawnEdge).edge) - describeRoutingOrder((drawn[other] as DrawnEdge).edge) || one - other);
}

function findAreas(regions: readonly Box[], nodes: readonly PlacedDependencyNode[]): Set<number> {
  return new Set(nodes.flatMap((node) => {
    const index = regions.findIndex((box) => box.left <= node.x && node.x + node.width <= box.right && box.top <= node.y && node.y + node.height <= box.bottom);

    return index === -1 ? [] : [index];
  }));
}

function buildRoutePlans(drawn: readonly DrawnEdge[], boxes: readonly Box[], regions: readonly Box[]): RoutePlan[] {
  const ports = placePorts(drawn.flatMap(({ id, source, target, side }) => [{ key: `${id}|from`, node: source, side, other: target }, { key: `${id}|to`, node: target, side: 'top' as const, other: source }]));

  return drawn.map(({ id, side, source, target }) => ({
    ends: [placeTerminal(ports.get(`${id}|from`) as RoutePoint, side, boxes), placeTerminal(ports.get(`${id}|to`) as RoutePoint, 'top', boxes)],
    areas: findAreas(regions, [source, target]),
  }));
}

function buildEdgeGrid(plans: readonly RoutePlan[], obstacles: { cards: Box[]; labels: Box[] }, regions: readonly Box[]): GutterGrid {
  const terminals = plans.flatMap((plan) => plan.ends);
  const outlines = [...obstacles.cards, ...obstacles.labels, ...regions];
  const lines = listGridLines(outlines, { xs: terminals.map((terminal) => terminal.port.x), ys: terminals.map((terminal) => terminal.stub.y) });

  const blocked = [...obstacles.cards.map((box) => expandBox(box, CLEARANCE)), ...obstacles.labels.map((box) => expandBox(box, LABEL_MARGIN))];

  return buildGutterGrid(lines, { obstacles: blocked, margins: obstacles.cards.map((box) => expandBox(box, CLEARANCE + NEAR_MARGIN)), areas: regions });
}

export function routeDependencyEdges(level: DependencyLevelView, nodes: readonly PlacedDependencyNode[]): RoutedDependencyEdge[] {
  const drawn = listDrawnEdges(level, nodes);
  const obstacles = listDependencyObstacles(nodes);
  const regions = nodes.filter((node) => node.kind === 'region').map(toBox);
  const plans = buildRoutePlans(drawn, [...obstacles.cards, ...obstacles.labels], regions);
  const grid = buildEdgeGrid(plans, obstacles, regions);
  const crowd = new Map<number, number>();
  const externalIds = new Set(level.externals.map((group) => group.id));

  const routes = new Map(sortRoutingOrder(drawn).map((index) => [index, routeTerminals(grid, plans[index] as RoutePlan, crowd)]));

  return drawn.map(({ id, edge }, index) => ({ id, edge, tone: describeTone(edge, externalIds), points: routes.get(index) ?? [] }));
}

const isShown = (edge: DependencyEdge, revealedId: string | undefined) => edge.implied !== true || edge.from === revealedId || edge.to === revealedId;

export function showDependencyEdges(routed: readonly RoutedDependencyEdge[], nodes: readonly PlacedDependencyNode[], revealedId?: string): PlacedDependencyEdge[] {
  const shown = routed.filter(({ edge }) => isShown(edge, revealedId));
  const { cards, labels } = listDependencyObstacles(nodes);
  const spread = splitSharedLanes(shown.map(({ points }) => points), [...cards, ...labels]);

  return shown.map(({ id, edge, tone }, index) => {
    const points = spread[index] ?? [];

    return { id, edge, tone, points, path: formatRoutePath(points), quiet: tone === 'cycle', revealed: edge.implied === true };
  });
}

export function placeDependencyEdges(level: DependencyLevelView, nodes: readonly PlacedDependencyNode[], revealedId?: string): PlacedDependencyEdge[] {
  return showDependencyEdges(routeDependencyEdges(level, nodes), nodes, revealedId);
}

export function placeDependencyCanvas(level: DependencyLevelView, revealedId?: string): DependencyCanvas {
  const nodes = placeDependencyNodes(level);

  return { nodes, edges: placeDependencyEdges(level, nodes, revealedId) };
}
