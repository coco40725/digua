import { describe, expect, it } from 'vitest';
import type { CardModel, RegionBox } from '../../view-data/card-model';
import { computeStartCorner, EDGE_GAP } from '../../layout/start-corner';

const placeCard = (id: string, left: number, top: number, changed = false) => ({ id, x: left, y: top, changed }) as CardModel;

const frontend = placeCard('front', 0, 400);
const services = placeCard('services', 1200, 0);
const deepChange = placeCard('change', 2000, 1800, true);

describe('功能：MR 審核的畫布', () => {
  describe('規則：打開畫布時從改動的卡附近看起', () => {
    it('改動的卡靠左上，留一點空間看旁邊', () => {
      const corner = computeStartCorner([frontend, services, deepChange], [], deepChange, 0.5);

      expect(corner).toEqual({ x: EDGE_GAP - (2000 - 240) * 0.5, y: EDGE_GAP - (1800 - 240) * 0.5 });
    });

    it('改動的卡本來就在角落，不會超出整張圖', () => {
      const nearChange = placeCard('near', 100, 450, true);

      expect(computeStartCorner([frontend, services, nearChange], [], nearChange, 1)).toEqual({ x: EDGE_GAP, y: EDGE_GAP - 210 });
    });

    it('前端整個收成框時，也不會被推出畫面', () => {
      const collapsedFrontend = { region: 'frontend', level: 2, x: -600, y: 0, width: 500, height: 400, empty: true } as RegionBox;

      expect(computeStartCorner([services], [collapsedFrontend], undefined, 1)).toEqual({ x: EDGE_GAP + 600, y: EDGE_GAP });
    });

    it('前端那一欄很寬，也不會停在空白的地方', () => {
      const wideColumn = { region: 'frontend', x: -3000, y: -200, width: 8000, height: 900, empty: false } as RegionBox;
      const topGroup = { region: 'backend', level: 0, x: -2000, y: -100, width: 6000, height: 900, empty: false } as RegionBox;

      expect(computeStartCorner([frontend, services], [wideColumn, topGroup], undefined, 1)).toEqual({ x: EDGE_GAP + 48, y: EDGE_GAP + 48 });
    });
  });
});
