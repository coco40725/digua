import { describe, expect, it } from 'vitest';
import type { NeighborCard } from '../../view-data/card-neighbors';
import { buildNeighborTree } from '../../filter/neighbor-groups';

const card = (id: string, title = id): NeighborCard => ({ id, title });

describe('功能：選取和上下游', () => {
  describe('規則：鄰居很多時照專案和資料夾分組，同名檔案看得出是哪一個', () => {
    it('不多就直接列，同名的檔案前面補資料夾', () => {
      const neighbors = [card('a', 'routes.tsx'), card('b', 'routes.tsx'), card('c', 'App.tsx')];
      const paths = new Map([['a', ['insight', 'chat', 'pages']], ['b', ['insight', 'guideRoller', 'pages']], ['c', ['src']]]);
      const tree = buildNeighborTree(neighbors, paths);

      expect(tree.groups).toEqual([]);
      expect(tree.cards).toEqual([
        { card: neighbors[0], path: 'chat/pages' },
        { card: neighbors[1], path: 'guideRoller/pages' },
        { card: neighbors[2] },
      ]);
      expect(tree.autoCollapsed).toBe(false);
    });

    it('很多就照專案、資料夾分層', () => {
      const neighbors = [
        card('c1', 'RollerA'),
        card('c2', 'RollerB'),
        card('c3', 'RollerC'),
        card('c4', 'HomeList'),
        card('r1', 'routes.tsx'),
        card('r2', 'routes.tsx'),
        card('table:Orders', 'Orders'),
      ];
      const paths = new Map([
        ['c1', ['Ims.Core', 'GuideRoller', 'Insight']],
        ['c2', ['Ims.Core', 'GuideRoller', 'Insight']],
        ['c3', ['Ims.Core', 'GuideRoller', 'Insight']],
        ['c4', ['Ims.Core', 'HomeList']],
        ['r1', ['insight', 'chat', 'pages']],
        ['r2', ['insight', 'guideRoller', 'pages']],
      ]);
      const tree = buildNeighborTree(neighbors, paths);

      expect(tree.autoCollapsed).toBe(true);
      expect(tree.groups.map((group) => [group.name, group.count])).toEqual([
        ['Ims.Core', 4],
        ['insight', 2],
        ['資料庫', 1],
      ]);
      expect(tree.groups[0]?.groups.map((group) => [group.name, group.count])).toEqual([['GuideRoller / Insight', 3]]);
      expect(tree.groups[0]?.cards).toEqual([{ card: neighbors[3], path: 'HomeList' }]);
      expect(tree.groups[1]?.cards).toEqual([
        { card: neighbors[4], path: 'chat/pages' },
        { card: neighbors[5], path: 'guideRoller/pages' },
      ]);
    });
  });
});
