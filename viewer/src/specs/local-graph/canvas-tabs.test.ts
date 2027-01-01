import { describe, expect, it } from 'vitest';
import { countFocusItems, selectCanvasTab } from '../../filter/canvas-tabs';

describe('功能：局部圖', () => {
  describe('規則：分頁版面第一次選東西會切到局部圖，全部清掉就回到地圖', () => {
    it('選第一張卡，切到局部圖', () => {
      expect(selectCanvasTab('map', 0, 1)).toBe('focus');
    });

    it('回地圖再多選幾張，留在地圖', () => {
      expect(selectCanvasTab('map', 1, 2)).toBe('map');
    });

    it('在局部圖裡增減選取，留在局部圖', () => {
      expect(selectCanvasTab('focus', 2, 3)).toBe('focus');
      expect(selectCanvasTab('focus', 3, 1)).toBe('focus');
    });

    it('選取全部清掉，回到地圖', () => {
      expect(selectCanvasTab('focus', 2, 0)).toBe('map');
    });

    it('沒勾路線時，分頁的數字是選了幾張卡', () => {
      expect(countFocusItems(0, 3)).toBe(3);
    });
  });
});
