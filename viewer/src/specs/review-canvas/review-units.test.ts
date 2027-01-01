import { describe, expect, it } from 'vitest';
import demoText from '../../../demo/report.json?raw';
import type { LayoutGroup } from '../../view-data/layout-groups';
import { buildReviewStructure } from '../../layout/review-canvas';
import { addStructureCards } from '../../layout/structure-cards';
import { parseViewData } from '../../view-data/parse-view-data';
import { listReviewChanges } from '../../view-data/review-changes';
import { buildReviewUnits } from '../../view-data/review-units';

const report = parseViewData(demoText);
const changes = listReviewChanges(report);
const units = buildReviewUnits(report);

function listGroupCards(group: LayoutGroup | undefined): string[] {
  return (group?.children ?? []).flatMap((child) => (typeof child === 'string' ? [child] : listGroupCards(child)));
}

const unit = units.page[0];
const enabledPathKeys = new Set(unit?.paths.map((path) => path.key));
const buildAll = (regionDepths = { frontend: 99, backend: 99 }) => unit && buildReviewStructure({ report, changes, unit, enabledPathKeys, expandedCards: new Set(), regionDepths });

const mockUnit = units.page[0];
const buildMock = () => mockUnit && buildReviewStructure({ report, changes, unit: mockUnit, enabledPathKeys: new Set(mockUnit.paths.map((path) => path.key)), expandedCards: new Set(), regionDepths: { frontend: 99, backend: 99 } });

describe('功能：MR 審核的畫布', () => {
  describe('規則：方法照類別收成一張卡，改動的方法標出新增、修改或刪除', () => {
    it('改動的方法那一列標「修改」，卡片放進前端、後端或資料庫的區塊', () => {
      const structure = buildAll();
      const repository = structure?.cards.find((card) => card.title === 'OrderRepository');
      const backendGroup = structure?.groups.find((group) => group.region === 'backend');

      expect(repository?.members.find((row) => row.label === 'LoadAsync')?.note).toBe('修改');
      expect(listGroupCards(backendGroup)).toContain(repository?.id);
      expect(structure?.edges.some((edge) => edge.kind === 'writes')).toBe(true);
    });
  });

  describe('規則：收起卡片不會留下斷掉的線', () => {
    it('全部收到最淺，每條線兩端都有卡，沒有自己連自己的線', () => {
      const structure = buildAll({ frontend: 0, backend: 0 });
      const cardIds = new Set(structure?.cards.map((card) => card.id));

      expect(structure?.edges.length).toBeGreaterThan(0);
      expect(structure?.edges.every((edge) => cardIds.has(edge.source) && cardIds.has(edge.target) && edge.source !== edge.target)).toBe(true);
    });

    it('後端收起來，寫入資料表的線改從收起的那張卡出發', () => {
      const structure = buildAll({ frontend: 99, backend: 0 });
      const regionOf = (cardId: string) => structure?.cards.find((card) => card.id === cardId)?.region;
      const writeSources = structure?.edges.filter((edge) => edge.kind === 'writes').map((edge) => edge.source) ?? [];

      expect(writeSources.length).toBeGreaterThan(0);
      expect(writeSources.every((source) => regionOf(source) === 'backend')).toBe(true);
    });
  });

  describe('規則：前端打到同一張後端卡的線只畫一條', () => {
    it('前端一張卡打後端同一張卡好幾次，只有一條線', () => {
      const structure = buildAll();
      const requests = structure?.edges.filter((edge) => edge.kind === 'requests') ?? [];
      const ends = requests.map((edge) => `${edge.source}|${edge.sourceHandle}>${edge.target}`);

      expect(requests.length).toBeGreaterThan(0);
      expect(requests.every((edge) => edge.targetHandle === 'in')).toBe(true);
      expect(new Set(ends).size).toBe(ends.length);
    });
  });

  describe('規則：外部服務放在外部服務區，推測出來的卡用虛線框', () => {
    it('`Sentry` 是推測出來的，用虛線框；確定的 `GCS shop-audit-archive` 用實線', () => {
      const structure = buildMock();
      const externalGroup = structure?.groups.find((group) => group.region === 'external');
      const archive = structure?.cards.find((card) => card.id === 'external:GCS shop-audit-archive');
      const sentry = structure?.cards.find((card) => card.id === 'external:Sentry');

      expect(externalGroup?.children).toContain('external:notification-service');
      expect(archive?.dashed).toBe(false);
      expect(sentry?.dashed).toBe(true);
    });
  });

  describe('規則：在畫布上打開資料表結構，排在資料庫右邊', () => {
    it('打開兩張表，兩張結構對齊原本的表，不重疊', () => {
      const structure = buildMock();
      const regionLeft: Record<string, number> = { frontend: 0, backend: 400, database: 800, external: 1200 };
      const cards = (structure?.cards ?? []).map((card, index) => ({ ...card, x: (regionLeft[card.region] ?? 0) + 24, y: index * 120 }));
      const regions = (structure?.groups ?? []).map((group) => ({ region: group.region, x: regionLeft[group.region] ?? 0, y: 0, width: 380, height: 2000, empty: false }));
      const canvas = addStructureCards({ cards, edges: [], regions }, report, ['shop.order_audit', 'shop.order_items']);
      const cardOf = (id: string) => canvas.cards.find((card) => card.id === id);
      const audit = cardOf('structure:shop.order_audit');
      const orderItems = cardOf('structure:shop.order_items');

      expect(audit?.x).toBeGreaterThan(800 + 380);
      expect(audit?.y).toBe(cardOf('table:shop.order_audit')?.y);
      expect(audit?.members.map((row) => row.label)).toContain('recorded_at');
      expect(orderItems?.y).toBeGreaterThanOrEqual((audit?.y ?? 0) + (audit?.height ?? 0));
      expect(cardOf('table:shop.order_audit')?.structure).toBe('open');
    });
  });
});
