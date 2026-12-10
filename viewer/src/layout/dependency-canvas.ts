import type { DependencyLevelView } from '../filter/dependency-level';
import type { DependencyEdge, DependencyUnit, ExternalGroup } from '../view-data/architecture';
import { REGION_ORDER, type Region } from '../view-data/regions';

export type DependencyNodeKind = 'unit' | 'outside' | 'external';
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
  cycle?: number;
  expandable: boolean;
}

export interface PlacedDependencyEdge {
  id: string;
  edge: DependencyEdge;
  tone: DependencyTone;
  path: string;
  label: { x: number; y: number };
}

export interface DependencyCanvas {
  nodes: PlacedDependencyNode[];
  edges: PlacedDependencyEdge[];
}

interface NodeDraft {
  node: Omit<PlacedDependencyNode, 'x' | 'y'>;
  band: number;
  region: Region;
  name: string;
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
const COLUMN_GAP = 48;
const LINE_GAP = 40;
const BAND_GAP = 112;
const MAX_PER_LINE = 6;
const MIN_BEND = 36;
const PORT_MARGIN = 0.15;

const normalizeCoordinate = (value: number) => Math.round(value * 10) / 10;
const measureCenter = (node: Pick<PlacedDependencyNode, 'x' | 'width'>) => node.x + node.width / 2;

function createDraft(node: Omit<NodeDraft['node'], 'width' | 'height'>, band: number, region: Region, name: string): NodeDraft {
  return { node: { ...node, width: DEPENDENCY_CARD_WIDTH, height: DEPENDENCY_CARD_HEIGHT }, band, region, name };
}

function listDrafts(level: DependencyLevelView): NodeDraft[] {
  const insideIds = new Set(level.cards.map((card) => card.unit.id));
  const userIds = new Set(level.edges.filter((edge) => insideIds.has(edge.to)).map((edge) => edge.from));
  const lastRank = Math.max(0, ...level.cards.map((card) => card.rank));

  return [
    ...level.cards.map((card) => createDraft({ id: card.unit.id, kind: 'unit', unit: card.unit, cycle: card.cycle, expandable: card.expandable }, card.rank + 1, card.unit.region, card.unit.name)),
    ...level.outside.map((unit) => createDraft({ id: unit.id, kind: 'outside', unit, expandable: unit.kind !== 'class' }, userIds.has(unit.id) ? 0 : lastRank + 2, unit.region, unit.name)),
    ...level.externals.map((group) => createDraft({ id: group.id, kind: 'external', external: group, expandable: false }, lastRank + 3, group.kind === 'database' ? 'database' : 'external', '')),
  ];
}

function measureBarycenter(draft: NodeDraft, placed: ReadonlyMap<string, PlacedDependencyNode>, level: DependencyLevelView): number {
  const neighbors = level.edges.flatMap((edge) => [edge.from === draft.node.id ? edge.to : undefined, edge.to === draft.node.id ? edge.from : undefined]);
  const centers = neighbors.flatMap((id) => {
    const node = id === undefined ? undefined : placed.get(id);

    return node === undefined ? [] : [measureCenter(node)];
  });

  return centers.length === 0 ? Number.POSITIVE_INFINITY : centers.reduce((sum, value) => sum + value, 0) / centers.length;
}

function compareDrafts(one: NodeDraft, other: NodeDraft, centers: ReadonlyMap<string, number>): number {
  const regionStep = REGION_ORDER.indexOf(one.region) - REGION_ORDER.indexOf(other.region);
  const oneCenter = centers.get(one.node.id) ?? Number.POSITIVE_INFINITY;
  const otherCenter = centers.get(other.node.id) ?? Number.POSITIVE_INFINITY;

  if (regionStep !== 0) {
    return regionStep;
  }

  if (oneCenter !== otherCenter) {
    return oneCenter < otherCenter ? -1 : 1;
  }

  return one.name < other.name ? -1 : Number(one.name > other.name);
}

function splitLines(drafts: readonly NodeDraft[]): NodeDraft[][] {
  return Array.from({ length: Math.ceil(drafts.length / MAX_PER_LINE) }, (_, index) => drafts.slice(index * MAX_PER_LINE, (index + 1) * MAX_PER_LINE));
}

function placeLine(line: readonly NodeDraft[], top: number): PlacedDependencyNode[] {
  const width = line.length * DEPENDENCY_CARD_WIDTH + (line.length - 1) * COLUMN_GAP;

  return line.map((draft, index) => ({ ...draft.node, x: index * (DEPENDENCY_CARD_WIDTH + COLUMN_GAP) - width / 2, y: top }));
}

function placeNodes(level: DependencyLevelView): PlacedDependencyNode[] {
  const drafts = listDrafts(level);
  const bands = [...new Set(drafts.map((draft) => draft.band))].sort((one, other) => one - other);
  const placed = new Map<string, PlacedDependencyNode>();
  let top = 0;

  for (const band of bands) {
    const members = drafts.filter((draft) => draft.band === band);
    const centers = new Map(members.map((draft) => [draft.node.id, measureBarycenter(draft, placed, level)]));
    const lines = splitLines([...members].sort((one, other) => compareDrafts(one, other, centers)));

    for (const line of lines) {
      placeLine(line, top).forEach((node) => placed.set(node.id, node));
      top += DEPENDENCY_CARD_HEIGHT + LINE_GAP;
    }

    top += BAND_GAP - LINE_GAP;
  }

  const left = Math.min(0, ...[...placed.values()].map((node) => node.x));

  return [...placed.values()].map((node) => ({ ...node, x: normalizeCoordinate(node.x - left) }));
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
    const sorted = [...group].sort((one, other) => measureCenter(one.other) - measureCenter(other.other) || (one.edgeId < other.edgeId ? -1 : 1));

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

function formatCurve(start: Point, end: Point, sides: [Side, Side]): Pick<PlacedDependencyEdge, 'path' | 'label'> {
  const [startBend, endBend] = measureBends(start, end, sides);
  const first = { x: start.x, y: start.y + startBend };
  const second = { x: end.x, y: end.y + endBend };
  const label = { x: normalizeCoordinate((start.x + 3 * first.x + 3 * second.x + end.x) / 8), y: normalizeCoordinate((start.y + 3 * first.y + 3 * second.y + end.y) / 8) };

  return { path: `M ${start.x} ${start.y} C ${first.x} ${normalizeCoordinate(first.y)}, ${second.x} ${normalizeCoordinate(second.y)}, ${end.x} ${end.y}`, label };
}

export function placeDependencyCanvas(level: DependencyLevelView): DependencyCanvas {
  const nodes = placeNodes(level);
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  const externalIds = new Set(level.externals.map((group) => group.id));
  const drawn = level.edges.flatMap((edge) => {
    const source = nodesById.get(edge.from);
    const target = nodesById.get(edge.to);

    return source === undefined || target === undefined || source === target ? [] : [{ edge, source, target, id: `${edge.from}->${edge.to}`, sides: selectSides(source, target) }];
  });
  const ports = placePorts(drawn.flatMap(({ id, source, target, sides }) => [
    { key: `${id}|from`, node: source, side: sides[0], other: target, edgeId: id },
    { key: `${id}|to`, node: target, side: sides[1], other: source, edgeId: id },
  ]));
  const edges = drawn.map(({ edge, id, sides }) => {
    const start = ports.get(`${id}|from`) as Point;
    const end = ports.get(`${id}|to`) as Point;

    return { id, edge, tone: describeTone(edge, externalIds), ...formatCurve(start, end, sides) };
  });

  return { nodes, edges };
}
