import { describe, expect, it } from 'vitest';
import demoText from '../../demo/report.json?raw';
import { selectDependencyLevel, type DependencyLevelView } from '../filter/dependency-level';
import type { DependencyEdge, DependencyUnit } from '../view-data/architecture';
import { parseViewData } from '../view-data/parse-view-data';
import { DEPENDENCY_CARD_HEIGHT, DEPENDENCY_REGION_TOP, type DependencyCanvas, type PlacedDependencyNode } from './dependency-canvas';
import { placeDependencyCanvas } from './dependency-edges';

const createUnit = (id: string, kind: DependencyUnit['kind'] = 'project', region: DependencyUnit['region'] = 'backend'): DependencyUnit => ({ id, name: id, kind, region, class_count: 3 });

function createLevel(ranks: Record<string, number>, edges: DependencyEdge[], extra: Partial<DependencyLevelView> = {}): DependencyLevelView {
  return {
    trail: [],
    cards: Object.entries(ranks).map(([id, rank]) => ({ unit: createUnit(id), rank, order: 0, isolated: false, expandable: true })),
    outside: [],
    externals: [],
    edges,
    cycles: [],
    cycleBreaks: [],
    skippedTestClasses: 0,
    skippedRootFiles: 0,
    ...extra,
  };
}

const findNode = (canvas: DependencyCanvas, id: string) => canvas.nodes.find((node) => node.id === id);
const listCards = (canvas: DependencyCanvas) => canvas.nodes.filter((node) => node.kind === 'unit');

describe('placeDependencyCanvas', () => {
  it('照 rank 由上往下排：Api 在最上面，Core 在最下面，線從上面卡片的底邊連到下面卡片的頂邊', () => {
    const canvas = placeDependencyCanvas(createLevel(
      { 'Ims.Api': 0, 'Ims.Service': 1, 'Ims.Infrastructure': 2, 'Ims.Core': 3 },
      [
        { from: 'Ims.Api', to: 'Ims.Service', count: 85, kinds: { calls: 85 } },
        { from: 'Ims.Service', to: 'Ims.Infrastructure', count: 12, kinds: { calls: 12 } },
        { from: 'Ims.Infrastructure', to: 'Ims.Core', count: 4, kinds: { references: 4 } },
      ],
    ));
    const tops = ['Ims.Api', 'Ims.Service', 'Ims.Infrastructure', 'Ims.Core'].map((id) => findNode(canvas, id)?.y ?? Number.NaN);
    const apiToService = canvas.edges.find((edge) => edge.id === 'Ims.Api->Ims.Service');

    expect(tops).toEqual([...tops].sort((one, other) => one - other));
    expect(new Set(tops).size).toBe(4);
    expect(apiToService?.path).toMatch(new RegExp(`^M [\\d.]+ ${DEPENDENCY_REGION_TOP + DEPENDENCY_CARD_HEIGHT} L`));
    expect(apiToService?.tone).toBe('plain');
  });

  it('外部群組一律排在最下面，線標 external；違反分層有自己的 tone', () => {
    const level = createLevel(
      { 'Ims.Api': 0, 'Ims.Core': 1 },
      [
        { from: 'Ims.Api', to: 'Ims.Core', count: 2, kinds: { calls: 2 } },
        { from: 'Ims.Core', to: 'database', count: 3, kinds: { reads: 3 }, violation: true },
        { from: 'Ims.Api', to: 'database', count: 1, kinds: { writes: 1 } },
        { from: 'Ims.Core', to: 'http', count: 1, kinds: { calls: 1 } },
      ],
      { externals: [{ id: 'database', kind: 'database', name: 'database', members: ['orders'], count: 4 }, { id: 'http', kind: 'http', name: 'http', members: ['example.com'], count: 1 }] },
    );
    const canvas = placeDependencyCanvas(level);
    const lowestUnit = Math.max(...canvas.nodes.filter((node) => node.kind === 'unit').map((node) => node.y));

    expect(canvas.nodes.filter((node) => node.kind === 'external').every((node) => node.y > lowestUnit)).toBe(true);
    expect(canvas.edges.map((edge) => [edge.id, edge.tone])).toEqual([
      ['Ims.Api->Ims.Core', 'plain'],
      ['Ims.Core->database', 'violation'],
      ['Ims.Api->database', 'external'],
      ['Ims.Core->http', 'external'],
    ]);
  });

  it('循環裡的線不畫成線，放進框裡的表格：每條剛好一格，列和欄照卡片由左到右的順序，對角線空著', () => {
    const cycleCard = (id: string) => ({ unit: createUnit(id), rank: 0, cycle: 0, order: 0, isolated: false, expandable: true });
    const inCycle = [
      { from: 'Orders', to: 'Billing', count: 2, kinds: { calls: 2 }, in_cycle: true },
      { from: 'Billing', to: 'Orders', count: 1, kinds: { calls: 1 }, in_cycle: true, violation: true },
      { from: 'Billing', to: 'Shipping', count: 5, kinds: { references: 5 }, in_cycle: true },
      { from: 'Shipping', to: 'Orders', count: 3, kinds: { calls: 3 }, in_cycle: true },
    ];
    const canvas = placeDependencyCanvas(createLevel({}, inCycle, { cards: ['Shipping', 'Orders', 'Billing'].map(cycleCard) }));
    const matrix = findNode(canvas, 'matrix:cycle:0')?.matrix;
    const cardOrder = listCards(canvas).sort((one, other) => one.x - other.x).map((node) => node.id);
    const cells = matrix?.users.flatMap((row) => row.cells) ?? [];
    const filled = cells.flatMap((cell) => (cell.edge === undefined ? [] : [`${cell.from}->${cell.to}`]));

    expect(canvas.edges).toEqual([]);
    expect(matrix?.members.map((member) => member.id)).toEqual(cardOrder);
    expect(matrix?.users.map((row) => row.member.id)).toEqual(cardOrder);
    expect(matrix?.users.every((row) => row.cells.map((cell) => cell.to).join() === cardOrder.join())).toBe(true);
    expect(filled.sort()).toEqual(inCycle.map((edge) => `${edge.from}->${edge.to}`).sort());
    expect(cells.filter((cell) => cell.from === cell.to).every((cell) => cell.edge === undefined)).toBe(true);
    expect(cells.find((cell) => cell.from === 'Billing' && cell.to === 'Orders')?.edge?.violation).toBe(true);
  });

  it('core 給的解法標在對應的格子上，框也帶著它，別的格子不標', () => {
    const cycleCard = (id: string) => ({ unit: createUnit(id), rank: 0, cycle: 0, order: 0, isolated: false, expandable: true });
    const inCycle = [
      { from: 'Orders', to: 'Billing', count: 9, kinds: { calls: 9 }, in_cycle: true },
      { from: 'Billing', to: 'Orders', count: 1, kinds: { implements: 1 }, in_cycle: true },
    ];
    const cut = { from: 'Billing', to: 'Orders', count: 1, sites: [{ path: 'Billing/Invoice.cs', line: 12, kind: 'implements' as const, from: 'cs:Invoice.Load', to: 'cs:IOrders.Load' }] };
    const cycleBreaks = [{ references: 1, exact: true, edges: [cut] }];
    const canvas = placeDependencyCanvas(createLevel({}, inCycle, { cards: ['Orders', 'Billing'].map(cycleCard), cycleBreaks }));
    const cells = findNode(canvas, 'matrix:cycle:0')?.matrix?.users.flatMap((row) => row.cells) ?? [];
    const cutCells = cells.flatMap((cell) => (cell.cut === undefined ? [] : [`${cell.from}->${cell.to}`]));

    expect(cutCells).toEqual(['Billing->Orders']);
  });

  it('表格排在卡片旁邊、跟第一行卡片頂端對齊：前端在卡片左邊，後端在右邊，都不壓到卡片', () => {
    const cycleCard = (id: string, region: DependencyUnit['region']) => ({ unit: createUnit(id, 'folder', region), rank: 0, cycle: region === 'frontend' ? 0 : 1, order: 0, isolated: false, expandable: true });
    const level = createLevel({}, [
      { from: 'web:a', to: 'web:b', count: 1, kinds: { calls: 1 }, in_cycle: true },
      { from: 'web:b', to: 'web:a', count: 1, kinds: { calls: 1 }, in_cycle: true },
      { from: 'Api', to: 'Core', count: 1, kinds: { calls: 1 }, in_cycle: true },
      { from: 'Core', to: 'Api', count: 1, kinds: { calls: 1 }, in_cycle: true },
    ], { cards: [cycleCard('web:a', 'frontend'), cycleCard('web:b', 'frontend'), cycleCard('Api', 'backend'), cycleCard('Core', 'backend')] });
    const canvas = placeDependencyCanvas(level);
    const frontMatrix = findNode(canvas, 'matrix:cycle:0');
    const backMatrix = findNode(canvas, 'matrix:cycle:1');
    const frontCards = ['web:a', 'web:b'].map((id) => findNode(canvas, id) as PlacedDependencyNode);
    const backCards = ['Api', 'Core'].map((id) => findNode(canvas, id) as PlacedDependencyNode);
    const frame = findNode(canvas, 'frame:cycle:0');

    expect(frontCards.every((card) => (frontMatrix?.x ?? 0) + (frontMatrix?.width ?? 0) < card.x && card.y === frontMatrix?.y)).toBe(true);
    expect(backCards.every((card) => card.x + card.width < (backMatrix?.x ?? 0) && card.y === backMatrix?.y)).toBe(true);
    expect((frame?.y ?? 0) + (frame?.height ?? 0)).toBeGreaterThan((frontMatrix?.y ?? 0) + (frontMatrix?.height ?? 0));
    expect(frame?.x).toBeLessThan(frontMatrix?.x ?? 0);
    expect(frame?.cycleSize).toBe(2);
  });

  it('線另一端在外面的單元：用到這一層的排在上面，被這一層用到的排在下面', () => {
    const canvas = placeDependencyCanvas(createLevel(
      { 'Ims.Service/Orders': 0 },
      [
        { from: 'Ims.Api', to: 'Ims.Service/Orders', count: 85, kinds: { calls: 85 } },
        { from: 'Ims.Service/Orders', to: 'Ims.Core', count: 3, kinds: { calls: 3 } },
      ],
      { outside: [createUnit('Ims.Api'), createUnit('Ims.Core')] },
    ));
    const [api, orders, core] = ['Ims.Api', 'Ims.Service/Orders', 'Ims.Core'].map((id) => findNode(canvas, id));

    expect(api?.kind).toBe('outside');
    expect(api?.y).toBeLessThan(orders?.y ?? 0);
    expect(core?.y).toBeGreaterThan(orders?.y ?? 0);
  });

  it('同一列太多張卡時折成好幾行，每行最多六張', () => {
    const ranks = Object.fromEntries(Array.from({ length: 14 }, (_, index) => [`Class${String(index).padStart(2, '0')}`, 0]));
    const canvas = placeDependencyCanvas(createLevel(ranks, []));

    expect(new Set(listCards(canvas).map((node) => node.y)).size).toBe(3);
    expect(Math.min(...canvas.nodes.map((node) => node.x))).toBe(0);
  });

  it('一張卡往下連到好幾張卡時，要轉彎的線從同一點出去，先合成一條粗線再分開', () => {
    const canvas = placeDependencyCanvas(createLevel(
      { Api: 0, One: 1, Two: 1, Three: 1 },
      ['One', 'Two', 'Three'].map((to) => ({ from: 'Api', to, count: 1, kinds: { calls: 1 } })),
    ));
    const bent = canvas.edges.filter((edge) => edge.points.length > 2);
    const starts = new Set(bent.map((edge) => JSON.stringify(edge.points[0])));
    const sharedTrunk = canvas.trunks.find((trunk) => bent.every((edge) => trunk.edgeIds.includes(edge.id)));

    expect(bent).toHaveLength(2);
    expect(starts.size).toBe(1);
    expect(sharedTrunk?.count).toBe(2);
  });

  it('不同卡出去的線不合成粗線', () => {
    const canvas = placeDependencyCanvas(createLevel(
      { One: 0, Two: 0, Target: 1, Other: 1 },
      [{ from: 'One', to: 'Target', count: 1, kinds: { calls: 1 } }, { from: 'Two', to: 'Other', count: 1, kinds: { calls: 1 } }],
    ));

    expect(canvas.trunks).toEqual([]);
  });

  it('示範資料的最上層：前端在左、後端在右各自一框，資料庫和外部服務在兩框下面', () => {
    const map = parseViewData(demoText).architecture?.dependencies;
    const level = map && selectDependencyLevel(map, null);
    const canvas = level && placeDependencyCanvas(level);
    const empty: DependencyCanvas = { nodes: [], edges: [], trunks: [] };
    const frontendFrame = findNode(canvas ?? empty, 'frame:region:frontend');
    const backendFrame = findNode(canvas ?? empty, 'frame:region:backend');

    expect((frontendFrame?.x ?? 0) + (frontendFrame?.width ?? 0)).toBeLessThan(backendFrame?.x ?? 0);
    expect(findNode(canvas ?? empty, 'database')?.y).toBeGreaterThan((backendFrame?.y ?? 0) + (backendFrame?.height ?? 0));
    expect(canvas?.edges.some((edge) => edge.id === 'frontend:orders->backend:Shop.Api')).toBe(true);
  });

  it('前端和後端各排一欄，各自的第 0 列對齊，前後端之間只有跨區的線', () => {
    const level = createLevel({}, [
      { from: 'web', to: 'Api', count: 1, kinds: { requests: 1 } },
      { from: 'Api', to: 'Core', count: 1, kinds: { calls: 1 } },
    ], { cards: [
      { unit: createUnit('web', 'folder', 'frontend'), rank: 0, order: 0, isolated: false, expandable: true },
      { unit: createUnit('Api'), rank: 0, order: 0, isolated: false, expandable: true },
      { unit: createUnit('Core'), rank: 1, order: 0, isolated: false, expandable: true },
    ] });
    const canvas = placeDependencyCanvas(level);
    const [web, api, core] = ['web', 'Api', 'Core'].map((id) => findNode(canvas, id));

    expect(web?.y).toBe(api?.y);
    expect(web?.x).toBeLessThan(api?.x ?? 0);
    expect(core?.y).toBeGreaterThan(api?.y ?? 0);
    expect(canvas.nodes.filter((node) => node.kind === 'region').map((node) => node.region)).toEqual(['frontend', 'backend']);
  });

  it('跳層的線照樣畫出來，不穿過中間的卡', () => {
    const level = createLevel({ Api: 0, Service: 1, Core: 2 }, [
      { from: 'Api', to: 'Service', count: 1, kinds: { calls: 1 } },
      { from: 'Service', to: 'Core', count: 1, kinds: { calls: 1 } },
      { from: 'Api', to: 'Core', count: 1, kinds: { calls: 1 } },
    ]);
    const canvas = placeDependencyCanvas(level);
    const service = findNode(canvas, 'Service');
    const skip = canvas.edges.find((edge) => edge.id === 'Api->Core');

    expect(canvas.edges.map((edge) => edge.id)).toEqual(['Api->Service', 'Service->Core', 'Api->Core']);
    expect(skip?.points.every((point) => service === undefined || point.x <= service.x || point.x >= service.x + service.width || point.y <= service.y || point.y >= service.y + service.height)).toBe(true);
  });

  it('core 標成 isolated 的單元收在分區旁邊的一格，不排進上下層；後端放右邊、前端放左邊', () => {
    const level = createLevel({ Api: 0, Core: 1 }, [{ from: 'Api', to: 'Core', count: 1, kinds: { calls: 1 } }]);
    const shelved = (id: string, region: DependencyUnit['region']) => ({ unit: createUnit(id, 'folder', region), rank: 0, order: 0, isolated: true, expandable: true });
    const linkedWeb = { unit: createUnit('web', 'folder', 'frontend'), rank: 0, order: 0, isolated: false, expandable: true };
    const canvas = placeDependencyCanvas({ ...level, cards: [...level.cards, shelved('Analyzers', 'backend'), linkedWeb, shelved('styles', 'frontend')] });
    const [api, core, analyzers, web, styles] = ['Api', 'Core', 'Analyzers', 'web', 'styles'].map((id) => findNode(canvas, id));
    const backendShelf = findNode(canvas, 'frame:shelf:backend');
    const frontendShelf = findNode(canvas, 'frame:shelf:frontend');

    expect(backendShelf?.y).toBe(api?.y);
    expect(analyzers?.x).toBeGreaterThan((core?.x ?? 0) + (core?.width ?? 0));
    expect(styles?.x).toBeLessThan(web?.x ?? 0);
    expect(backendShelf !== undefined && analyzers !== undefined && analyzers.x >= backendShelf.x && analyzers.y + analyzers.height <= backendShelf.y + backendShelf.height).toBe(true);
    expect(frontendShelf?.region).toBe('frontend');
  });

  it('一層裡全部都是 isolated 時照一般的排法，不另外收一格', () => {
    const lone = (id: string) => ({ unit: createUnit(id), rank: 0, order: 0, isolated: true, expandable: true });
    const canvas = placeDependencyCanvas(createLevel({}, [], { cards: [lone('Rules'), lone('Checks')] }));

    expect(canvas.nodes.filter((node) => node.kind === 'shelf')).toEqual([]);
    expect(findNode(canvas, 'Rules')?.y).toBe(findNode(canvas, 'Checks')?.y);
  });

  it('一個循環的單元排在一起，外面一個框包住卡片和表格；循環裡的線只在表格，進出循環的線照樣畫', () => {
    const cycleCard = (id: string) => ({ unit: createUnit(id), rank: 0, cycle: 0, order: 0, isolated: false, expandable: true });
    const level = createLevel({}, [
      { from: 'Orders', to: 'Billing', count: 1, kinds: { calls: 1 }, in_cycle: true },
      { from: 'Billing', to: 'Orders', count: 1, kinds: { calls: 1 }, in_cycle: true },
      { from: 'Lone', to: 'Orders', count: 1, kinds: { calls: 1 } },
    ], { cards: [cycleCard('Orders'), { unit: createUnit('Lone'), rank: 0, order: 0, isolated: false, expandable: true }, cycleCard('Billing')] });
    const canvas = placeDependencyCanvas(level);
    const frame = findNode(canvas, 'frame:cycle:0');
    const inside = listCards(canvas).filter((node) => frame !== undefined && node.x >= frame.x && node.x + node.width <= frame.x + frame.width && node.y >= frame.y && node.y + node.height <= frame.y + frame.height);

    const matrix = findNode(canvas, 'matrix:cycle:0');

    expect(inside.map((node) => node.id).sort()).toEqual(['Billing', 'Orders']);
    expect(frame?.cycleSize).toBe(2);
    expect(matrix !== undefined && frame !== undefined && matrix.x >= frame.x && matrix.y + matrix.height <= frame.y + frame.height).toBe(true);
    expect(canvas.edges.map((edge) => edge.id)).toEqual(['Lone->Orders']);
  });
});
