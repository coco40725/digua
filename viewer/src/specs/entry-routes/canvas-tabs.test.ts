import { describe, expect, it } from 'vitest';
import { countFocusItems, selectCanvasTab } from '../../filter/canvas-tabs';

describe('功能：入口清單和路線', () => {
  describe('規則：分頁版面勾了路線，自動切到局部圖，分頁寫出幾條', () => {
    it('勾第一條時切到局部圖', () => {
      expect(selectCanvasTab('map', countFocusItems(0, 0), countFocusItems(1, 0))).toBe('focus');
    });

    it('有勾路線時，分頁的數字是路線條數', () => {
      expect(countFocusItems(2, 0)).toBe(2);
      expect(countFocusItems(1, 3)).toBe(1);
    });
  });
});
