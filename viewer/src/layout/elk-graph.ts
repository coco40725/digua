import { measureRowCenter, type CardModel, type EdgeModel } from '../view-data/card-model';
import { measureTextWidth, readCardWidth } from './card-width';
import type { LayoutGroup } from '../view-data/layout-groups';
import { TABLE_LAYOUT_EDGE_ID } from './table-edges';

interface ElkPortJson {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  layoutOptions: Record<string, string>;
}

export interface ElkNodeJson {
  id: string;
  width?: number;
  height?: number;
  x?: number;
  y?: number;
  layoutOptions?: Record<string, string>;
  children?: ElkNodeJson[];
  ports?: ElkPortJson[];
  edges?: ElkEdgeJson[];
}

interface ElkEdgeJson {
  id: string;
  sources: string[];
  targets: string[];
  sections?: { startPoint: { x: number; y: number }; endPoint: { x: number; y: number }; bendPoints?: { x: number; y: number }[] }[];
}

const ROOT_OPTIONS: Record<string, string> = {
  'elk.algorithm': 'layered',
  'elk.direction': 'RIGHT',
  'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
  'elk.edgeRouting': 'ORTHOGONAL',
  'elk.spacing.nodeNode': '56',
  'elk.layered.spacing.nodeNodeBetweenLayers': '120',
  'elk.spacing.edgeNode': '32',
  'elk.spacing.edgeEdge': '16',
  'elk.layered.spacing.edgeNodeBetweenLayers': '40',
  'elk.spacing.componentComponent': '80',
  'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
  'elk.layered.thoroughness': '1',
  'elk.layered.mergeEdges': 'true',
  'elk.json.shapeCoords': 'ROOT',
  'elk.json.edgeCoords': 'ROOT',
};

const GROUP_PADDING: Record<number, string> = {
  0: '[top=64,left=40,bottom=40,right=40]',
  1: '[top=64,left=36,bottom=36,right=36]',
  2: '[top=56,left=32,bottom=32,right=32]',
};

const TOP_GROUP_SIZE: Record<string, string> = { 'elk.nodeSize.constraints': 'MINIMUM_SIZE', 'elk.nodeSize.minimum': '(260, 110)' };
const HEADING = { margins: 16 + 12, icon: 15, gap: 8, weight: 1.06, captionSize: 13, button: 28 };
const HEADING_SIZE: Record<number, number> = { 1: 16, 2: 14 };

export function measureGroupHeadingWidth(group: Pick<LayoutGroup, 'label' | 'level' | 'caption' | 'anchorId' | 'depthKey' | 'toggleKey'>): number {
  const size = group.anchorId === undefined ? (HEADING_SIZE[Math.min(group.level, 2)] ?? 14) : 14;
  const label = measureTextWidth(group.label, size, 'ui') * HEADING.weight;
  const caption = group.caption === undefined ? 0 : HEADING.gap + measureTextWidth(group.caption, HEADING.captionSize, 'ui');
  const buttons = [group.depthKey !== undefined && group.anchorId !== undefined, group.toggleKey !== undefined].filter(Boolean).length * (HEADING.gap + HEADING.button);

  return Math.ceil(HEADING.margins + HEADING.icon + HEADING.gap + label + caption + buttons);
}

function describeGroupSize(group: LayoutGroup): Record<string, string> {
  if (group.level === 0) {
    return TOP_GROUP_SIZE;
  }

  return { 'elk.nodeSize.constraints': 'MINIMUM_SIZE', 'elk.nodeSize.minimum': `(${measureGroupHeadingWidth(group)}, 110)` };
}

export function formatPortId(cardId: string, rowId: string): string {
  return `${cardId}|in:${rowId}`;
}

function buildRowPorts(card: CardModel): ElkPortJson[] {
  if (card.kind !== 'database') {
    return [];
  }

  return card.members.map((row, index) => ({
    id: formatPortId(card.id, row.id), x: 0, y: measureRowCenter(index), width: 1, height: 1, layoutOptions: { 'elk.port.side': 'WEST' },
  }));
}

function buildCardNode(card: CardModel): ElkNodeJson {
  const ports = buildRowPorts(card);

  return { id: card.id, width: readCardWidth(card), height: card.height, ports, layoutOptions: ports.length > 0 ? { 'elk.portConstraints': 'FIXED_POS' } : {} };
}

function buildGroupNode(group: LayoutGroup, cardsById: ReadonlyMap<string, CardModel>): ElkNodeJson {
  const children = group.children.flatMap((child) => {
    if (typeof child !== 'string') {
      return [buildGroupNode(child, cardsById)];
    }

    const card = cardsById.get(child);

    return card ? [buildCardNode(card)] : [];
  });

  return { id: group.id, layoutOptions: { 'elk.padding': GROUP_PADDING[Math.min(group.level, 2)] ?? '', ...describeGroupSize(group) }, children };
}

function findEdgeTarget(edge: EdgeModel, portIds: ReadonlySet<string>): string {
  const portId = formatPortId(edge.target, edge.targetHandle.slice('in:'.length));

  return edge.targetHandle.startsWith('in:') && portIds.has(portId) ? portId : edge.target;
}

function listPortIds(cards: readonly CardModel[]): Set<string> {
  return new Set(cards.flatMap((card) => buildRowPorts(card).map((port) => port.id)));
}

function hasEndpoints(edge: EdgeModel, cardsById: ReadonlyMap<string, CardModel>): boolean {
  return cardsById.has(edge.source) && cardsById.has(edge.target);
}

function listRegionLayoutEdges(groups: readonly LayoutGroup[], edges: readonly EdgeModel[]): ElkEdgeJson[] {
  const groupIds = new Set(groups.map((group) => group.id));
  const hasTableEdges = edges.some((edge) => edge.onDemand);
  const hasRegions = groupIds.has('group:backend') && groupIds.has('group:database');

  return hasTableEdges && hasRegions ? [{ id: TABLE_LAYOUT_EDGE_ID, sources: ['group:backend'], targets: ['group:database'] }] : [];
}

export function buildElkGraph(groups: readonly LayoutGroup[], cards: readonly CardModel[], edges: readonly EdgeModel[]): ElkNodeJson {
  const cardsById = new Map(cards.map((card) => [card.id, card]));
  const portIds = listPortIds(cards);
  const laidEdges = edges.filter((edge) => !edge.onDemand && hasEndpoints(edge, cardsById));

  return {
    id: 'root',
    layoutOptions: ROOT_OPTIONS,
    children: groups.map((group) => buildGroupNode(group, cardsById)),
    edges: [...laidEdges.map((edge) => ({ id: edge.id, sources: [edge.source], targets: [findEdgeTarget(edge, portIds)] })), ...listRegionLayoutEdges(groups, edges)],
  };
}
