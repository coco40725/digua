import { describe, expect, it } from 'vitest';
import { computeAnchoredViewport, createAnchor } from '../../layout/viewport-anchor';

describe('功能：MR 審核的畫布', () => {
  describe('規則：展開或收起時，剛點的那張卡留在原位', () => {
    it('其他卡片重新排過，點的那張在螢幕上不動', () => {
      const anchor = createAnchor('ts:List', { x: 400, y: 300 }, { x: -100, y: 50, zoom: 0.8 }, 0);
      const viewport = computeAnchoredViewport(anchor, { x: 1200, y: 80 }, 0.8);

      expect(1200 * viewport.zoom + viewport.x).toBeCloseTo(anchor.screen.x);
      expect(80 * viewport.zoom + viewport.y).toBeCloseTo(anchor.screen.y);
    });
  });
});
