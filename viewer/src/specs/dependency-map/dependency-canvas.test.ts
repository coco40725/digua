import { describe, expect, it } from 'vitest';
import demoText from '../../../demo/report.json?raw';
import { selectDependencyLevel, type DependencyLevelView } from '../../filter/dependency-level';
import type { DependencyEdge, DependencyUnit } from '../../view-data/architecture';
import { parseViewData } from '../../view-data/parse-view-data';
import { DEPENDENCY_CARD_HEIGHT, DEPENDENCY_REGION_TOP, type DependencyCanvas } from '../../layout/dependency-canvas';
import { placeDependencyCanvas } from '../../layout/dependency-edges';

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

describe('功能：相依地圖', () => {
  describe('規則：打開系統架構先看到相依地圖，前端在左、後端在右，資料庫和外部服務在下面', () => {
    it('前端框在後端框左邊，資料庫在後端框下面', () => {
      const map = parseViewData(demoText).architecture?.dependencies;
      const level = map && selectDependencyLevel(map, null);
      const canvas = level && placeDependencyCanvas(level);
      const empty: DependencyCanvas = { nodes: [], edges: [] };
      const frontendFrame = findNode(canvas ?? empty, 'frame:region:frontend');
      const backendFrame = findNode(canvas ?? empty, 'frame:region:backend');

      expect((frontendFrame?.x ?? 0) + (frontendFrame?.width ?? 0)).toBeLessThan(backendFrame?.x ?? 0);
      expect(findNode(canvas ?? empty, 'database')?.y).toBeGreaterThan((backendFrame?.y ?? 0) + (backendFrame?.height ?? 0));
      expect(canvas?.edges.some((edge) => edge.id === 'frontend:orders->backend:Shop.Api')).toBe(true);
    });

    it('前端和後端的第一列對齊', () => {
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
  });

  describe('規則：用別人的排上面，被用的排下面', () => {
    it('`Ims.Api` 在最上面，`Ims.Core` 在最下面', () => {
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

    it('資料庫和外部服務一律排最下面，違反邊界規則的線另外標', () => {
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

    it('用到這一層的外面單元排上面，被這一層用到的排下面', () => {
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
  });

  describe('規則：沒跟別人相連的單元收在旁邊一格，不排進上下層', () => {
    it('後端的放右邊、前端的放左邊', () => {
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

    it('整層都沒有相連時照一般排法，不另外收', () => {
      const lone = (id: string) => ({ unit: createUnit(id), rank: 0, order: 0, isolated: true, expandable: true });
      const canvas = placeDependencyCanvas(createLevel({}, [], { cards: [lone('Rules'), lone('Checks')] }));

      expect(canvas.nodes.filter((node) => node.kind === 'shelf')).toEqual([]);
      expect(findNode(canvas, 'Rules')?.y).toBe(findNode(canvas, 'Checks')?.y);
    });
  });

  describe('規則：線不穿過卡片，也不壓到框的標題', () => {
    it('跳過中間一層的線照樣畫，從旁邊繞過去', () => {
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
  });

  describe('規則：分得出每條線從哪張卡到哪張卡', () => {
    it('同一張卡往下連三張，會轉彎的線先共用一段再分開', () => {
      const canvas = placeDependencyCanvas(createLevel(
        { Api: 0, One: 1, Two: 1, Three: 1 },
        ['One', 'Two', 'Three'].map((to) => ({ from: 'Api', to, count: 1, kinds: { calls: 1 } })),
      ));
      const bent = canvas.edges.filter((edge) => edge.points.length > 2);
      const starts = new Set(bent.map((edge) => JSON.stringify(edge.points[0])));
      const firstTurnXs = new Set(bent.map((edge) => edge.points[1]?.x));

      expect(bent).toHaveLength(2);
      expect(starts.size).toBe(1);
      expect(firstTurnXs.size).toBe(1);
    });
  });

  describe('規則：一列最多六張卡，多的往下排', () => {
    it('14 張卡排成三列', () => {
      const ranks = Object.fromEntries(Array.from({ length: 14 }, (_, index) => [`Class${String(index).padStart(2, '0')}`, 0]));
      const canvas = placeDependencyCanvas(createLevel(ranks, []));

      expect(new Set(listCards(canvas).map((node) => node.y)).size).toBe(3);
      expect(Math.min(...canvas.nodes.map((node) => node.x))).toBe(0);
    });
  });
});
