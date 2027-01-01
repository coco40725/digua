import { describe, expect, it } from 'vitest';
import type { CardModel, RegionBox } from '../../view-data/card-model';
import { compactColumns } from '../../layout/column-compaction';
import type { LaidOutCanvas } from '../../layout/elk-result';
import type { LayoutGroup } from '../../view-data/layout-groups';

function buildCard(id: string, box: { x: number; y: number; height: number }): CardModel {
  return { id, width: 300, ...box } as unknown as CardModel;
}

function buildRegion(key: string, level: number, box: { x: number; y: number; width: number; height: number }): RegionBox {
  return { region: 'backend', key, level, empty: false, ...box };
}

function buildGroup(id: string, level: number, children: LayoutGroup['children']): LayoutGroup {
  return { id, region: 'backend', label: id, level, children };
}

const groups = [buildGroup('backend', 0, ['a', 'b', 'c', buildGroup('infra', 1, ['d'])])];

function buildSparseLayout(): LaidOutCanvas {
  return {
    cards: [
      buildCard('a', { x: 40, y: 400, height: 100 }),
      buildCard('b', { x: 40, y: 900, height: 120 }),
      buildCard('c', { x: 500, y: 160, height: 80 }),
      buildCard('d', { x: 536, y: 1300, height: 90 }),
    ],
    regions: [
      buildRegion('backend', 0, { x: 0, y: 0, width: 900, height: 1600 }),
      buildRegion('infra', 1, { x: 500, y: 1200, width: 372, height: 300 }),
    ],
    routes: new Map([['edge', [{ x: 0, y: 0 }, { x: 1, y: 1 }]]]),
  };
}

const findCard = (layout: LaidOutCanvas, id: string) => layout.cards.find((card) => card.id === id);
const findRegion = (layout: LaidOutCanvas, key: string) => layout.regions.find((box) => box.key === key);

const compacted = compactColumns(buildSparseLayout(), groups);

describe('功能：MR 審核的畫布', () => {
  describe('規則：卡片和區塊不互相蓋住', () => {
    it('寬的卡片伸進隔壁欄時，隔壁的卡往下排', () => {
      const wide: LaidOutCanvas = {
        cards: [buildCard('wide', { x: 40, y: 100, height: 100 }), buildCard('narrow', { x: 220, y: 500, height: 80 })],
        regions: [buildRegion('backend', 0, { x: 0, y: 0, width: 600, height: 800 })],
        routes: new Map(),
      };
      const stacked = compactColumns(wide, [buildGroup('backend', 0, ['wide', 'narrow'])]);

      expect(findCard(stacked, 'narrow')?.y).toBe(64 + 100 + 24);
    });

    it('同一欄的卡和框照原本的上下順序排，不重疊', () => {
      const column = [findCard(compacted, 'c'), findRegion(compacted, 'infra')];

      expect(column.map((block) => block?.x)).toEqual([500, 500]);
      expect(column[0]?.y).toBe(64);
      expect(findRegion(compacted, 'infra')?.y).toBe(64 + 80 + 24);
    });
  });

  describe('規則：同一欄的卡片從上往下緊密排，不留大片空白', () => {
    it('每張卡之間固定隔 24', () => {
      expect(findCard(compacted, 'a')?.y).toBe(64);
      expect(findCard(compacted, 'b')?.y).toBe(64 + 100 + 24);
    });

    it('框縮到剛好包住裡面的卡', () => {
      const infra = findRegion(compacted, 'infra');

      expect(findCard(compacted, 'd')?.y).toBe((infra?.y ?? 0) + 64);
      expect(infra?.height).toBe(64 + 90 + 36);
      expect(findRegion(compacted, 'backend')?.height).toBe((infra?.y ?? 0) + (infra?.height ?? 0) + 40);
    });

    it('卡片佔畫面的比例變高', () => {
      const measureDensity = (layout: LaidOutCanvas) => {
        const cardArea = layout.cards.reduce((sum, card) => sum + (card.width ?? 0) * card.height, 0);
        const root = findRegion(layout, 'backend');

        return cardArea / ((root?.width ?? 1) * (root?.height ?? 1));
      };

      expect(measureDensity(compacted)).toBeGreaterThan(measureDensity(buildSparseLayout()));
    });
  });
});
