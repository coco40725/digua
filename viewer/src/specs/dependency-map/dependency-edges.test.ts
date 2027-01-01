import { describe, expect, it } from 'vitest';
import demoText from '../../../demo/report.json?raw';
import { selectDependencyLevel, type DependencyCard, type DependencyLevelView } from '../../filter/dependency-level';
import type { DependencyEdge, DependencyUnit } from '../../view-data/architecture';
import { parseViewData } from '../../view-data/parse-view-data';
import { DEPENDENCY_CARD_WIDTH, placeDependencyNodes, type PlacedDependencyEdge, type PlacedDependencyNode } from '../../layout/dependency-canvas';
import { listDependencyObstacles, routeDependencyEdges, showDependencyEdges } from '../../layout/dependency-edges';

type Point = { x: number; y: number };

const ARROW_ROOM = 10;

function createCard(id: string, rank: number, region: DependencyUnit['region']): DependencyCard {
  return { unit: { id, name: id.split(':')[1] ?? id, kind: region === 'backend' ? 'project' : 'folder', region, class_count: 3 }, rank, order: 0, isolated: false, expandable: true };
}

const link = (from: string, to: string, inCycle?: boolean): DependencyEdge => ({ from, to, count: 1, kinds: { calls: 1 }, in_cycle: inCycle });

function createRealShapedLevel(): DependencyLevelView {
  const backend = [['Ims.Api', 0], ['Ims.Service', 1], ['MesRedo', 1], ['Ims.Infrastructure', 2], ['Ims.Core', 3]] as const;
  const frontend = [['i18n', 1], ['hooks', 2], ['lib', 3]] as const;
  const cycle = ['api', 'eform', 'model'];

  return {
    trail: [],
    cards: [
      ...cycle.map((name) => ({ ...createCard(`frontend:${name}`, 0, 'frontend'), cycle: 0 })),
      ...frontend.map(([name, rank]) => createCard(`frontend:${name}`, rank, 'frontend')),
      ...backend.map(([name, rank]) => createCard(`backend:${name}`, rank, 'backend')),
    ],
    outside: [],
    externals: [{ id: 'database', kind: 'database', name: 'database', members: ['orders'], count: 2 }, { id: 'http', kind: 'http', name: 'http', members: ['example.com'], count: 1 }],
    edges: [
      link('backend:Ims.Api', 'backend:Ims.Service'),
      link('backend:Ims.Api', 'backend:MesRedo'),
      link('backend:Ims.Service', 'backend:Ims.Infrastructure'),
      link('backend:Ims.Infrastructure', 'backend:Ims.Core'),
      link('backend:MesRedo', 'backend:Ims.Core'),
      link('backend:Ims.Api', 'backend:Ims.Core'),
      link('backend:Ims.Api', 'backend:Ims.Infrastructure'),
      link('backend:Ims.Service', 'backend:Ims.Core'),
      link('backend:Ims.Infrastructure', 'database'),
      link('backend:Ims.Infrastructure', 'http'),
      link('frontend:api', 'frontend:eform', true),
      link('frontend:eform', 'frontend:api', true),
      link('frontend:eform', 'frontend:model', true),
      link('frontend:model', 'frontend:api', true),
      link('frontend:api', 'frontend:i18n'),
      link('frontend:eform', 'frontend:i18n'),
      link('frontend:i18n', 'frontend:hooks'),
      link('frontend:hooks', 'frontend:lib'),
      link('frontend:eform', 'frontend:lib'),
      link('frontend:lib', 'backend:Ims.Api'),
      link('frontend:api', 'backend:Ims.Api'),
      link('frontend:eform', 'backend:Ims.Api'),
    ],
    cycles: [['frontend:api', 'frontend:eform', 'frontend:model']],
    cycleBreaks: [{ references: 1, exact: true, edges: [{ from: 'frontend:model', to: 'frontend:eform', count: 1 }] }],
    skippedTestClasses: 0,
    skippedRootFiles: 0,
  };
}

function placeEdges(level: DependencyLevelView): { nodes: PlacedDependencyNode[]; edges: PlacedDependencyEdge[] } {
  const nodes = placeDependencyNodes(level);

  return { nodes, edges: showDependencyEdges(routeDependencyEdges(level, nodes), nodes) };
}

const listCards = (nodes: readonly PlacedDependencyNode[]) => nodes.filter((node) => node.kind !== 'region' && node.kind !== 'cycle');
const isCrossRegion = (source: PlacedDependencyNode, target: PlacedDependencyNode) => source.kind === 'unit' && target.kind === 'unit' && source.region !== target.region;

function isCrossing(start: Point, end: Point, card: PlacedDependencyNode): boolean {
  return Math.min(start.x, end.x) < card.x + card.width && Math.max(start.x, end.x) > card.x && Math.min(start.y, end.y) < card.y + card.height && Math.max(start.y, end.y) > card.y;
}

function listCrossings(nodes: readonly PlacedDependencyNode[], edges: readonly PlacedDependencyEdge[]): string[] {
  return edges.flatMap(({ id, edge, points }) => points.slice(1).flatMap((end, index) => listCards(nodes)
    .filter((card) => card.id !== edge.from && card.id !== edge.to && isCrossing(points[index] as Point, end, card))
    .map((card) => `${id} 穿過 ${card.id}`)));
}

function isOnBorder(point: Point | undefined, node: PlacedDependencyNode): boolean {
  if (point === undefined) {
    return false;
  }

  const onX = point.x >= node.x && point.x <= node.x + node.width;
  const onY = point.y >= node.y && point.y <= node.y + node.height;

  return (onX && (point.y === node.y || point.y === node.y + node.height)) || (onY && (point.x === node.x || point.x === node.x + node.width));
}

function entersRightSide(points: readonly Point[], source: PlacedDependencyNode, target: PlacedDependencyNode): boolean {
  const [before, last] = points.slice(-2) as [Point, Point];

  if (isCrossRegion(source, target)) {
    const side = source.x < target.x ? target.x : target.x + target.width;

    return last.x === side && before.y === last.y && Math.abs(before.x - last.x) >= ARROW_ROOM;
  }

  return last.y === target.y && before.x === last.x && before.y <= target.y - ARROW_ROOM && last.x > target.x && last.x < target.x + target.width;
}

function listWrongEnds(nodes: readonly PlacedDependencyNode[], edges: readonly PlacedDependencyEdge[]): string[] {
  const nodesById = new Map(nodes.map((node) => [node.id, node]));

  return edges.flatMap(({ id, edge, points }) => {
    const source = nodesById.get(edge.from) as PlacedDependencyNode;
    const target = nodesById.get(edge.to) as PlacedDependencyNode;

    return points.length >= 2 && isOnBorder(points[0], source) && entersRightSide(points, source, target) ? [] : [`${id}：${JSON.stringify(points)}`];
  });
}

const isAxisAligned = (points: readonly Point[]) => points.slice(1).every((point, index) => point.x === points[index]?.x || point.y === points[index]?.y);

function measureShared(one: { start: Point; end: Point }, other: { start: Point; end: Point }): number {
  const vertical = one.start.x === one.end.x && other.start.x === other.end.x && one.start.x === other.start.x;
  const horizontal = one.start.y === one.end.y && other.start.y === other.end.y && one.start.y === other.start.y;
  const axis = vertical ? 'y' : 'x';
  const overlap = Math.min(Math.max(one.start[axis], one.end[axis]), Math.max(other.start[axis], other.end[axis])) - Math.max(Math.min(one.start[axis], one.end[axis]), Math.min(other.start[axis], other.end[axis]));

  return vertical || horizontal ? overlap : 0;
}

function listSharedRuns(edges: readonly PlacedDependencyEdge[]): string[] {
  const runs = edges.flatMap(({ id, edge, points }) => points.slice(1).map((end, index) => ({ id, edge, start: points[index] as Point, end })));

  return runs.flatMap((one, index) => runs.slice(index + 1)
    .filter((other) => one.edge.to !== other.edge.to && one.edge.from !== other.edge.from && measureShared(one, other) > 1)
    .map((other) => `${one.id} 和 ${other.id}`));
}

const measureBends = (points: readonly Point[]) => Math.max(0, points.length - 2);

const level = createRealShapedLevel();
const { nodes, edges } = placeEdges(level);
const findEdge = (id: string) => edges.find((edge) => edge.id === id);
const findNode = (id: string) => nodes.find((node) => node.id === id) as PlacedDependencyNode;

describe('功能：相依地圖', () => {
  describe('規則：打開系統架構先看到相依地圖，前端在左、後端在右，資料庫和外部服務在下面', () => {
    it('資料庫和外部服務排在用到它的那一區下面', () => {
      const frame = findNode('frame:region:backend');
      const externals = nodes.filter((node) => node.kind === 'external');

      expect(externals).toHaveLength(2);
      expect(externals.every((node) => node.y > frame.y + frame.height && node.x + node.width > frame.x && node.x < frame.x + frame.width + DEPENDENCY_CARD_WIDTH)).toBe(true);
    });
  });

  describe('規則：線不穿過卡片，也不壓到框的標題', () => {
    it('仿照真實專案的一層，每條線都繞開不相干的卡', () => {
      expect(listCrossings(nodes, edges)).toEqual([]);
    });

    it('示範報告的最上層也一樣', () => {
      const map = parseViewData(demoText).architecture?.dependencies;
      const demoLevel = map && selectDependencyLevel(map, null);
      const placed = demoLevel === undefined ? { nodes: [], edges: [] } : placeEdges(demoLevel);

      expect(placed.edges.length).toBeGreaterThan(0);
      expect(listCrossings(placed.nodes, placed.edges)).toEqual([]);
      expect(listWrongEnds(placed.nodes, placed.edges)).toEqual([]);
    });

    it('線不壓到分區框和循環框的標題', () => {
      const { labels } = listDependencyObstacles(nodes);
      const asNode = (box: (typeof labels)[number]) => ({ x: box.left, y: box.top, width: box.right - box.left, height: box.bottom - box.top }) as PlacedDependencyNode;

      expect(edges.some(({ points }) => points.slice(1).some((end, index) => labels.some((box) => isCrossing(points[index] as Point, end, asNode(box)))))).toBe(false);
    });

    it('線從卡片邊上出去，區內的從上方接進目標，跨區的從側邊接', () => {
      expect(listWrongEnds(nodes, edges)).toEqual([]);
      expect(edges.every(({ points }) => isAxisAligned(points))).toBe(true);
    });
  });

  describe('規則：分得出每條線從哪張卡到哪張卡', () => {
    it('起點和終點都不同的兩條線不疊在一起', () => {
      expect(listSharedRuns(edges)).toEqual([]);
    });

    it('仿照真實專案的一層，同一張卡從底下出去的線，第一個轉彎前都疊在一起', () => {
      const stemsByExit = new Map<string, Set<string>>();

      for (const { edge, points } of edges) {
        const source = findNode(edge.from);
        const isBottomExit = points[0]?.y === source.y + source.height;

        if (points.length > 2 && isBottomExit) {
          stemsByExit.set(edge.from, new Set([...(stemsByExit.get(edge.from) ?? []), JSON.stringify(points.slice(0, 2))]));
        }
      }

      expect([...stemsByExit].filter(([, stems]) => stems.size > 1).map(([from]) => from)).toEqual([]);
      expect(stemsByExit.size).toBeGreaterThan(0);
    });

    it('前端三張卡打到 `Ims.Api`，都從左邊同一點進去', () => {
      const api = findNode('backend:Ims.Api');
      const lasts = edges.filter((edge) => edge.edge.to === 'backend:Ims.Api').map((edge) => JSON.stringify(edge.points.at(-1)));

      expect(lasts).toHaveLength(3);
      expect(new Set(lasts).size).toBe(1);
      expect(JSON.parse(lasts[0] ?? '{}')).toMatchObject({ x: api.x });
    });

    it('每條線最多轉四次彎', () => {
      expect(edges.filter(({ points }) => measureBends(points) > 4).map((edge) => edge.id)).toEqual([]);
    });

    it('上下對齊的兩張卡，中間是一條直線', () => {
      expect(findEdge('frontend:i18n->frontend:hooks')?.points).toHaveLength(2);
      expect(findEdge('frontend:hooks->frontend:lib')?.points).toHaveLength(2);
      expect(findEdge('backend:Ims.Infrastructure->backend:Ims.Core')?.points).toHaveLength(2);
    });
  });
});
