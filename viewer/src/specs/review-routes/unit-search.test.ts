import { describe, expect, it } from 'vitest';
import { filterUnits } from '../../filter/unit-search';
import type { ImpactPath, ReviewUnit } from '../../view-data/review-units';

const createUnit = (title: string, names: string[]): ReviewUnit => ({ key: title, kind: 'page', title, isTest: false, changeKeys: [], tables: [], paths: [{ names } as ImpactPath] });
const UNITS = [createUnit('/orders', ['OrderPage', 'OrderController.Update']), createUnit('/Checkout', ['CheckoutPage', 'PaymentService.Charge'])];
const searchTitles = (query: string) => filterUnits(UNITS, query).map((unit) => unit.title);

describe('功能：MR 審核的路徑', () => {
  describe('規則：清單可以打字找，網址或路徑上的方法名稱符合就留下，不分大小寫', () => {
    it('打 `check` 留下 `/Checkout`，打 `update` 留下會走到 `OrderController.Update` 的 `/orders`', () => {
      expect(searchTitles(' check ')).toEqual(['/Checkout']);
      expect(searchTitles('update')).toEqual(['/orders']);
    });

    it('沒打字就全部列出，都不符合就一個也不列', () => {
      expect(searchTitles('  ')).toEqual(['/orders', '/Checkout']);
      expect(searchTitles('refund')).toEqual([]);
    });
  });
});
