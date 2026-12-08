import { describe, expect, it } from 'vitest';
import demoText from '../../demo/report.json?raw';
import mockText from '../../demo/mock-extensions.json?raw';
import { groupPaths } from './path-groups';
import { buildReviewStructure } from './review-canvas';
import { addStructureCards } from './structure-cards';
import { buildSchemaCanvas } from './schema-canvas';
import { parseReport } from './parse-report';
import { mergeSignatureChanges } from './review-changes';
import { buildReviewUnits, countCountedUnits } from './review-units';
import { describeUnitCaption, describeUnitCounts } from './unit-summary';

const report = parseReport(demoText);
const changes = mergeSignatureChanges(report);
const units = buildReviewUnits(report, changes);

describe('mergeSignatureChanges', () => {
  it('同一個檔案裡同名方法一刪一增，合併成一筆簽章改變', () => {
    const loads = changes.filter((change) => change.name === 'OrderRepository.LoadAsync');

    expect(loads).toHaveLength(1);
    expect(loads[0]?.kind).toBe('signature');
    expect(loads[0]?.symbolIds).toHaveLength(2);
    expect(changes).toHaveLength(report.changes.length - 1);
  });
});

describe('buildReviewUnits', () => {
  it('測試檔宣告的路由標成測試、排在最後、不算進頁面數', () => {
    expect(units.page.at(-1)?.title).toBe('/*');
    expect(units.page.at(-1)?.isTest).toBe(true);
    expect(countCountedUnits(units.page)).toBe(units.page.length - 1);
  });

  it('頁面依走到的改動數排序，數字跟說明文字一致', () => {
    const [first] = units.page;

    expect(first?.title).toBe('/orders/:id/edit');
    expect(first && describeUnitCounts(first)).toBe(`走到 ${first?.changeKeys.length} 個改動 · 寫入 3 張表`);
    expect(first && describeUnitCaption(first)).toContain(`會走到 ${first?.changeKeys.length} 個改動`);
  });

  it('簽章改變的兩條同名路徑只留一條', () => {
    const labels = units.page[0]?.paths.map((path) => path.label) ?? [];

    expect(new Set(labels).size).toBe(labels.length);
  });
});

describe('路徑：一支 API 一條', () => {
  const editPage = units.page.find((unit) => unit.title === '/orders/:id/edit');

  it('頁面的路徑是它打的 API，名稱取根欄位或 HTTP 路由', () => {
    const labels = editPage?.paths.map((path) => path.label) ?? [];

    expect(labels).toEqual(expect.arrayContaining(['PUT /orders/{id}', 'Query.order', 'Mutation.updateOrder']));
    expect(editPage?.paths.every((path) => path.routeKind === 'api')).toBe(true);
  });

  it('API 路徑從頁面一路走到後端和資料表', () => {
    const put = editPage?.paths.find((path) => path.label === 'PUT /orders/{id}');
    const edgeKinds = new Set(put?.edges?.map((edge) => edge.kind));

    expect(edgeKinds).toEqual(expect.objectContaining(new Set(['renders', 'requests', 'calls', 'writes'])));
    expect(put?.symbolIds.some((symbolId) => symbolId.startsWith('ts:'))).toBe(true);
    expect(put?.symbolIds.some((symbolId) => symbolId.startsWith('cs:'))).toBe(true);
  });

  it('清單依路徑種類分組，每條路徑自己一列', () => {
    const groups = editPage ? groupPaths(editPage) : [];

    expect(groups.map((group) => group.label)).toEqual(['API']);
    expect(groups[0]?.clusters.every((cluster) => cluster.entries.length === 1)).toBe(true);
  });
});

describe('buildReviewStructure', () => {
  const unit = units.page[0];
  const enabledPathKeys = new Set(unit?.paths.map((path) => path.key));
  const buildAll = (regionDepths = { frontend: 99, backend: 99 }) => unit && buildReviewStructure({ report, changes, unit, enabledPathKeys, expandedCards: new Set(), regionDepths });

  it('方法依類別收成卡片，改動的方法那一列帶改動種類，卡片依區放進群組', () => {
    const structure = buildAll();
    const repository = structure?.cards.find((card) => card.title === 'OrderRepository');
    const backendGroup = structure?.groups.find((group) => group.region === 'backend');

    expect(repository?.members.find((row) => row.label === 'LoadAsync')?.note).toBe('修改');
    expect(backendGroup?.children).toContain(repository?.id);
    expect(structure?.edges.some((edge) => edge.kind === 'writes')).toBe(true);
  });

  it('收到最淺時，每條線兩端都是畫出來的卡片，也不會自己連自己', () => {
    const structure = buildAll({ frontend: 0, backend: 0 });
    const cardIds = new Set(structure?.cards.map((card) => card.id));

    expect(structure?.edges.length).toBeGreaterThan(0);
    expect(structure?.edges.every((edge) => cardIds.has(edge.source) && cardIds.has(edge.target) && edge.source !== edge.target)).toBe(true);
  });

  it('後端收起來時，寫入資料表的線改從收起的那張卡出發', () => {
    const structure = buildAll({ frontend: 99, backend: 0 });
    const regionOf = (cardId: string) => structure?.cards.find((card) => card.id === cardId)?.region;
    const writeSources = structure?.edges.filter((edge) => edge.kind === 'writes').map((edge) => edge.source) ?? [];

    expect(writeSources.length).toBeGreaterThan(0);
    expect(writeSources.every((source) => regionOf(source) === 'backend')).toBe(true);
  });

  it('前端打到後端的線接到卡片本身，同一對卡片只畫一條', () => {
    const structure = buildAll();
    const requests = structure?.edges.filter((edge) => edge.kind === 'requests') ?? [];
    const ends = requests.map((edge) => `${edge.source}|${edge.sourceHandle}>${edge.target}`);

    expect(requests.length).toBeGreaterThan(0);
    expect(requests.every((edge) => edge.targetHandle === 'in')).toBe(true);
    expect(new Set(ends).size).toBe(ends.length);
  });

  it('滑過一條路徑時，不在這條路徑上的列變淡', () => {
    const focused = unit?.paths[0];
    const structure = unit && focused && buildReviewStructure({ report, changes, unit, enabledPathKeys, focusedPathKey: focused.key, expandedCards: new Set(), regionDepths: { frontend: 99, backend: 99 } });
    const lit = structure?.cards.flatMap((card) => card.members).filter((row) => !row.dimmed && !row.id.startsWith('col:')).map((row) => row.id) ?? [];

    expect(lit.length).toBeGreaterThan(0);
    expect(lit.every((id) => focused?.symbolIds.includes(id))).toBe(true);
  });
});

describe('假資料：外部服務、資料表結構', () => {
  const withMock = parseReport(JSON.stringify({ ...report, ...JSON.parse(mockText) }));
  const mockChanges = mergeSignatureChanges(withMock);
  const mockUnits = buildReviewUnits(withMock, mockChanges);
  const mockUnit = mockUnits.page[0];
  const buildMock = () => mockUnit && buildReviewStructure({ report: withMock, changes: mockChanges, unit: mockUnit, enabledPathKeys: new Set(mockUnit.paths.map((path) => path.key)), expandedCards: new Set(), regionDepths: { frontend: 99, backend: 99 } });

  it('外部服務放進外部服務群組，推測的用虛線', () => {
    const structure = buildMock();
    const externalGroup = structure?.groups.find((group) => group.region === 'external');
    const archive = structure?.cards.find((card) => card.id === 'external:GCS shop-audit-archive');

    expect(externalGroup?.children).toContain('external:notification-service');
    expect(archive?.dashed).toBe(true);
  });

  it('完整結構展開在資料庫右邊，對齊原本那張表，打開兩張不重疊', () => {
    const structure = buildMock();
    const regionLeft: Record<string, number> = { frontend: 0, backend: 400, database: 800, external: 1200 };
    const cards = (structure?.cards ?? []).map((card, index) => ({ ...card, x: (regionLeft[card.region] ?? 0) + 24, y: index * 120 }));
    const regions = (structure?.groups ?? []).map((group) => ({ region: group.region, x: regionLeft[group.region] ?? 0, y: 0, width: 380, height: 2000, empty: false }));
    const canvas = addStructureCards({ cards, edges: [], regions }, withMock, ['shop.order_audit', 'shop.order_items']);
    const cardOf = (id: string) => canvas.cards.find((card) => card.id === id);
    const audit = cardOf('structure:shop.order_audit');
    const orderItems = cardOf('structure:shop.order_items');

    expect(audit?.x).toBeGreaterThan(800 + 380);
    expect(audit?.y).toBe(cardOf('table:shop.order_audit')?.y);
    expect(audit?.members.map((row) => row.label)).toContain('recorded_at');
    expect(orderItems?.y).toBeGreaterThanOrEqual((audit?.y ?? 0) + (audit?.height ?? 0));
    expect(cardOf('table:shop.order_audit')?.structure).toBe('open');
  });

  it('資料表結構依外鍵由左到右排，被參照的表在左邊', () => {
    const canvas = buildSchemaCanvas(withMock);
    const xOf = (table: string) => canvas.cards.find((card) => card.id === `table:${table}`)?.x ?? -1;

    expect(xOf('shop.customers')).toBeLessThan(xOf('shop.orders'));
    expect(xOf('shop.orders')).toBeLessThan(xOf('shop.order_items'));
    expect(canvas.cards.find((card) => card.id === 'table:shop.orders')?.members.find((row) => row.label === 'total')?.tone).toBe('write');
  });

  it('單獨看一張表時，只留它和外鍵連到的表', () => {
    const tables = buildSchemaCanvas(withMock, 'shop.payments').cards.map((card) => card.title);

    expect(tables.sort()).toEqual(['shop.orders', 'shop.payments']);
  });
});
