import { describe, expect, it } from 'vitest';
import demoText from '../../demo/report.json?raw';
import mockText from '../../demo/mock-extensions.json?raw';
import { groupPaths } from './path-groups';
import { buildReviewCanvas } from './review-canvas';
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

describe('groupPaths', () => {
  it('頁面的路徑依送出的請求分成資料夾，只在前端的另外一組', () => {
    const editPage = units.page[0];
    const labels = editPage ? groupPaths(editPage, report).map((group) => group.label) : [];

    expect(labels).toContain('PUT /orders/{id}');
    expect(labels).toContain('Query.order');
    expect(labels).toContain('只在前端');
    expect(new Set(labels).size).toBe(labels.length);
  });
});

describe('buildReviewCanvas', () => {
  const unit = units.page[0];
  const enabledPathKeys = new Set(unit?.paths.map((path) => path.key));

  it('方法依類別收成卡片，改動的方法那一列帶改動種類', () => {
    const canvas = unit && buildReviewCanvas({ report, changes, unit, enabledPathKeys, expandedCards: new Set(), regionDepths: { frontend: 99, backend: 99 } });
    const repository = canvas?.cards.find((card) => card.title === 'OrderRepository');

    expect(new Set(canvas?.cards.map((card) => card.region))).toEqual(new Set(['frontend', 'backend', 'database', 'external']));
    expect(repository?.members.find((row) => row.label === 'LoadAsync')?.note).toBe('修改');
    expect(canvas?.edges.some((edge) => edge.kind === 'writes')).toBe(true);
  });

  it('只勾只在前端的路徑、收到最淺時，收起的檔案不會讓後端區多出空的一欄', () => {
    const isFrontendOnly = (symbolIds: readonly string[]) => symbolIds.length >= 3 && symbolIds.every((symbolId) => symbolId.startsWith('ts:'));
    const owner = units.page.find((candidate) => candidate.paths.some((path) => isFrontendOnly(path.symbolIds)));
    const frontendPaths = owner?.paths.filter((path) => isFrontendOnly(path.symbolIds)) ?? [];
    const canvas = owner && buildReviewCanvas({
      report, changes, unit: owner, enabledPathKeys: new Set(frontendPaths.map((path) => path.key)), expandedCards: new Set(), regionDepths: { frontend: 0, backend: 0 },
    });

    expect(frontendPaths.length).toBeGreaterThan(0);
    expect(canvas?.regions.find((box) => box.region === 'backend')?.empty).toBe(true);
  });

  it('滑過一條路徑時，不在這條路徑上的列變淡', () => {
    const focused = unit?.paths[0];
    const canvas = unit && focused && buildReviewCanvas({ report, changes, unit, enabledPathKeys, focusedPathKey: focused.key, expandedCards: new Set() });
    const lit = canvas?.cards.flatMap((card) => card.members).filter((row) => !row.dimmed && !row.id.startsWith('col:')).map((row) => row.id) ?? [];

    expect(lit.length).toBeGreaterThan(0);
    expect(lit.every((id) => focused?.symbolIds.includes(id))).toBe(true);
  });
});

describe('假資料：外部服務、資料表結構、系統架構', () => {
  const withMock = parseReport(JSON.stringify({ ...report, ...JSON.parse(mockText) }));
  const mockChanges = mergeSignatureChanges(withMock);
  const mockUnits = buildReviewUnits(withMock, mockChanges);

  it('外部服務在後端正下方，卡片對齊呼叫它的類別，推測的用虛線', () => {
    const unit = mockUnits.page[0];
    const canvas = unit && buildReviewCanvas({ report: withMock, changes: mockChanges, unit, enabledPathKeys: new Set(unit.paths.map((path) => path.key)), expandedCards: new Set() });
    const backend = canvas?.regions.find((box) => box.region === 'backend');
    const external = canvas?.regions.find((box) => box.key === 'external-backend');
    const xOf = (id: string) => canvas?.cards.find((card) => card.id === id)?.x;

    expect(external?.x).toBe(backend?.x);
    expect(external?.y).toBeGreaterThan((backend?.y ?? 0) + (backend?.height ?? 0));
    expect(xOf('external:notification-service')).toBe(xOf('cs:Shop.Api.Orders.OrderService'));
    expect(canvas?.cards.find((card) => card.id === 'external:GCS shop-audit-archive')?.dashed).toBe(true);
  });

  it('前端直接呼叫的外部服務放在前端下方，跟後端呼叫的分開', () => {
    const unit = mockUnits.page[0];
    const canvas = unit && buildReviewCanvas({ report: withMock, changes: mockChanges, unit, enabledPathKeys: new Set(unit.paths.map((path) => path.key)), expandedCards: new Set() });
    const frontend = canvas?.regions.find((box) => box.region === 'frontend');
    const frontendExternal = canvas?.regions.find((box) => box.key === 'external-frontend');
    const sentry = canvas?.cards.find((card) => card.id === 'external:Sentry');

    expect(frontendExternal?.x).toBe(frontend?.x);
    expect(sentry?.y).toBeGreaterThan(frontendExternal?.y ?? 0);
    expect(sentry?.x).toBeLessThan((frontend?.x ?? 0) + (frontend?.width ?? 0));
  });

  it('完整結構展開在資料庫右邊，對齊原本那張表，打開兩張不重疊', () => {
    const unit = mockUnits.page[0];
    const canvas = unit && buildReviewCanvas({
      report: withMock, changes: mockChanges, unit, enabledPathKeys: new Set(unit.paths.map((path) => path.key)), expandedCards: new Set(),
      openedTables: ['shop.order_audit', 'shop.order_items'],
    });
    const database = canvas?.regions.find((box) => box.region === 'database');
    const cardOf = (id: string) => canvas?.cards.find((card) => card.id === id);
    const audit = cardOf('structure:shop.order_audit');
    const orderItems = cardOf('structure:shop.order_items');

    expect(audit?.x).toBeGreaterThan((database?.x ?? 0) + (database?.width ?? 0));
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
