import { describe, expect, it } from 'vitest';
import demoText from '../../../demo/report.json?raw';
import { buildSchemaCanvas } from '../../layout/schema-canvas';
import { parseViewData } from '../../view-data/parse-view-data';

const report = parseViewData(demoText);

describe('功能：資料庫關聯圖', () => {
  describe('規則：選一張表，左邊是它參照的，右邊是參照它的', () => {
    it('只留它和外鍵連到的表', () => {
      const tables = buildSchemaCanvas(report, 'shop.payments').cards.map((card) => card.title);

      expect(tables.sort()).toEqual(['shop.orders', 'shop.payments']);
    });

    it('MR 審核打開好幾張表時，被參照的也排左邊', () => {
      const canvas = buildSchemaCanvas(report, 'shop.orders');
      const xOf = (table: string) => canvas.cards.find((card) => card.id === `table:${table}`)?.x ?? -1;

      expect(xOf('shop.customers')).toBeLessThan(xOf('shop.orders'));
      expect(xOf('shop.orders')).toBeLessThan(xOf('shop.order_items'));
      expect(canvas.cards.find((card) => card.id === 'table:shop.orders')?.members.find((row) => row.label === 'total')?.tone).toBe('write');
    });
  });
});
