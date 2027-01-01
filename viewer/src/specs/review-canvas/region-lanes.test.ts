import { describe, expect, it } from 'vitest';
import { listScreenRegionLanes, type RegionExtent } from '../../layout/region-lanes';

const HORIZONTAL_EXTENTS: readonly RegionExtent[] = [
  { key: 'frontend', region: 'frontend', label: '前端', x: 0, y: 0, width: 400, height: 600 },
  { key: 'backend', region: 'backend', label: '後端', x: 500, y: 0, width: 800, height: 900 },
  { key: 'database', region: 'database', label: '資料庫與索引', x: 1400, y: 0, width: 300, height: 500 },
];

const VERTICAL_EXTENTS: readonly RegionExtent[] = [
  { key: 'frontend', region: 'frontend', label: '前端', x: 0, y: 0, width: 600, height: 300 },
  { key: 'backend', region: 'backend', label: '後端', x: 0, y: 360, width: 600, height: 500 },
];

describe('功能：MR 審核的畫布', () => {
  describe('規則：捲動時，前端、後端、資料庫的標籤一直看得到', () => {
    it('左右並排往下捲，三個標籤都貼在畫面上方', () => {
      const lanes = listScreenRegionLanes(HORIZONTAL_EXTENTS, { x: 20, y: -120, zoom: 0.5 }, { width: 1000, height: 600 });

      expect(lanes.map((lane) => ({ key: lane.key, left: lane.left, top: lane.top, showLabel: lane.showLabel, pinned: lane.pinned }))).toEqual([
        { key: 'frontend', left: 28, top: 8, showLabel: true, pinned: true },
        { key: 'backend', left: 278, top: 8, showLabel: true, pinned: true },
        { key: 'database', left: 728, top: 8, showLabel: true, pinned: true },
      ]);
    });

    it('上下排列時，各在自己那區的頂端，不互相遮住', () => {
      const lanes = listScreenRegionLanes(VERTICAL_EXTENTS, { x: 40, y: 20, zoom: 1 }, { width: 900, height: 900 });

      expect(lanes.map((lane) => ({ key: lane.key, left: lane.left, top: lane.top, pinned: lane.pinned }))).toEqual([
        { key: 'frontend', left: 48, top: 28, pinned: false },
        { key: 'backend', left: 48, top: 388, pinned: false },
      ]);
    });

    it('往下捲時上面那區的標籤慢慢移出，下面那區的跟著上來', () => {
      const mid = listScreenRegionLanes(VERTICAL_EXTENTS, { x: 40, y: -150, zoom: 1 }, { width: 900, height: 600 });

      expect(mid.map((lane) => ({ key: lane.key, top: lane.top, pinned: lane.pinned }))).toEqual([
        { key: 'frontend', top: 8, pinned: true },
        { key: 'backend', top: 218, pinned: false },
      ]);

      const exiting = listScreenRegionLanes(VERTICAL_EXTENTS, { x: 40, y: -280, zoom: 1 }, { width: 900, height: 600 });

      expect(exiting.map((lane) => ({ key: lane.key, top: lane.top, pinned: lane.pinned }))).toEqual([
        { key: 'frontend', top: -12, pinned: true },
        { key: 'backend', top: 88, pinned: false },
      ]);
    });

    it('整區捲過去了就不顯示那區', () => {
      const lanes = listScreenRegionLanes(VERTICAL_EXTENTS, { x: 40, y: -420, zoom: 1 }, { width: 900, height: 600 });

      expect(lanes.map((lane) => ({ key: lane.key, left: lane.left, top: lane.top, pinned: lane.pinned }))).toEqual([
        { key: 'backend', left: 48, top: 8, pinned: true },
      ]);
    });

    it('只露出一小截時只留色點，不寫字', () => {
      const lanes = listScreenRegionLanes(HORIZONTAL_EXTENTS, { x: -350, y: 0, zoom: 1 }, { width: 600, height: 600 });

      expect(lanes.map((lane) => ({ key: lane.key, left: lane.left, width: lane.width, showLabel: lane.showLabel }))).toEqual([
        { key: 'frontend', left: 8, width: 50, showLabel: false },
        { key: 'backend', left: 158, width: 450, showLabel: true },
      ]);
    });
  });
});
