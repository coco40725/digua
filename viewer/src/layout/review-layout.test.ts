import { describe, expect, it } from 'vitest';
import { normalizeRegionSpans } from './review-canvas';

const boxes = [
  { region: 'frontend' as const, x: 0, y: 40, width: 300, height: 200, empty: false },
  { region: 'backend' as const, x: 400, y: 0, width: 500, height: 900, empty: false },
  { region: 'database' as const, x: 800, y: 0, width: 120, height: 110, empty: true },
];

describe('不是規則：計算細節', () => {
  it('左到右排時，頂層的區塊拉成一樣高，跨區的線走在等高的欄位之間', () => {
    expect(normalizeRegionSpans(boxes, 'right').map((box) => [box.y, box.height])).toEqual([[0, 900], [0, 900], [0, 110]]);
  });

  it('上到下排時改成拉成一樣寬，折排或打包時維持原樣', () => {
    const stackedRows = [
      { region: 'frontend' as const, x: 0, y: 0, width: 300, height: 200, empty: false },
      { region: 'backend' as const, x: 100, y: 300, width: 800, height: 400, empty: false },
      { region: 'database' as const, x: 800, y: 800, width: 120, height: 110, empty: true },
    ];

    expect(normalizeRegionSpans(stackedRows, 'down').map((box) => [box.x, box.width])).toEqual([[0, 900], [0, 900], [800, 120]]);
    expect(normalizeRegionSpans(boxes, 'wrap')).toEqual(boxes);
  });

  it('左到右排時，同一欄上下疊的區塊不拉高，只對齊左右', () => {
    const stacked = [
      { region: 'backend' as const, x: 0, y: 0, width: 500, height: 900, empty: false },
      { region: 'database' as const, x: 600, y: 0, width: 300, height: 400, empty: false },
      { region: 'external' as const, x: 620, y: 480, width: 260, height: 200, empty: false },
    ];
    const spans = normalizeRegionSpans(stacked, 'right').map((box) => [box.region, box.y, box.height, box.x, box.width]);

    expect(spans).toEqual([['backend', 0, 900, 0, 500], ['database', 0, 400, 600, 300], ['external', 480, 200, 600, 300]]);
  });
});
