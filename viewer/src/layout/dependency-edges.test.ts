import { describe, expect, it } from 'vitest';
import demoText from '../../demo/report.json?raw';
import { selectDependencyLevel, type DependencyCard, type DependencyLevelView } from '../filter/dependency-level';
import type { DependencyEdge, DependencyUnit } from '../view-data/architecture';
import { parseViewData } from '../view-data/parse-view-data';
import { placeDependencyNodes, type PlacedDependencyEdge, type PlacedDependencyNode } from './dependency-canvas';
import { listDependencyObstacles, routeDependencyEdges, showDependencyEdges } from './dependency-edges';

type Point = { x: number; y: number };

const ARROW_ROOM = 10;

function createCard(id: string, rank: number, region: DependencyUnit['region']): DependencyCard {
  return { unit: { id, name: id.split(':')[1] ?? id, kind: region === 'backend' ? 'project' : 'folder', region, class_count: 3 }, rank, isolated: false, expandable: true };
}

const link = (from: string, to: string, implied?: boolean): DependencyEdge => ({ from, to, count: 1, kinds: { calls: 1 }, implied });

function createRealShapedLevel(): DependencyLevelView {
  const backend = [['Ims.Api', 0], ['Ims.Service', 1], ['MesRedo', 1], ['Ims.Infrastructure', 2], ['Ims.Core', 3]] as const;
  const frontend = [['api', 0], ['eform', 0], ['i18n', 1], ['hooks', 2], ['lib', 3]] as const;

  return {
    trail: [],
    cards: [...frontend.map(([name, rank]) => createCard(`frontend:${name}`, rank, 'frontend')), ...backend.map(([name, rank]) => createCard(`backend:${name}`, rank, 'backend'))],
    outside: [],
    externals: [{ id: 'database', kind: 'database', name: 'database', members: ['orders'], count: 2 }],
    edges: [
      link('backend:Ims.Api', 'backend:Ims.Service'),
      link('backend:Ims.Api', 'backend:MesRedo'),
      link('backend:Ims.Service', 'backend:Ims.Infrastructure'),
      link('backend:Ims.Infrastructure', 'backend:Ims.Core'),
      link('backend:MesRedo', 'backend:Ims.Core'),
      link('backend:Ims.Api', 'backend:Ims.Core', true),
      link('backend:Ims.Api', 'backend:Ims.Infrastructure', true),
      link('backend:Ims.Service', 'backend:Ims.Core', true),
      link('backend:Ims.Infrastructure', 'database'),
      link('frontend:api', 'frontend:i18n'),
      link('frontend:eform', 'frontend:i18n'),
      link('frontend:i18n', 'frontend:hooks'),
      link('frontend:hooks', 'frontend:lib'),
      link('frontend:eform', 'frontend:lib', true),
      link('frontend:lib', 'backend:Ims.Api'),
      link('frontend:api', 'backend:Ims.Api'),
      link('frontend:eform', 'backend:Ims.Api'),
    ],
    cycles: [],
    skippedTestClasses: 0,
    skippedRootFiles: 0,
  };
}

const stripImplied = (level: DependencyLevelView): DependencyLevelView => ({ ...level, edges: level.edges.map(({ implied: _implied, ...edge }) => edge) });

function placeEdges(level: DependencyLevelView, revealedId?: string): { nodes: PlacedDependencyNode[]; edges: PlacedDependencyEdge[] } {
  const nodes = placeDependencyNodes(level);

  return { nodes, edges: showDependencyEdges(routeDependencyEdges(level, nodes), nodes, revealedId) };
}

const listCards = (nodes: readonly PlacedDependencyNode[]) => nodes.filter((node) => node.kind !== 'region' && node.kind !== 'cycle');

function isCrossing(start: Point, end: Point, card: PlacedDependencyNode): boolean {
  return Math.min(start.x, end.x) < card.x + card.width && Math.max(start.x, end.x) > card.x && Math.min(start.y, end.y) < card.y + card.height && Math.max(start.y, end.y) > card.y;
}

function listCrossings(nodes: readonly PlacedDependencyNode[], edges: readonly PlacedDependencyEdge[]): string[] {
  return edges.flatMap(({ id, edge, points }) => points.slice(1).flatMap((end, index) => listCards(nodes)
    .filter((card) => card.id !== edge.from && card.id !== edge.to && isCrossing(points[index] as Point, end, card))
    .map((card) => `${id} 穿過 ${card.id}`)));
}

function listWrongEnds(nodes: readonly PlacedDependencyNode[], edges: readonly PlacedDependencyEdge[]): string[] {
  const nodesById = new Map(nodes.map((node) => [node.id, node]));

  return edges.flatMap(({ id, edge, points }) => {
    const source = nodesById.get(edge.from) as PlacedDependencyNode;
    const target = nodesById.get(edge.to) as PlacedDependencyNode;
    const [first, second] = points;
    const [before, last] = points.slice(-2);
    const sourceY = target.y >= source.y + source.height ? source.y + source.height : source.y;
    const leavesAway = sourceY === source.y ? (second?.y ?? 0) < sourceY : (second?.y ?? 0) > sourceY;
    const entersTop = last?.y === target.y && before?.x === last.x && (before?.y ?? 0) <= target.y - ARROW_ROOM && last.x > target.x && last.x < target.x + target.width;

    return first?.y === sourceY && first.x === second?.x && leavesAway && entersTop ? [] : [`${id}：${JSON.stringify(points)}`];
  });
}

const isAxisAligned = (points: readonly Point[]) => points.slice(1).every((point, index) => point.x === points[index]?.x || point.y === points[index]?.y);

function listSharedRuns(edges: readonly PlacedDependencyEdge[]): string[] {
  const runs = edges.flatMap(({ id, points }) => points.slice(1).map((end, index) => ({ id, start: points[index] as Point, end })));

  return runs.flatMap((one, index) => runs.slice(index + 1).filter((other) => {
    const vertical = one.start.x === one.end.x && other.start.x === other.end.x && one.start.x === other.start.x;
    const horizontal = one.start.y === one.end.y && other.start.y === other.end.y && one.start.y === other.start.y;
    const [oneLow, oneHigh, otherLow, otherHigh] = vertical
      ? [Math.min(one.start.y, one.end.y), Math.max(one.start.y, one.end.y), Math.min(other.start.y, other.end.y), Math.max(other.start.y, other.end.y)]
      : [Math.min(one.start.x, one.end.x), Math.max(one.start.x, one.end.x), Math.min(other.start.x, other.end.x), Math.max(other.start.x, other.end.x)];

    return one.id !== other.id && (vertical || horizontal) && Math.min(oneHigh, otherHigh) - Math.max(oneLow, otherLow) > 1;
  }).map((other) => `${one.id} 和 ${other.id}`));
}

describe('相依地圖的線走卡片之間的空隙', () => {
  const level = createRealShapedLevel();
  const hoverTargets = [undefined, ...level.cards.map((card) => card.unit.id)];

  it.each(hoverTargets)('停在 %s 上時，每條線都不穿過兩端以外的卡片', (revealedId) => {
    const { nodes, edges } = placeEdges(level, revealedId);

    expect(listCrossings(nodes, edges)).toEqual([]);
  });

  it.each(hoverTargets)('停在 %s 上時，每條線都從終點卡的頂邊進去，起點往下的從底邊出、其他從頂邊出', (revealedId) => {
    const { nodes, edges } = placeEdges(level, revealedId);

    expect(listWrongEnds(nodes, edges)).toEqual([]);
    expect(edges.every(({ points }) => isAxisAligned(points))).toBe(true);
  });

  it('跨區往上的線（lib → Ims.Api）和跳層的線（Api → Core）都不穿過中間的卡，也不從終點下面進去', () => {
    const { nodes, edges } = placeEdges(level, 'backend:Ims.Core');
    const picked = edges.filter((edge) => ['frontend:lib->backend:Ims.Api', 'backend:Ims.Api->backend:Ims.Core'].includes(edge.id));
    const api = nodes.find((node) => node.id === 'backend:Ims.Api') as PlacedDependencyNode;
    const libToApi = picked.find((edge) => edge.edge.from === 'frontend:lib');

    expect(picked).toHaveLength(2);
    expect(listCrossings(nodes, picked)).toEqual([]);
    expect(listWrongEnds(nodes, picked)).toEqual([]);
    expect(libToApi?.points.slice(-2).every((point) => point.y <= api.y)).toBe(true);
  });

  it('同一條空隙裡的線各自錯開，不疊成一條', () => {
    expect(listSharedRuns(placeEdges(level).edges)).toEqual([]);
  });

  it('線不壓到分區框和循環框的標題', () => {
    const { nodes, edges } = placeEdges(level);
    const { labels } = listDependencyObstacles(nodes);
    const asNode = (box: (typeof labels)[number]) => ({ x: box.left, y: box.top, width: box.right - box.left, height: box.bottom - box.top }) as PlacedDependencyNode;

    expect(edges.some(({ points }) => points.slice(1).some((end, index) => labels.some((box) => isCrossing(points[index] as Point, end, asNode(box)))))).toBe(false);
  });

  it('舊報告沒有 implied，所有的線都畫，照樣不穿過卡片、照樣從頂邊進去', () => {
    const { nodes, edges } = placeEdges(stripImplied(level));

    expect(edges).toHaveLength(level.edges.length);
    expect(listCrossings(nodes, edges)).toEqual([]);
    expect(listWrongEnds(nodes, edges)).toEqual([]);
  });

  it('停在卡上只多畫它的間接線，不重新找路：其他線的轉折點不變', () => {
    const nodes = placeDependencyNodes(level);
    const routed = routeDependencyEdges(level, nodes);
    const corners = (revealedId?: string) => new Map(showDependencyEdges(routed, nodes, revealedId).map((edge) => [edge.id, edge.points.length]));
    const resting = corners();
    const hovered = corners('backend:Ims.Core');

    expect([...resting].every(([id, count]) => hovered.get(id) === count)).toBe(true);
    expect(hovered.has('backend:Ims.Api->backend:Ims.Core')).toBe(true);
  });

  it('示範資料的最上層也不穿過卡片', () => {
    const map = parseViewData(demoText).architecture?.dependencies;
    const demoLevel = map && selectDependencyLevel(map, null);
    const placed = demoLevel === undefined ? { nodes: [], edges: [] } : placeEdges(stripImplied(demoLevel));

    expect(placed.edges.length).toBeGreaterThan(0);
    expect(listCrossings(placed.nodes, placed.edges)).toEqual([]);
    expect(listWrongEnds(placed.nodes, placed.edges)).toEqual([]);
  });
});
