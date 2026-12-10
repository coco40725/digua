import { describe, expect, it } from 'vitest';
import demoText from '../../demo/report.json?raw';
import { selectDependencyLevel, type DependencyLevelView } from '../filter/dependency-level';
import type { DependencyEdge, DependencyUnit } from '../view-data/architecture';
import { parseViewData } from '../view-data/parse-view-data';
import { DEPENDENCY_CARD_HEIGHT, placeDependencyCanvas } from './dependency-canvas';

const createUnit = (id: string, kind: DependencyUnit['kind'] = 'project', region: DependencyUnit['region'] = 'backend'): DependencyUnit => ({ id, name: id, kind, region, class_count: 3 });

function createLevel(ranks: Record<string, number>, edges: DependencyEdge[], extra: Partial<DependencyLevelView> = {}): DependencyLevelView {
  return {
    trail: [],
    cards: Object.entries(ranks).map(([id, rank]) => ({ unit: createUnit(id), rank, expandable: true })),
    outside: [],
    externals: [],
    edges,
    cycles: [],
    ...extra,
  };
}

const findNode = (canvas: ReturnType<typeof placeDependencyCanvas>, id: string) => canvas.nodes.find((node) => node.id === id);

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
    expect(apiToService?.path).toMatch(new RegExp(`^M [\\d.]+ ${DEPENDENCY_CARD_HEIGHT} C`));
    expect(apiToService?.tone).toBe('plain');
  });

  it('外部群組一律排在最下面，線標 external；違反分層和循環各有自己的 tone', () => {
    const level = createLevel(
      { 'Ims.Api': 0, 'Ims.Core': 1 },
      [
        { from: 'Ims.Api', to: 'Ims.Core', count: 2, kinds: { calls: 2 } },
        { from: 'Ims.Core', to: 'database', count: 3, kinds: { reads: 3 }, violation: true },
        { from: 'Ims.Api', to: 'database', count: 1, kinds: { writes: 1 }, in_cycle: true },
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
      ['Ims.Api->database', 'cycle'],
      ['Ims.Core->http', 'external'],
    ]);
  });

  it('同一列的循環：往右的線從上面繞，往左的線從下面繞，兩條不疊在一起', () => {
    const canvas = placeDependencyCanvas(createLevel(
      { Orders: 0, Billing: 0 },
      [
        { from: 'Orders', to: 'Billing', count: 2, kinds: { calls: 2 }, in_cycle: true },
        { from: 'Billing', to: 'Orders', count: 1, kinds: { calls: 1 }, in_cycle: true },
      ],
    ));
    const [left, right] = [...canvas.nodes].sort((one, other) => one.x - other.x);
    const rightward = canvas.edges.find((edge) => edge.edge.from === left?.id);
    const leftward = canvas.edges.find((edge) => edge.edge.from === right?.id);

    expect(rightward?.label.y).toBeLessThan(0);
    expect(leftward?.label.y).toBeGreaterThan(DEPENDENCY_CARD_HEIGHT);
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

    expect(new Set(canvas.nodes.map((node) => node.y)).size).toBe(3);
    expect(Math.min(...canvas.nodes.map((node) => node.x))).toBe(0);
  });

  it('一張卡連出好幾條線時，起點沿著底邊分開，不擠在同一點', () => {
    const canvas = placeDependencyCanvas(createLevel(
      { Api: 0, One: 1, Two: 1, Three: 1 },
      ['One', 'Two', 'Three'].map((to) => ({ from: 'Api', to, count: 1, kinds: { calls: 1 } })),
    ));
    const starts = canvas.edges.map((edge) => edge.path.split(' ')[1]);

    expect(new Set(starts).size).toBe(3);
  });

  it('示範資料的最上層：前端資料夾在上，Shop.Api 在下，資料庫和外部服務在最底下', () => {
    const map = parseViewData(demoText).architecture?.dependencies;
    const level = map && selectDependencyLevel(map, null);
    const canvas = level && placeDependencyCanvas(level);
    const backend = canvas && findNode(canvas, 'backend:Shop.Api');
    const frontendTops = canvas?.nodes.filter((node) => node.unit?.region === 'frontend').map((node) => node.y) ?? [];

    expect(Math.max(...frontendTops)).toBeLessThan(backend?.y ?? 0);
    expect(findNode(canvas ?? { nodes: [], edges: [] }, 'database')?.y).toBeGreaterThan(backend?.y ?? 0);
    expect(canvas?.edges.find((edge) => edge.id === 'frontend:orders->backend:Shop.Api')?.edge.count).toBe(3);
  });
});
