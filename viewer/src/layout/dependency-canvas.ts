import type { DependencyCard, DependencyLevelView } from '../filter/dependency-level';
import type { DependencyEdge, DependencyUnit, ExternalGroup } from '../view-data/architecture';
import { REGION_ORDER, type Region } from '../view-data/regions';

export type DependencyNodeKind = 'unit' | 'outside' | 'external' | 'region' | 'cycle';
export type DependencyTone = 'violation' | 'cycle' | 'external' | 'plain';

export interface PlacedDependencyNode {
  id: string;
  kind: DependencyNodeKind;
  x: number;
  y: number;
  width: number;
  height: number;
  unit?: DependencyUnit;
  external?: ExternalGroup;
  region?: Region;
  cycle?: number;
  cycleSize?: number;
  isolated?: boolean;
  expandable: boolean;
}

export interface PlacedDependencyEdge {
  id: string;
  edge: DependencyEdge;
  tone: DependencyTone;
  path: string;
  quiet: boolean;
  revealed: boolean;
}

export interface DependencyCanvas {
  nodes: PlacedDependencyNode[];
  edges: PlacedDependencyEdge[];
}

type CardNode = Omit<PlacedDependencyNode, 'x' | 'y'>;

interface ColumnLayout {
  region: Region;
  width: number;
  height: number;
  nodes: PlacedDependencyNode[];
}

type Side = 'top' | 'bottom';

interface Point {
  x: number;
  y: number;
}

interface Endpoint {
  key: string;
  node: PlacedDependencyNode;
  side: Side;
  other: PlacedDependencyNode;
  edgeId: string;
}

export const DEPENDENCY_CARD_WIDTH = 232;
export const DEPENDENCY_CARD_HEIGHT = 84;
export const DEPENDENCY_REGION_TOP = 52;
const COLUMN_GAP = 48;
const LINE_GAP = 40;
const BAND_GAP = 112;
const MAX_PER_LINE = 6;
const MIN_BEND = 36;
const PORT_MARGIN = 0.15;
const REGION_PADDING = 32;
const REGION_GAP = 120;
const CYCLE_PADDING = 14;
const CYCLE_TOP = 30;
const ISOLATED_BAND = Number.POSITIVE_INFINITY;
const FRAME_KINDS: ReadonlySet<DependencyNodeKind> = new Set(['region', 'cycle']);

const normalizeCoordinate = (value: number) => Math.round(value * 10) / 10;
const measureCenter = (node: Pick<PlacedDependencyNode, 'x' | 'width'>) => node.x + node.width / 2;
const measureLineWidth = (count: number) => count * DEPENDENCY_CARD_WIDTH + Math.max(0, count - 1) * COLUMN_GAP;
const compareNames = (one: string, other: string) => (one < other ? -1 : Number(one > other));

function createCardNode(card: DependencyCard): CardNode {
  return { id: card.unit.id, kind: 'unit', unit: card.unit, region: card.unit.region, cycle: card.cycle, isolated: card.isolated, expandable: card.expandable, width: DEPENDENCY_CARD_WIDTH, height: DEPENDENCY_CARD_HEIGHT };
}

function createOutsideNode(unit: DependencyUnit): CardNode {
  return { id: unit.id, kind: 'outside', unit, region: unit.region, expandable: unit.kind !== 'class', width: DEPENDENCY_CARD_WIDTH, height: DEPENDENCY_CARD_HEIGHT };
}

function createExternalNode(group: ExternalGroup): CardNode {
  return { id: group.id, kind: 'external', external: group, region: group.kind === 'database' ? 'database' : 'external', expandable: false, width: DEPENDENCY_CARD_WIDTH, height: DEPENDENCY_CARD_HEIGHT };
}

function findOtherEnd(edge: DependencyEdge, nodeId: string): string | undefined {
  if (edge.from === nodeId) {
    return edge.to;
  }

  return edge.to === nodeId ? edge.from : undefined;
}

function measureBarycenter(nodeId: string, placed: ReadonlyMap<string, PlacedDependencyNode>, edges: readonly DependencyEdge[]): number {
  const centers = edges.flatMap((edge) => {
    const otherId = findOtherEnd(edge, nodeId);
    const other = otherId === undefined ? undefined : placed.get(otherId);

    return other === undefined ? [] : [measureCenter(other)];
  });

  return centers.length === 0 ? Number.POSITIVE_INFINITY : centers.reduce((sum, value) => sum + value, 0) / centers.length;
}

function sortSegment(cards: readonly DependencyCard[], placed: ReadonlyMap<string, PlacedDependencyNode>, edges: readonly DependencyEdge[]): DependencyCard[] {
  const centers = new Map(cards.map((card) => [card.unit.id, measureBarycenter(card.unit.id, placed, edges)]));

  return [...cards].sort((one, other) => {
    const oneCenter = centers.get(one.unit.id) ?? Number.POSITIVE_INFINITY;
    const otherCenter = centers.get(other.unit.id) ?? Number.POSITIVE_INFINITY;

    return oneCenter === otherCenter ? compareNames(one.unit.name, other.unit.name) : Math.sign(oneCenter - otherCenter);
  });
}

function splitSegments(cards: readonly DependencyCard[]): DependencyCard[][] {
  const cycleNumbers = [...new Set(cards.flatMap((card) => (card.cycle === undefined ? [] : [card.cycle])))].sort((one, other) => one - other);
  const cycleSegments = cycleNumbers.map((cycle) => cards.filter((card) => card.cycle === cycle));
  const rest = cards.filter((card) => card.cycle === undefined);

  return [...cycleSegments, rest].filter((segment) => segment.length > 0);
}

function splitLines<T>(entries: readonly T[]): T[][] {
  return Array.from({ length: Math.ceil(entries.length / MAX_PER_LINE) }, (_, index) => entries.slice(index * MAX_PER_LINE, (index + 1) * MAX_PER_LINE));
}

function describeBand(card: DependencyCard): number {
  return card.isolated ? ISOLATED_BAND : card.rank;
}

function placeCycleFrame(members: readonly PlacedDependencyNode[], cycle: number): PlacedDependencyNode {
  const left = Math.min(...members.map((node) => node.x)) - CYCLE_PADDING;
  const top = Math.min(...members.map((node) => node.y)) - CYCLE_TOP;
  const right = Math.max(...members.map((node) => node.x + node.width)) + CYCLE_PADDING;
  const bottom = Math.max(...members.map((node) => node.y + node.height)) + CYCLE_PADDING;

  return { id: `frame:cycle:${cycle}`, kind: 'cycle', cycle, cycleSize: members.length, x: left, y: top, width: right - left, height: bottom - top, expandable: false };
}

function placeColumnLines(region: Region, cards: readonly DependencyCard[], edges: readonly DependencyEdge[]): ColumnLayout {
  const bands = [...new Set(cards.map(describeBand))].sort((one, other) => one - other);
  const placed = new Map<string, PlacedDependencyNode>();
  const lines: { cards: DependencyCard[]; top: number }[] = [];
  let top = 0;

  for (const band of bands) {
    const segments = splitSegments(cards.filter((card) => describeBand(card) === band)).map((segment) => sortSegment(segment, placed, edges));

    const segmentLines = segments.flatMap((segment) => splitLines(segment).map((line, index) => ({ line, opensCycle: index === 0 && segment[0]?.cycle !== undefined })));

    for (const { line, opensCycle } of segmentLines) {
      const topOfLine = top + (opensCycle ? CYCLE_TOP : 0);

      lines.push({ cards: line, top: topOfLine });
      line.forEach((card, index) => placed.set(card.unit.id, { ...createCardNode(card), x: index * (DEPENDENCY_CARD_WIDTH + COLUMN_GAP), y: topOfLine }));
      top = topOfLine + DEPENDENCY_CARD_HEIGHT + LINE_GAP;
    }

    top += BAND_GAP - LINE_GAP;
  }

  const width = Math.max(DEPENDENCY_CARD_WIDTH, ...lines.map((line) => measureLineWidth(line.cards.length)));

  return { region, width, height: Math.max(DEPENDENCY_CARD_HEIGHT, top - BAND_GAP), nodes: placeCenteredLines(lines, placed, width) };
}

function placeCenteredLines(lines: readonly { cards: DependencyCard[] }[], placed: ReadonlyMap<string, PlacedDependencyNode>, width: number): PlacedDependencyNode[] {
  return lines.flatMap((line) => {
    const shift = (width - measureLineWidth(line.cards.length)) / 2;

    return line.cards.flatMap((card) => {
      const node = placed.get(card.unit.id);

      return node === undefined ? [] : [{ ...node, x: node.x + shift }];
    });
  });
}

function listCycleFrames(nodes: readonly PlacedDependencyNode[]): PlacedDependencyNode[] {
  const cycleNumbers = [...new Set(nodes.flatMap((node) => (node.cycle === undefined ? [] : [node.cycle])))].sort((one, other) => one - other);

  return cycleNumbers.map((cycle) => placeCycleFrame(nodes.filter((node) => node.cycle === cycle), cycle));
}

function placeRow(cardNodes: readonly CardNode[], top: number, center: number): PlacedDependencyNode[] {
  return splitLines(cardNodes).flatMap((line, lineIndex) => {
    const left = center - measureLineWidth(line.length) / 2;

    return line.map((node, index) => ({ ...node, x: left + index * (DEPENDENCY_CARD_WIDTH + COLUMN_GAP), y: top + lineIndex * (DEPENDENCY_CARD_HEIGHT + LINE_GAP) }));
  });
}

function measureRowHeight(count: number): number {
  const lineCount = Math.ceil(count / MAX_PER_LINE);

  return lineCount === 0 ? 0 : lineCount * DEPENDENCY_CARD_HEIGHT + (lineCount - 1) * LINE_GAP + BAND_GAP;
}

function sortByName(cardNodes: readonly CardNode[]): CardNode[] {
  return [...cardNodes].sort((one, other) => REGION_ORDER.indexOf(one.region ?? 'external') - REGION_ORDER.indexOf(other.region ?? 'external') || compareNames(one.unit?.name ?? one.external?.name ?? one.id, other.unit?.name ?? other.external?.name ?? other.id));
}

function placeColumns(columns: readonly ColumnLayout[], top: number): PlacedDependencyNode[] {
  const frameHeight = Math.max(0, ...columns.map((column) => column.height)) + DEPENDENCY_REGION_TOP + REGION_PADDING;
  let left = 0;

  return columns.flatMap((column) => {
    const frameWidth = column.width + 2 * REGION_PADDING;
    const frame: PlacedDependencyNode = { id: `frame:region:${column.region}`, kind: 'region', region: column.region, x: left, y: top, width: frameWidth, height: frameHeight, expandable: false };
    const cards = column.nodes.map((node) => ({ ...node, x: node.x + left + REGION_PADDING, y: node.y + top + DEPENDENCY_REGION_TOP }));

    left += frameWidth + REGION_GAP;

    return [frame, ...listCycleFrames(cards), ...cards];
  });
}

export function placeDependencyNodes(level: DependencyLevelView): PlacedDependencyNode[] {
  const insideIds = new Set(level.cards.map((card) => card.unit.id));
  const userIds = new Set(level.edges.filter((edge) => insideIds.has(edge.to)).map((edge) => edge.from));
  const users = sortByName(level.outside.filter((unit) => userIds.has(unit.id)).map(createOutsideNode));
  const used = sortByName(level.outside.filter((unit) => !userIds.has(unit.id)).map(createOutsideNode));
  const externals = sortByName(level.externals.map(createExternalNode));
  const regions = REGION_ORDER.filter((region) => level.cards.some((card) => card.unit.region === region));
  const columns = regions.map((region) => placeColumnLines(region, level.cards.filter((card) => card.unit.region === region), level.edges));
  const columnTop = measureRowHeight(users.length);
  const columnNodes = placeColumns(columns, columnTop);
  const columnsRight = Math.max(DEPENDENCY_CARD_WIDTH, ...columnNodes.map((node) => node.x + node.width));
  const columnsBottom = Math.max(columnTop, ...columnNodes.map((node) => node.y + node.height + BAND_GAP));
  const nodes = [
    ...columnNodes,
    ...placeRow(users, 0, columnsRight / 2),
    ...placeRow(used, columnsBottom, columnsRight / 2),
    ...placeRow(externals, columnsBottom + measureRowHeight(used.length), columnsRight / 2),
  ];
  const left = Math.min(0, ...nodes.map((node) => node.x));

  return nodes.map((node) => ({ ...node, x: normalizeCoordinate(node.x - left), y: normalizeCoordinate(node.y) }));
}

function describeTone(edge: DependencyEdge, externalIds: ReadonlySet<string>): DependencyTone {
  if (edge.violation === true) {
    return 'violation';
  }

  if (edge.in_cycle === true) {
    return 'cycle';
  }

  return externalIds.has(edge.to) ? 'external' : 'plain';
}

function selectSides(source: PlacedDependencyNode, target: PlacedDependencyNode): [Side, Side] {
  if (source.y + source.height <= target.y) {
    return ['bottom', 'top'];
  }

  if (target.y + target.height <= source.y) {
    return ['top', 'bottom'];
  }

  return source.x < target.x ? ['top', 'top'] : ['bottom', 'bottom'];
}

function placePorts(endpoints: readonly Endpoint[]): Map<string, Point> {
  const groups = new Map<string, Endpoint[]>();
  const ports = new Map<string, Point>();

  endpoints.forEach((endpoint) => groups.set(`${endpoint.node.id}|${endpoint.side}`, [...(groups.get(`${endpoint.node.id}|${endpoint.side}`) ?? []), endpoint]));

  for (const group of groups.values()) {
    const sorted = [...group].sort((one, other) => measureCenter(one.other) - measureCenter(other.other) || compareNames(one.edgeId, other.edgeId));

    sorted.forEach((endpoint, index) => {
      const share = PORT_MARGIN + ((1 - 2 * PORT_MARGIN) * (index + 1)) / (sorted.length + 1);

      ports.set(endpoint.key, { x: normalizeCoordinate(endpoint.node.x + endpoint.node.width * share), y: endpoint.side === 'top' ? endpoint.node.y : endpoint.node.y + endpoint.node.height });
    });
  }

  return ports;
}

function measureBends(start: Point, end: Point, sides: [Side, Side]): [number, number] {
  if (sides[0] === sides[1]) {
    const lift = MIN_BEND + Math.abs(end.x - start.x) * 0.1;
    const step = sides[0] === 'top' ? -lift : lift;

    return [step, step];
  }

  const bend = Math.max(MIN_BEND, Math.abs(end.y - start.y) / 2);

  return sides[0] === 'bottom' ? [bend, -bend] : [-bend, bend];
}

function formatCurve(start: Point, end: Point, sides: [Side, Side]): string {
  const [startBend, endBend] = measureBends(start, end, sides);

  return `M ${start.x} ${start.y} C ${start.x} ${normalizeCoordinate(start.y + startBend)}, ${end.x} ${normalizeCoordinate(end.y + endBend)}, ${end.x} ${end.y}`;
}

function isShown(edge: DependencyEdge, revealedId: string | undefined): boolean {
  return edge.implied !== true || edge.from === revealedId || edge.to === revealedId;
}

export function placeDependencyEdges(level: DependencyLevelView, nodes: readonly PlacedDependencyNode[], revealedId?: string): PlacedDependencyEdge[] {
  const nodesById = new Map(nodes.filter((node) => !FRAME_KINDS.has(node.kind)).map((node) => [node.id, node]));
  const externalIds = new Set(level.externals.map((group) => group.id));
  const drawn = level.edges.filter((edge) => isShown(edge, revealedId)).flatMap((edge) => {
    const source = nodesById.get(edge.from);
    const target = nodesById.get(edge.to);

    return source === undefined || target === undefined || source === target ? [] : [{ edge, source, target, id: `${edge.from}->${edge.to}`, sides: selectSides(source, target) }];
  });
  const ports = placePorts(drawn.flatMap(({ id, source, target, sides }) => [
    { key: `${id}|from`, node: source, side: sides[0], other: target, edgeId: id },
    { key: `${id}|to`, node: target, side: sides[1], other: source, edgeId: id },
  ]));

  return drawn.map(({ edge, id, sides }) => {
    const start = ports.get(`${id}|from`) as Point;
    const end = ports.get(`${id}|to`) as Point;
    const tone = describeTone(edge, externalIds);

    return { id, edge, tone, path: formatCurve(start, end, sides), quiet: tone === 'cycle', revealed: edge.implied === true };
  });
}

export function placeDependencyCanvas(level: DependencyLevelView, revealedId?: string): DependencyCanvas {
  const nodes = placeDependencyNodes(level);

  return { nodes, edges: placeDependencyEdges(level, nodes, revealedId) };
}
