import { describe, expect, it } from 'vitest';
import type { CardModel, RegionBox } from './card-model';
import { computeStartCorner, EDGE_GAP } from './start-corner';

const placeCard = (id: string, left: number, top: number, changed = false) => ({ id, x: left, y: top, changed }) as CardModel;

describe('畫布放不下時從哪裡開始看', () => {
  const frontend = placeCard('front', 0, 400);
  const services = placeCard('services', 1200, 0);
  const deepChange = placeCard('change', 2000, 1800, true);

  it('沒有改動可以對齊時，從整張圖的左上角開始，最上面那張卡在右邊也一樣', () => {
    expect(computeStartCorner([frontend, services], [], undefined, 1)).toEqual({ x: EDGE_GAP, y: EDGE_GAP });
  });

  it('有改動時，往改動那張卡靠，左上留一點空間看上下文', () => {
    const corner = computeStartCorner([frontend, services, deepChange], [], deepChange, 0.5);

    expect(corner).toEqual({ x: EDGE_GAP - (2000 - 240) * 0.5, y: EDGE_GAP - (1800 - 240) * 0.5 });
  });

  it('改動卡離左上角很近時，不會超過整張圖的邊', () => {
    const nearChange = placeCard('near', 100, 450, true);

    expect(computeStartCorner([frontend, services, nearChange], [], nearChange, 1)).toEqual({ x: EDGE_GAP, y: EDGE_GAP - 210 });
  });

  it('收起來的專案只是區塊框、不是卡片時，左上角照區塊框算，前端區不會被推出畫面', () => {
    const collapsedFrontend = { region: 'frontend', x: -600, y: 0, width: 500, height: 400, empty: true } as RegionBox;

    expect(computeStartCorner([services], [collapsedFrontend], undefined, 1)).toEqual({ x: EDGE_GAP + 600, y: EDGE_GAP });
  });
});
