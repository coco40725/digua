import { describe, expect, it } from 'vitest';
import type { CanvasModel, CardModel } from '../view-data/card-model';
import type { ElkVariant } from './elk-variants';
import { filterStickyVariants, findPlacement } from './viewport-anchor';

const card = (id: string, left: number, top: number): CardModel => ({
  id, kind: 'file', title: id, tag: '', detail: '', region: 'frontend', members: [], footer: [], changed: false, dimmed: false, dashed: false, expandable: false, expanded: false, x: left, y: top, height: 100,
});

const canvas: CanvasModel = {
  cards: [card('ts:List', 400, 300)],
  edges: [],
  regions: [{ region: 'frontend', key: 'group:frontend', x: 10, y: 20, width: 800, height: 600, empty: false }, { region: 'backend', key: 'group:module:Api/Orders', x: 900, y: 40, width: 400, height: 300, empty: false }],
};

describe('不是規則：計算細節', () => {
  it('找得到卡片、區塊標題，也找得到資料夾卡展開後變成的群組框', () => {
    expect(findPlacement(canvas, 'ts:List')).toMatchObject({ x: 400, y: 300 });
    expect(findPlacement(canvas, 'region:group:frontend')).toMatchObject({ x: 10, y: 20 });
    expect(findPlacement(canvas, 'module:Api/Orders')).toMatchObject({ x: 900, y: 40 });
    expect(findPlacement(canvas, 'ts:Missing')).toBeUndefined();
  });

  it('同一頁選定的排法之後只排那一種，還沒選過時三種都排', () => {
    const variants: ElkVariant[] = (['right', 'down', 'wrap'] as const).map((arrangement) => ({ arrangement, graph: { id: arrangement } }));

    expect(filterStickyVariants(variants, 'down').map((variant) => variant.arrangement)).toEqual(['down']);
    expect(filterStickyVariants(variants, undefined)).toHaveLength(3);
  });
});
