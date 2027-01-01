import { describe, expect, it } from 'vitest';
import type { CardModel, RegionBox } from '../../view-data/card-model';
import { computeStartCorner, EDGE_GAP } from '../../layout/start-corner';

const placeCard = (id: string, left: number, top: number, changed = false) => ({ id, x: left, y: top, changed }) as CardModel;

const frontend = placeCard('front', 0, 400);
const services = placeCard('services', 1200, 0);

describe('功能：相依地圖', () => {
  describe('規則：打開地圖或換一層時，從左上角看起', () => {
    it('最上面那張卡在右邊時，也還是從整張圖的左上角開始', () => {
      expect(computeStartCorner([frontend, services], [], undefined, 1)).toEqual({ x: EDGE_GAP, y: EDGE_GAP });
    });

    it('最外層的框標題不會被切到', () => {
      const architectureBand = { region: 'frontend', level: 0, x: -40, y: -30, width: 2000, height: 900, empty: false } as RegionBox;

      expect(computeStartCorner([frontend, services], [architectureBand], undefined, 1)).toEqual({ x: EDGE_GAP + 40, y: EDGE_GAP + 30 });
    });
  });
});
