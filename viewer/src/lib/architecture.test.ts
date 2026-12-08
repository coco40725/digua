import ELK from 'elkjs/lib/elk.bundled.js';
import { describe, expect, it } from 'vitest';
import demoText from '../../demo/report.json?raw';
import mockText from '../../demo/mock-extensions.json?raw';
import { buildArchitectureOverlay, buildArchitectureStructure, type ArchitectureRequest } from './architecture-canvas';
import { CARD_WIDTH, measureRowCenter } from './card-model';
import { buildElkGraph, type ElkNodeJson } from './elk-graph';
import { readElkLayout } from './elk-result';
import { formatRestKey, listFolderKeys } from './folder-tree';
import { parseReport } from './parse-report';
import { buildEntryCatalog } from './entry-catalog';
import { resolveRowRoute } from './row-routes';

const report = parseReport(JSON.stringify({ ...JSON.parse(demoText), ...JSON.parse(mockText) }));
const catalogPaths = buildEntryCatalog(report).flatMap((entry) => entry.paths);
const folderKeys = [...listFolderKeys(report), ...(report.system_map?.projects ?? []).map((project) => `project:${project.name}`)];
const allModules = [...folderKeys, ...folderKeys.map(formatRestKey)];
const openWithRest = (moduleKeys: string[]) => [...moduleKeys, ...moduleKeys.filter((key) => key.startsWith('module:')).map(formatRestKey)];
const requestFor = (expandedModules: string[]): ArchitectureRequest => ({ report, expandedModules: new Set(openWithRest(expandedModules)), expandedCards: new Set() });

type Point = { x: number; y: number };

function crossesBox(start: Point, end: Point, box: { x: number; y: number; width: number; height: number }): boolean {
  const inset = 2;
  const [left, right] = [Math.min(start.x, end.x), Math.max(start.x, end.x)];
  const [top, bottom] = [Math.min(start.y, end.y), Math.max(start.y, end.y)];

  return right > box.x + inset && left < box.x + box.width - inset && bottom > box.y + inset && top < box.y + box.height - inset;
}

describe('系統架構的結構與線', () => {
  it('全部收起時停在最上層的 namespace，卡片只寫最後一段；沒勾路徑、沒點東西時一條線都不畫', () => {
    const request = requestFor([]);
    const structure = buildArchitectureStructure(request);

    expect(structure.cards.find((card) => card.id === 'module:Shop.Api/Shop.Api.Orders')?.title).toBe('Orders');
    expect(structure.cards.some((card) => card.id.startsWith('class:cs:Shop.Api.'))).toBe(false);
    expect(buildArchitectureOverlay(structure, request, undefined, [])).toEqual([]);
  });

  it('勾了路徑，線沿著路徑接到目前打開的層級；兩端都是展開的卡片時，線在排版用的線裡（才有 ELK 路線）', () => {
    const path = catalogPaths.find((candidate) => candidate.hops?.some((hop) => hop.target === 'class:cs:Shop.Api.Orders.OrderController') && candidate.hops.some((hop) => hop.target === 'class:cs:Shop.Api.Orders.OrderService'));
    const request = requestFor(['module:Shop.Api/Shop.Api.Orders']);
    const structure = buildArchitectureStructure(request);
    const overlay = buildArchitectureOverlay(structure, request, undefined, path ? [path] : []);
    const structural = new Set(structure.edges.map((edge) => edge.id));

    expect(overlay.map((edge) => `${edge.source}>${edge.target}`)).toContain('class:cs:Shop.Api.Orders.OrderController>class:cs:Shop.Api.Orders.OrderService');
    expect(overlay.filter((edge) => ![edge.source, edge.target].some((card) => /^(module|rest):/.test(card))).every((edge) => structural.has(edge.routeKey ?? edge.id))).toBe(true);
  });

  it('收起的資料夾卡不進 ELK，線改用直接的折線接過去', () => {
    const request = requestFor([]);
    const structure = buildArchitectureStructure(request);
    const overlay = buildArchitectureOverlay(structure, request, 'module:Shop.Api/Shop.Api.Orders', []);
    const cardsById = new Map(structure.cards.map((card, index) => [card.id, { ...card, x: index * 400, y: 0 }]));
    const edge = overlay[0];

    expect(structure.edges.some((candidate) => /^(module|rest):/.test(candidate.source) || /^(module|rest):/.test(candidate.target))).toBe(false);
    expect(edge && resolveRowRoute(edge, new Map(), cardsById)?.length).toBeGreaterThan(1);
  });

  it('點了這次沒改到的 namespace，也畫得出它跟整個系統的關係', () => {
    const request = requestFor([]);
    const structure = buildArchitectureStructure(request);

    expect(buildArchitectureOverlay(structure, request, 'module:Shop.Api/Shop.Api.Customers', []).map((edge) => edge.targetHandle)).toContain('in:table:shop.customers');
  });

  it('全部展開時，ELK 排出來的線不穿過任何不是起點或終點的卡片', async () => {
    const structure = buildArchitectureStructure(requestFor(allModules));
    const layoutGraph = await new ELK().layout(buildElkGraph(structure.groups, structure.cards, structure.edges) as never);
    const layout = readElkLayout(layoutGraph as unknown as ElkNodeJson, structure.groups, structure.cards);
    const crossings = structure.edges.flatMap((edge) => {
      const route = layout.routes.get(edge.id) ?? [];
      const others = layout.cards.filter((card) => card.id !== edge.source && card.id !== edge.target);

      return route.slice(1).flatMap((point, index) => others
        .filter((card) => crossesBox(route[index] ?? point, point, { x: card.x, y: card.y, width: CARD_WIDTH, height: card.height }))
        .map((card) => `${edge.id} 穿過 ${card.id}`));
    });

    expect(layout.routes.size).toBe(structure.edges.length);
    expect(crossings).toEqual([]);
  });

  it('點方法只畫這個方法的線，從方法那一列出發，接到對方展開的方法列；也畫出誰呼叫它', () => {
    const request = requestFor(allModules);
    const structure = buildArchitectureStructure(request);
    const overlay = buildArchitectureOverlay(structure, request, 'cs:Shop.Api.Orders.OrderService#UpdateAsync', []);
    const ends = overlay.map((edge) => `${edge.sourceHandle} > ${edge.targetHandle}`);

    expect(ends).toContain('out:cs:Shop.Api.Orders.OrderService#UpdateAsync > in:cs:Shop.Api.Orders.OrderAudit#RecordAsync');
    expect(ends).toContain('out:cs:Shop.Api.Orders.OrderService#UpdateAsync > in:cs:Shop.Api.Orders.IOrderRepository#SaveAsync');
    expect(ends).toContain('out:cs:Shop.Api.Orders.OrderController#Update > in:cs:Shop.Api.Orders.OrderService#UpdateAsync');
    expect(ends.some((end) => end.includes('#FindAsync') || end.includes('#ListAsync'))).toBe(false);
    expect(overlay.every((edge) => edge.sourceHandle.includes('#UpdateAsync') || edge.targetHandle.includes('#UpdateAsync'))).toBe(true);
  });

  it('點類別還是畫它所有的線，知道方法的就從方法列出發', () => {
    const request = requestFor(allModules);
    const structure = buildArchitectureStructure(request);
    const overlay = buildArchitectureOverlay(structure, request, 'class:cs:Shop.Api.Orders.OrderService', []);
    const ends = overlay.map((edge) => `${edge.source}|${edge.sourceHandle} > ${edge.target}|${edge.targetHandle}`);

    expect(ends).toContain('class:cs:Shop.Api.Orders.OrderService|out:cs:Shop.Api.Orders.OrderService#FindAsync > class:cs:Shop.Api.Orders.IOrderRepository|in:cs:Shop.Api.Orders.IOrderRepository#LoadAsync');
    expect(ends).toContain('class:cs:Shop.Api.Orders.OrderService|out:cs:Shop.Api.Orders.OrderService#UpdateAsync > external:notification-service|in');
    expect(ends.some((end) => end.startsWith('class:cs:Shop.Api.Orders.OrderController|'))).toBe(true);
  });

  it('方法列看不到（命名空間收起）時，線接回命名空間卡；沒有 member 的 use 照舊從卡片出發', () => {
    const request = requestFor(['module:Shop.Api/Shop.Api.Orders']);
    const structure = buildArchitectureStructure(request);
    const overlay = buildArchitectureOverlay(structure, request, 'cs:Shop.Api.Orders.ShopQuery#customer', []);

    expect(overlay.map((edge) => `${edge.sourceHandle} > ${edge.target}|${edge.targetHandle}`)).toEqual([
      'out > class:cs:Shop.Api.Orders.ShopQuery|in:cs:Shop.Api.Orders.ShopQuery#customer',
      'out:cs:Shop.Api.Orders.ShopQuery#customer > module:Shop.Api/Shop.Api.Customers|in',
    ]);

    const bare = parseReport(JSON.stringify({ ...JSON.parse(demoText), ...JSON.parse(mockText.replaceAll('"member"', '"unused_member"').replaceAll('"target_member"', '"unused_target"')) }));
    const bareRequest = { ...requestFor(allModules), report: bare };
    const bareOverlay = buildArchitectureOverlay(buildArchitectureStructure(bareRequest), bareRequest, 'class:cs:Shop.Api.Orders.OrderService', []);

    expect(bareOverlay.length).toBeGreaterThan(0);
    expect(bareOverlay.every((edge) => edge.sourceHandle === 'out' && !edge.targetHandle.includes('#'))).toBe(true);
  });

  it('方法列的線借用同一對卡片的 ELK 路線，起點和終點移到方法那一列', async () => {
    const request = requestFor(allModules);
    const structure = buildArchitectureStructure(request);
    const layoutGraph = await new ELK().layout(buildElkGraph(structure.groups, structure.cards, structure.edges) as never);
    const layout = readElkLayout(layoutGraph as unknown as ElkNodeJson, structure.groups, structure.cards);
    const cardsById = new Map(layout.cards.map((card) => [card.id, card]));
    const edge = buildArchitectureOverlay(structure, request, 'cs:Shop.Api.Orders.OrderService#UpdateAsync', [])
      .find((candidate) => candidate.target === 'class:cs:Shop.Api.Orders.OrderAudit');
    const route = edge && resolveRowRoute(edge, layout.routes, cardsById);
    const source = cardsById.get('class:cs:Shop.Api.Orders.OrderService');
    const target = cardsById.get('class:cs:Shop.Api.Orders.OrderAudit');
    const sourceRow = source?.members.findIndex((row) => row.id === 'cs:Shop.Api.Orders.OrderService#UpdateAsync') ?? -1;
    const targetRow = target?.members.findIndex((row) => row.id === 'cs:Shop.Api.Orders.OrderAudit#RecordAsync') ?? -1;

    expect(route?.[0]?.y).toBe((source?.y ?? 0) + measureRowCenter(sourceRow));
    expect(route?.at(-1)?.y).toBe((target?.y ?? 0) + measureRowCenter(targetRow));
    expect(route?.slice(1).every((point, index) => point.x === route[index]?.x || point.y === route[index]?.y)).toBe(true);
  });
});
