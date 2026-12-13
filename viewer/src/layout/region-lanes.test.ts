import { describe, expect, it } from 'vitest';
import { listScreenRegionLanes, type RegionExtent } from './region-lanes';

const HORIZONTAL_EXTENTS: readonly RegionExtent[] = [
  { key: 'frontend', region: 'frontend', label: '前端', x: 0, y: 0, width: 400, height: 600 },
  { key: 'backend', region: 'backend', label: '後端', x: 500, y: 0, width: 800, height: 900 },
  { key: 'database', region: 'database', label: '資料庫與索引', x: 1400, y: 0, width: 300, height: 500 },
];

const VERTICAL_EXTENTS: readonly RegionExtent[] = [
  { key: 'frontend', region: 'frontend', label: '前端', x: 0, y: 0, width: 600, height: 300 },
  { key: 'backend', region: 'backend', label: '後端', x: 0, y: 360, width: 600, height: 500 },
];

describe('listScreenRegionLanes', () => {
  it('左右並排且往下捲動時，各區標籤貼齊視窗頂部並對應各自水平範圍', () => {
    const lanes = listScreenRegionLanes(HORIZONTAL_EXTENTS, { x: 20, y: -120, zoom: 0.5 }, { width: 1000, height: 600 });

    expect(lanes.map((lane) => ({ key: lane.key, left: lane.left, top: lane.top, showLabel: lane.showLabel, pinned: lane.pinned }))).toEqual([
      { key: 'frontend', left: 28, top: 8, showLabel: true, pinned: true },
      { key: 'backend', left: 278, top: 8, showLabel: true, pinned: true },
      { key: 'database', left: 728, top: 8, showLabel: true, pinned: true },
    ]);
  });

  it('上下排列時，前端與後端各留在自己的頂緣且不會互相遮擋', () => {
    const lanes = listScreenRegionLanes(VERTICAL_EXTENTS, { x: 40, y: 20, zoom: 1 }, { width: 900, height: 900 });

    expect(lanes.map((lane) => ({ key: lane.key, left: lane.left, top: lane.top, pinned: lane.pinned }))).toEqual([
      { key: 'frontend', left: 48, top: 28, pinned: false },
      { key: 'backend', left: 48, top: 388, pinned: false },
    ]);
  });

  it('上下排列往下捲動時，上方區域先吸頂再平滑移出，下方區域跟著上來', () => {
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

  it('上下排列完全捲過上方區域後，只顯示仍在畫面內的區域', () => {
    const lanes = listScreenRegionLanes(VERTICAL_EXTENTS, { x: 40, y: -420, zoom: 1 }, { width: 900, height: 600 });

    expect(lanes.map((lane) => ({ key: lane.key, left: lane.left, top: lane.top, pinned: lane.pinned }))).toEqual([
      { key: 'backend', left: 48, top: 8, pinned: true },
    ]);
  });

  it('畫面邊緣只露出一小截時保留色點但隱藏文字避免擠爆', () => {
    const lanes = listScreenRegionLanes(HORIZONTAL_EXTENTS, { x: -350, y: 0, zoom: 1 }, { width: 600, height: 600 });

    expect(lanes.map((lane) => ({ key: lane.key, left: lane.left, width: lane.width, showLabel: lane.showLabel }))).toEqual([
      { key: 'frontend', left: 8, width: 50, showLabel: false },
      { key: 'backend', left: 158, width: 450, showLabel: true },
    ]);
  });
});
