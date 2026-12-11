import type { BoundaryDirection, BoundaryItem } from '../filter/dependency-boundary';
import type { CycleLinks, DependencyCard, DependencyLevelView } from '../filter/dependency-level';
import type { CycleBreak, DependencyEdge, DependencyUnit, ExternalGroup } from '../view-data/architecture';
import { REGION_ORDER, type Region } from '../view-data/regions';
import { MATRIX_GAP, buildCycleMatrix, measureMatrixSize, type CycleMatrix } from './cycle-matrix';
import { measureExternalExtraHeight, measureUnitsExtraHeight } from './unit-card-text';

type DependencyNodeKind = 'unit' | 'outside' | 'external' | 'region' | 'cycle' | 'shelf' | 'matrix' | 'strip';
export type DependencyTone = 'violation' | 'external' | 'plain';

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
  cycleLinks?: CycleLinks;
  matrix?: CycleMatrix;
  strip?: { direction: BoundaryDirection; entries: BoundaryItem[] };
  expandable: boolean;
}

export interface PlacedDependencyEdge {
  id: string;
  edge: DependencyEdge;
  tone: DependencyTone;
  points: { x: number; y: number }[];
  path: string;
}

export interface PlacedDependencyTrunk {
  id: string;
  edgeIds: string[];
  count: number;
  path: string;
}

export interface DependencyCanvas {
  nodes: PlacedDependencyNode[];
  edges: PlacedDependencyEdge[];
  trunks: PlacedDependencyTrunk[];
}

type CardNode = Omit<PlacedDependencyNode, 'x' | 'y'>;

export interface ColumnLayout {
  region: Region;
  width: number;
  height: number;
  nodes: PlacedDependencyNode[];
}

export const DEPENDENCY_CARD_WIDTH = 232;
export const DEPENDENCY_CARD_HEIGHT = 84;
export const DEPENDENCY_REGION_TOP = 80;
const DEPENDENCY_CYCLE_TOP = 72;
const COLUMN_GAP = 48;
const LINE_GAP = 40;
const BAND_GAP = 112;
const MAX_PER_LINE = 6;
const REGION_PADDING = 32;
const REGION_GAP = 120;
const CYCLE_PADDING = 14;
const SHELF = { perColumn: 6, gap: 16, padding: 14, top: 40, space: 72 };

const normalizeCoordinate = (value: number) => Math.round(value * 10) / 10;
const measureCenter = (node: Pick<PlacedDependencyNode, 'x' | 'width'>) => node.x + node.width / 2;
const measureLineWidth = (count: number) => count * DEPENDENCY_CARD_WIDTH + Math.max(0, count - 1) * COLUMN_GAP;
const compareNames = (one: string, other: string) => (one < other ? -1 : Number(one > other));

function createCardNode(card: DependencyCard, height: number): CardNode {
  return { id: card.unit.id, kind: 'unit', unit: card.unit, region: card.unit.region, cycle: card.cycle, cycleLinks: card.cycleLinks, expandable: card.expandable, width: DEPENDENCY_CARD_WIDTH, height };
}

function createOutsideNode(unit: DependencyUnit): CardNode {
  return { id: unit.id, kind: 'outside', unit, region: unit.region, expandable: unit.kind !== 'class', width: DEPENDENCY_CARD_WIDTH, height: DEPENDENCY_CARD_HEIGHT };
}

function createExternalNode(group: ExternalGroup): CardNode {
  return { id: group.id, kind: 'external', external: group, region: group.kind === 'database' ? 'database' : 'external', expandable: false, width: DEPENDENCY_CARD_WIDTH, height: DEPENDENCY_CARD_HEIGHT + measureExternalExtraHeight(group) };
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
  if (cards[0]?.cycle !== undefined) {
    return [...cards].sort((one, other) => one.order - other.order);
  }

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

function placeCycleFrame(members: readonly PlacedDependencyNode[], cycle: number): PlacedDependencyNode {
  const left = Math.min(...members.map((node) => node.x)) - CYCLE_PADDING;
  const top = Math.min(...members.map((node) => node.y)) - DEPENDENCY_CYCLE_TOP;
  const right = Math.max(...members.map((node) => node.x + node.width)) + CYCLE_PADDING;
  const bottom = Math.max(...members.map((node) => node.y + node.height)) + CYCLE_PADDING;
  const cycleSize = members.filter((node) => node.kind === 'unit').length;

  return { id: `frame:cycle:${cycle}`, kind: 'cycle', cycle, cycleSize, x: left, y: top, width: right - left, height: bottom - top, expandable: false };
}

interface PlacedBlock {
  nodeIds: string[];
  width: number;
}

interface LineSink {
  cardHeight: number;
  edges: readonly DependencyEdge[];
  cycleBreaks: readonly CycleBreak[];
  placed: Map<string, PlacedDependencyNode>;
  blocks: PlacedBlock[];
}

const CARD_PITCH = DEPENDENCY_CARD_WIDTH + COLUMN_GAP;
const measureLinePitch = (sink: LineSink) => sink.cardHeight + LINE_GAP;

function placeLine(line: readonly DependencyCard[], corner: { left: number; top: number }, sink: LineSink): string[] {
  line.forEach((card, index) => sink.placed.set(card.unit.id, { ...createCardNode(card, sink.cardHeight), x: corner.left + index * CARD_PITCH, y: corner.top }));

  return line.map((card) => card.unit.id);
}

function placePlainSegment(segment: readonly DependencyCard[], top: number, sink: LineSink): number {
  const lines = splitLines(segment);

  lines.forEach((line, index) => sink.blocks.push({ nodeIds: placeLine(line, { left: 0, top: top + index * measureLinePitch(sink) }, sink), width: measureLineWidth(line.length) }));

  return top + lines.length * measureLinePitch(sink);
}

function placeCycleSegment(segment: readonly DependencyCard[], top: number, sink: LineSink): number {
  const cycle = segment[0]?.cycle ?? 0;
  const lines = splitLines(segment);
  const cardsWidth = measureLineWidth(lines[0]?.length ?? 0);
  const cycleBreak = sink.cycleBreaks[cycle];
  const cycleMatrix = buildCycleMatrix(segment.map((card) => card.unit), sink.edges, cycleBreak);
  const size = measureMatrixSize(cycleMatrix);
  const matrixFirst = segment[0]?.unit.region === 'frontend';
  const cardsTop = top + DEPENDENCY_CYCLE_TOP;
  const cardsLeft = matrixFirst ? size.width + MATRIX_GAP : 0;
  const nodeIds = lines.flatMap((line, index) => placeLine(line, { left: cardsLeft, top: cardsTop + index * measureLinePitch(sink) }, sink));
  const matrix: PlacedDependencyNode = { id: `matrix:cycle:${cycle}`, kind: 'matrix', cycle, matrix: cycleMatrix, x: matrixFirst ? 0 : cardsWidth + MATRIX_GAP, y: cardsTop, ...size, expandable: false };

  sink.placed.set(matrix.id, matrix);
  sink.blocks.push({ nodeIds: [...nodeIds, matrix.id], width: cardsWidth + MATRIX_GAP + size.width });

  return Math.max(cardsTop + lines.length * measureLinePitch(sink), cardsTop + size.height + LINE_GAP);
}

function placeRankedLines(region: Region, cards: readonly DependencyCard[], level: Pick<DependencyLevelView, 'edges' | 'cycleBreaks'>, cardHeight: number): ColumnLayout {
  const edges = level.edges;
  const bands = [...new Set(cards.map((card) => card.rank))].sort((one, other) => one - other);
  const sink: LineSink = { cardHeight, edges, cycleBreaks: level.cycleBreaks, placed: new Map(), blocks: [] };
  let top = 0;

  for (const band of bands) {
    const segments = splitSegments(cards.filter((card) => card.rank === band)).map((segment) => sortSegment(segment, sink.placed, edges));

    for (const segment of segments) {
      top = segment[0]?.cycle === undefined ? placePlainSegment(segment, top, sink) : placeCycleSegment(segment, top, sink);
    }

    top += BAND_GAP - LINE_GAP;
  }

  const width = Math.max(DEPENDENCY_CARD_WIDTH, ...sink.blocks.map((block) => block.width));

  return { region, width, height: Math.max(cardHeight, top - BAND_GAP), nodes: placeCenteredBlocks(sink.blocks, sink.placed, width) };
}

function placeShelf(region: Region, shelved: readonly DependencyCard[], cardHeight: number): { width: number; height: number; nodes: PlacedDependencyNode[] } {
  const sorted = [...shelved].sort((one, other) => one.order - other.order);
  const shelfLines = Math.min(SHELF.perColumn, sorted.length);
  const columns = Math.ceil(sorted.length / SHELF.perColumn);
  const width = 2 * SHELF.padding + columns * DEPENDENCY_CARD_WIDTH + (columns - 1) * SHELF.gap;
  const height = SHELF.top + shelfLines * cardHeight + (shelfLines - 1) * SHELF.gap + SHELF.padding;
  const frame: PlacedDependencyNode = { id: `frame:shelf:${region}`, kind: 'shelf', region, x: 0, y: 0, width, height, expandable: false };
  const cards = sorted.map((card, index) => ({ ...createCardNode(card, cardHeight), x: SHELF.padding + Math.floor(index / SHELF.perColumn) * (DEPENDENCY_CARD_WIDTH + SHELF.gap), y: SHELF.top + (index % SHELF.perColumn) * (cardHeight + SHELF.gap) }));

  return { width, height, nodes: [frame, ...cards] };
}

const moveNodes = (nodes: readonly PlacedDependencyNode[], left: number) => nodes.map((node) => ({ ...node, x: node.x + left }));

function addShelf(ranked: ColumnLayout, shelved: readonly DependencyCard[], cardHeight: number): ColumnLayout {
  const shelf = placeShelf(ranked.region, shelved, cardHeight);
  const shelfFirst = ranked.region === 'frontend';
  const rankedLeft = shelfFirst ? shelf.width + SHELF.space : 0;
  const shelfLeft = shelfFirst ? 0 : ranked.width + SHELF.space;

  return { region: ranked.region, width: ranked.width + SHELF.space + shelf.width, height: Math.max(ranked.height, shelf.height), nodes: [...moveNodes(ranked.nodes, rankedLeft), ...moveNodes(shelf.nodes, shelfLeft)] };
}

export function placeColumnLines(region: Region, cards: readonly DependencyCard[], level: Pick<DependencyLevelView, 'edges' | 'cycleBreaks'>, cardHeight = DEPENDENCY_CARD_HEIGHT): ColumnLayout {
  const linked = cards.filter((card) => !card.isolated);
  const shelved = linked.length === 0 ? [] : cards.filter((card) => card.isolated);
  const ranked = placeRankedLines(region, linked.length === 0 ? cards : linked, level, cardHeight);

  return shelved.length === 0 ? ranked : addShelf(ranked, shelved, cardHeight);
}

function placeCenteredBlocks(blocks: readonly PlacedBlock[], placed: ReadonlyMap<string, PlacedDependencyNode>, width: number): PlacedDependencyNode[] {
  return blocks.flatMap((block) => {
    const shift = (width - block.width) / 2;

    return block.nodeIds.flatMap((nodeId) => {
      const node = placed.get(nodeId);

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

export function placeColumns(columns: readonly ColumnLayout[], top: number): PlacedDependencyNode[] {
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

function findHomeRegion(group: ExternalGroup, level: DependencyLevelView): Region | 'shared' {
  const userIds = new Set(level.edges.filter((edge) => edge.to === group.id).map((edge) => edge.from));
  const regions = [...new Set(level.cards.filter((card) => userIds.has(card.unit.id)).map((card) => card.unit.region))];

  return regions.length === 1 ? (regions[0] as Region) : 'shared';
}

function sortExternals(group: readonly CardNode[], placed: ReadonlyMap<string, PlacedDependencyNode>, edges: readonly DependencyEdge[]): CardNode[] {
  const centers = new Map(group.map((node) => [node.id, measureBarycenter(node.id, placed, edges)]));

  return [...group].sort((one, other) => (centers.get(one.id) ?? 0) - (centers.get(other.id) ?? 0) || compareNames(one.external?.name ?? one.id, other.external?.name ?? other.id));
}

function moveRowsApart(externalLines: readonly PlacedDependencyNode[][]): PlacedDependencyNode[] {
  const sorted = [...externalLines].sort((one, other) => (one[0]?.x ?? 0) - (other[0]?.x ?? 0));
  let edge = Number.NEGATIVE_INFINITY;

  return sorted.flatMap((row) => {
    const shift = Math.max(0, edge + COLUMN_GAP - (row[0]?.x ?? 0));

    edge = Math.max(edge, ...row.map((node) => node.x + shift + node.width));

    return row.map((node) => ({ ...node, x: node.x + shift }));
  });
}

function placeExternals(level: DependencyLevelView, columnNodes: readonly PlacedDependencyNode[], top: number): PlacedDependencyNode[] {
  const placed = new Map(columnNodes.map((node) => [node.id, node]));
  const columnsRight = Math.max(DEPENDENCY_CARD_WIDTH, ...columnNodes.map((node) => node.x + node.width));
  const homes = new Map<string, CardNode[]>();

  level.externals.forEach((group) => {
    const home = findHomeRegion(group, level);

    homes.set(home, [...(homes.get(home) ?? []), createExternalNode(group)]);
  });

  const externalLines = [...homes].map(([home, group]) => {
    const frame = placed.get(`frame:region:${home}`);

    const keepMiddleFree = frame !== undefined && group.length % 2 === 1 ? (DEPENDENCY_CARD_WIDTH + COLUMN_GAP) / 2 : 0;

    return placeRow(sortExternals(group, placed, level.edges), top, (frame === undefined ? columnsRight / 2 : measureCenter(frame)) + keepMiddleFree);
  });

  return moveRowsApart(externalLines);
}

export function placeDependencyNodes(level: DependencyLevelView): PlacedDependencyNode[] {
  const insideIds = new Set(level.cards.map((card) => card.unit.id));
  const userIds = new Set(level.edges.filter((edge) => insideIds.has(edge.to)).map((edge) => edge.from));
  const users = sortByName(level.outside.filter((unit) => userIds.has(unit.id)).map(createOutsideNode));
  const used = sortByName(level.outside.filter((unit) => !userIds.has(unit.id)).map(createOutsideNode));
  const regions = REGION_ORDER.filter((region) => level.cards.some((card) => card.unit.region === region));
  const cardHeight = DEPENDENCY_CARD_HEIGHT + measureUnitsExtraHeight(level.cards, false);
  const columns = regions.map((region) => placeColumnLines(region, level.cards.filter((card) => card.unit.region === region), level, cardHeight));
  const columnTop = measureRowHeight(users.length);
  const columnNodes = placeColumns(columns, columnTop);
  const columnsRight = Math.max(DEPENDENCY_CARD_WIDTH, ...columnNodes.map((node) => node.x + node.width));
  const columnsBottom = Math.max(columnTop, ...columnNodes.map((node) => node.y + node.height + BAND_GAP));
  const nodes = [
    ...columnNodes,
    ...placeRow(users, 0, columnsRight / 2),
    ...placeRow(used, columnsBottom, columnsRight / 2),
    ...placeExternals(level, columnNodes, columnsBottom + measureRowHeight(used.length)),
  ];
  const left = Math.min(0, ...nodes.map((node) => node.x));

  return nodes.map((node) => ({ ...node, x: normalizeCoordinate(node.x - left), y: normalizeCoordinate(node.y) }));
}
