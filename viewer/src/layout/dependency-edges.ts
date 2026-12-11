import type { DependencyLevelView } from '../filter/dependency-level';
import type { DependencyEdge } from '../view-data/architecture';
import { placeDependencyNodes, type DependencyCanvas, type DependencyTone, type PlacedDependencyNode, type PlacedDependencyTrunk } from './dependency-canvas';
import { isVerticalSide, listTerminalChoices, measureCenterLine, measureOverlapLine, measureStubLine, measureTerminalSide, selectSides, type TerminalChoice, type TerminalSide } from './dependency-terminals';
import { buildGutterGrid, expandBox, listGridLines, type Box, type GutterGrid } from './gutter-grid';
import { findGutterPath, listPathSegments } from './gutter-search';
import { splitSharedLanes, type RoutePoint } from './gutter-spread';
import { classifySegments, listTrunkRuns } from './trunk-runs';
import { formatRoutePath } from './route-path';

export interface RoutedDependencyEdge {
  id: string;
  edge: DependencyEdge;
  tone: DependencyTone;
  bundle: string;
  exit: string;
  points: RoutePoint[];
}

interface DrawnEdge {
  id: string;
  edge: DependencyEdge;
  source: PlacedDependencyNode;
  target: PlacedDependencyNode;
  ends: [TerminalSide, TerminalSide];
  bundle: string;
  exit: string;
  areas: ReadonlySet<number>;
}

interface RoutingState {
  grid: GutterGrid;
  crowd: Map<number, number>;
  trunks: Map<string, Map<number, number>>;
  goals: Map<string, TerminalChoice>;
  starts: Map<string, TerminalChoice>;
}

const CLEARANCE = 14;
const NEAR_MARGIN = 20;
const END_CROWD = 10;
const REGION_LABEL = { inset: 8, width: 160, height: 44 };
const CYCLE_LABEL = { width: 240, height: 28 };
const LABEL_MARGIN = 4;
const FRAME_KINDS: ReadonlySet<PlacedDependencyNode['kind']> = new Set(['region', 'cycle', 'shelf']);

const toBox = (node: Pick<PlacedDependencyNode, 'x' | 'y' | 'width' | 'height'>): Box => ({ left: node.x, top: node.y, right: node.x + node.width, bottom: node.y + node.height });
const isMatrixPair = (source: PlacedDependencyNode, target: PlacedDependencyNode) => source.kind === 'unit' && target.kind === 'unit' && source.cycle !== undefined && source.cycle === target.cycle;
const measureDistance = (drawn: DrawnEdge) => Math.abs(drawn.source.x - drawn.target.x) + Math.abs(drawn.source.y - drawn.target.y);

function describeTone(edge: DependencyEdge, externalIds: ReadonlySet<string>): DependencyTone {
  if (edge.violation === true) {
    return 'violation';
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

function findAreas(regions: readonly Box[], nodes: readonly PlacedDependencyNode[]): Set<number> {
  return new Set(nodes.flatMap((node) => {
    const index = regions.findIndex((box) => box.left <= node.x && node.x + node.width <= box.right && box.top <= node.y && node.y + node.height <= box.bottom);

    return index === -1 ? [] : [index];
  }));
}

function listEdgeEnds(level: DependencyLevelView, nodes: readonly PlacedDependencyNode[]): { edge: DependencyEdge; id: string; source: PlacedDependencyNode; target: PlacedDependencyNode }[] {
  const nodesById = new Map(nodes.filter((node) => !FRAME_KINDS.has(node.kind)).map((node) => [node.id, node]));

  return level.edges.flatMap((edge) => {
    const source = nodesById.get(edge.from);
    const target = nodesById.get(edge.to);

    return source === undefined || target === undefined || source === target || isMatrixPair(source, target) ? [] : [{ edge, source, target, id: `${edge.from}->${edge.to}` }];
  });
}

function listDrawnEdges(level: DependencyLevelView, nodes: readonly PlacedDependencyNode[], regions: readonly Box[]): DrawnEdge[] {
  const { cards, labels } = listDependencyObstacles(nodes);
  const boxes = [...cards, ...labels];

  return listEdgeEnds(level, nodes).map(({ edge, id, source, target }) => {
    const [sourceSide, targetSide] = selectSides(source, target, cards);
    const ends: [TerminalSide, TerminalSide] = [measureTerminalSide(source, sourceSide, boxes), measureTerminalSide(target, targetSide, boxes)];

    return { edge, source, target, ends, id, bundle: `${target.id}|${targetSide}`, exit: `exit:${source.id}|${sourceSide}`, areas: findAreas(regions, [source, target]) };
  });
}

function listRequiredLines(drawn: readonly DrawnEdge[]): { xs: number[]; ys: number[] } {
  const xs: number[] = [];
  const ys: number[] = [];

  for (const { ends } of drawn) {
    for (const terminal of ends) {
      const [across, along] = isVerticalSide(terminal.side) ? [ys, xs] : [xs, ys];

      across.push(measureStubLine(terminal));
      along.push(measureCenterLine(terminal));
    }

    const overlap = measureOverlapLine(ends[0], ends[1]);

    if (overlap !== undefined) {
      (isVerticalSide(ends[0].side) ? xs : ys).push(overlap);
    }
  }

  return { xs, ys };
}

function buildEdgeGrid(drawn: readonly DrawnEdge[], obstacles: { cards: Box[]; labels: Box[] }, regions: readonly Box[]): GutterGrid {
  const outlines = [...obstacles.cards, ...obstacles.labels, ...regions];
  const lines = listGridLines(outlines, listRequiredLines(drawn));
  const blocked = [...obstacles.cards.map((box) => expandBox(box, CLEARANCE)), ...obstacles.labels.map((box) => expandBox(box, LABEL_MARGIN))];

  return buildGutterGrid(lines, { obstacles: blocked, margins: obstacles.cards.map((box) => expandBox(box, CLEARANCE + NEAR_MARGIN)), areas: regions });
}

function markCrowd(segments: readonly number[], crowd: Map<number, number>, [trunk, exitTrunk]: readonly [Map<number, number>, Map<number, number>]): void {
  const readAxis = (segment: number | undefined) => (segment ?? 0) & 1;
  const firstTurn = segments.findIndex((segment) => readAxis(segment) !== readAxis(segments[0]));
  const lastTurn = segments.length - 1 - [...segments].reverse().findIndex((segment) => readAxis(segment) !== readAxis(segments.at(-1)));

  segments.forEach((segment, index) => {
    const weight = firstTurn === -1 || index < firstTurn || index > lastTurn ? END_CROWD : 1;

    crowd.set(segment, (crowd.get(segment) ?? 0) + weight);
    trunk.set(segment, (trunk.get(segment) ?? 0) + weight);

    if (firstTurn === -1 || index < firstTurn) {
      exitTrunk.set(segment, (exitTrunk.get(segment) ?? 0) + weight);
    }
  });
}

function readGridPoint(grid: GutterGrid, node: number): RoutePoint {
  return { x: grid.xs[Math.floor(node / grid.ys.length)] ?? 0, y: grid.ys[node % grid.ys.length] ?? 0 };
}

function compactRoute(points: readonly RoutePoint[]): RoutePoint[] {
  const distinct = points.filter((point, index) => index === 0 || point.x !== points[index - 1]?.x || point.y !== points[index - 1]?.y);

  return distinct.filter((point, index) => {
    const before = distinct[index - 1];
    const after = distinct[index + 1];

    return before === undefined || after === undefined || !((before.x === point.x && point.x === after.x) || (before.y === point.y && point.y === after.y));
  });
}

function findRoute(state: RoutingState, drawn: DrawnEdge, choices: [TerminalChoice[], TerminalChoice[]], trunk: ReadonlyMap<number, number>): number[] | undefined {
  const [starts, goals] = choices;
  const forbidden = new Set([...starts, ...goals].map((choice) => choice.blocked));
  const ends = { starts: starts.map((choice) => ({ node: choice.gridNode, axis: choice.axis, cost: choice.cost })), goals: new Map(goals.map((choice) => [choice.gridNode, choice.axis])) };

  return findGutterPath(state.grid, ends, { crowd: state.crowd, trunk, areas: drawn.areas, forbidden });
}

function mergeTrunks(trunks: readonly ReadonlyMap<number, number>[]): Map<number, number> {
  const merged = new Map<number, number>();

  trunks.forEach((trunk) => trunk.forEach((weight, segment) => merged.set(segment, (merged.get(segment) ?? 0) + weight)));

  return merged;
}

function rememberEnds(state: RoutingState, drawn: DrawnEdge, ends: { start: TerminalChoice; goal: TerminalChoice; trunks: [Map<number, number>, Map<number, number>]; isStraight: boolean }): void {
  state.trunks.set(drawn.bundle, ends.trunks[0]);
  state.trunks.set(drawn.exit, ends.trunks[1]);
  state.goals.set(drawn.bundle, ends.goal);

  if (!ends.isStraight && !state.starts.has(drawn.exit)) {
    state.starts.set(drawn.exit, ends.start);
  }
}

function routeEdge(state: RoutingState, drawn: DrawnEdge): RoutePoint[] {
  const { grid } = state;
  const starts = [state.starts.get(drawn.exit) ?? listTerminalChoices(grid, drawn.ends[0])].flat();
  const goals = [state.goals.get(drawn.bundle) ?? listTerminalChoices(grid, drawn.ends[1])].flat();
  const trunk = state.trunks.get(drawn.bundle) ?? new Map<number, number>();
  const exitTrunk = state.trunks.get(drawn.exit) ?? new Map<number, number>();
  const nodes = findRoute(state, drawn, [starts, goals], mergeTrunks([trunk, exitTrunk]));
  const start = starts.find((choice) => choice.gridNode === nodes?.[0]);
  const goal = goals.find((choice) => choice.gridNode === nodes?.at(-1));

  if (nodes === undefined || start === undefined || goal === undefined) {
    return [];
  }

  const points = compactRoute([start.port, ...nodes.map((node) => readGridPoint(grid, node)), goal.port]);

  markCrowd(listPathSegments(grid, nodes), state.crowd, [trunk, exitTrunk]);
  rememberEnds(state, drawn, { start, goal, trunks: [trunk, exitTrunk], isStraight: points.length <= 2 });

  return points;
}

function sortRoutingOrder(drawn: readonly DrawnEdge[]): number[] {
  return drawn.map((_, index) => index).sort((one, other) => measureDistance(drawn[one] as DrawnEdge) - measureDistance(drawn[other] as DrawnEdge) || one - other);
}

export function routeDependencyEdges(level: DependencyLevelView, nodes: readonly PlacedDependencyNode[]): RoutedDependencyEdge[] {
  const regions = nodes.filter((node) => node.kind === 'region').map(toBox);
  const drawn = listDrawnEdges(level, nodes, regions);
  const state: RoutingState = { grid: buildEdgeGrid(drawn, listDependencyObstacles(nodes), regions), crowd: new Map(), trunks: new Map(), goals: new Map(), starts: new Map() };
  const externalIds = new Set(level.externals.map((group) => group.id));
  const routes = new Map(sortRoutingOrder(drawn).map((index) => [index, routeEdge(state, drawn[index] as DrawnEdge)]));

  return drawn.map(({ id, edge, bundle, exit }, index) => ({ id, edge, bundle, exit, tone: describeTone(edge, externalIds), points: routes.get(index) ?? [] }));
}

function listTrunks(routed: readonly RoutedDependencyEdge[], spread: readonly RoutePoint[][], labels: readonly string[][]): PlacedDependencyTrunk[] {
  return listTrunkRuns(spread, labels).flatMap(({ start, end, routes }) => {
    const members = routes.map((route) => routed[route] as RoutedDependencyEdge);

    return members.every((member) => member.tone === 'plain') ? [{ id: `trunk:${members.map((member) => member.id).join('+')}:${start.x},${start.y}`, edgeIds: members.map((member) => member.id), count: members.length, path: formatRoutePath([start, end]) }] : [];
  });
}

export function showDependencyEdges(routed: readonly RoutedDependencyEdge[], nodes: readonly PlacedDependencyNode[]): Pick<DependencyCanvas, 'edges' | 'trunks'> {
  const { cards, labels } = listDependencyObstacles(nodes);
  const routes = routed.map(({ points }) => points);
  const segmentLabels = classifySegments(routes, routed.map(({ exit }) => exit), routed.map(({ bundle }) => bundle));
  const spread = splitSharedLanes(routes, [...cards, ...labels], segmentLabels);
  const edges = routed.map(({ id, edge, tone }, index) => {
    const points = spread[index] ?? [];

    return { id, edge, tone, points, path: formatRoutePath(points) };
  });

  return { edges, trunks: listTrunks(routed, spread, segmentLabels) };
}

export function placeDependencyCanvas(level: DependencyLevelView): DependencyCanvas {
  const nodes = placeDependencyNodes(level);

  return { nodes, ...showDependencyEdges(routeDependencyEdges(level, nodes), nodes) };
}
