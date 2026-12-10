import { describe, expect, it } from 'vitest';
import { splitDependencyBoundary } from '../filter/dependency-boundary';
import type { DependencyCard, DependencyLevelView } from '../filter/dependency-level';
import type { DependencyEdge, DependencyUnit } from '../view-data/architecture';
import { countWrappedLines } from './boundary-layout';
import { splitBoundedLevel } from './bounded-canvas';
import { buildDependencyMatrix, findNextCell, formatOutsideLabel } from './dependency-matrix';

const createUnit = (id: string, name = id): DependencyUnit => ({ id, name, kind: 'class', region: 'frontend', class_count: 1, parent: 'frontend:eform/guideRoller' });
const createCard = (id: string, order: number, name = id): DependencyCard => ({ unit: createUnit(id, name), rank: order, order, isolated: false, expandable: false });
const link = (from: string, to: string, count = 1, marks: Partial<DependencyEdge> = {}): DependencyEdge => ({ from, to, count, kinds: { calls: count }, ...marks });

function createLevel(cards: DependencyCard[], edges: DependencyEdge[]): DependencyLevelView {
  return {
    scope: createUnit('frontend:eform/guideRoller', 'guideRoller'),
    trail: [],
    cards,
    outside: [{ id: 'frontend:api', name: 'api', kind: 'folder', region: 'frontend', class_count: 3 }, { id: 'frontend:i18n', name: 'i18n', kind: 'folder', region: 'frontend', class_count: 2 }],
    externals: [{ id: 'database', kind: 'database', name: 'database', members: ['orders'], count: 4 }],
    edges,
    cycles: [],
    cycleBreaks: [{ references: 1, exact: true, edges: [{ from: 'c', to: 'b', count: 1 }] }],
    skippedTestClasses: 0,
    skippedRootFiles: 0,
  };
}

const LEVEL = createLevel(
  [createCard('c', 2, 'guideRollerState.ts'), createCard('a', 0, 'GuideRollerHome.tsx'), createCard('b', 1, 'guideRollerRows.ts')],
  [
    link('a', 'b', 3),
    link('b', 'c', 2, { in_cycle: true }),
    link('c', 'b', 1, { in_cycle: true, upward: true }),
    link('frontend:api', 'a', 5),
    link('a', 'frontend:i18n', 7),
    link('b', 'frontend:i18n', 1, { violation: true }),
    link('c', 'database', 2),
  ],
);

describe('相依矩陣', () => {
  it('列和欄照 core 給的 order 排，不照卡片在 ViewData 的順序', () => {
    const matrix = buildDependencyMatrix(LEVEL);

    expect(matrix.rowHeaders.slice(0, 3).map((header) => header.id)).toEqual(['a', 'b', 'c']);
    expect(matrix.columnHeaders.slice(0, 3).map((header) => header.label)).toEqual(['1', '2', '3']);
  });

  it('外面用到這一層的接在列的後面，這一層用到的外面單元和資料庫接在欄的後面，用字母編', () => {
    const matrix = buildDependencyMatrix(LEVEL);

    expect(matrix.rowHeaders.slice(3).map((header) => [header.label, header.id])).toEqual([['A', 'frontend:api']]);
    expect(matrix.columnHeaders.slice(3).map((header) => [header.label, header.id])).toEqual([['A', 'frontend:i18n'], ['B', 'database']]);
  });

  it('每條線剛好一格：解開循環的格子、循環、違反分層、外面、一般各有樣子', () => {
    const tones = buildDependencyMatrix(LEVEL).cells.map((cell) => `${cell.row},${cell.column} ${cell.tone}`);

    expect(tones).toEqual(['0,1 plain', '0,3 outside', '1,2 cycle', '1,3 violation', '2,1 cut', '2,4 outside', '3,0 outside']);
  });

  it('解開循環的格子帶著 core 列的引用位置', () => {
    const cut = buildDependencyMatrix(LEVEL).cells.find((cell) => cell.tone === 'cut');

    expect(cut?.cut).toEqual({ from: 'c', to: 'b', count: 1 });
  });

  it('大部分名字有一樣的開頭時拿掉它寫在標題，副檔名分開放', () => {
    const matrix = buildDependencyMatrix(LEVEL);

    expect(matrix.prefix).toBe('guideRoller');
    expect(matrix.rowHeaders.slice(0, 3).map((header) => [header.name.body, header.name.suffix])).toEqual([['Home', '.tsx'], ['Rows', '.ts'], ['State', '.ts']]);
  });

  it('方向鍵在有線的格子之間移動，那一列或那一欄沒有了就照閱讀順序往下一格', () => {
    const { cells } = buildDependencyMatrix(LEVEL);
    const at = (row: number, column: number) => cells.find((cell) => cell.row === row && cell.column === column);

    expect(findNextCell(cells, at(0, 1)!, 'right')).toBe(at(0, 3));
    expect(findNextCell(cells, at(0, 1)!, 'down')).toBe(at(2, 1));
    expect(findNextCell(cells, at(0, 3)!, 'right')).toBe(at(1, 2));
    expect(findNextCell(cells, at(0, 1)!, 'up')).toBeUndefined();
  });

  it('外面的編號超過 26 個接著用兩個字母', () => {
    expect([0, 25, 26, 27, 52].map(formatOutsideLabel)).toEqual(['A', 'Z', 'AA', 'AB', 'BA']);
  });
});

describe('這一層外面收成標籤', () => {
  it('畫成圖時只留兩端都在這一層的線，外面的單元不畫成卡', () => {
    const { level } = splitBoundedLevel(LEVEL);

    expect(level.edges.map((edge) => `${edge.from}>${edge.to}`)).toEqual(['a>b', 'b>c', 'c>b']);
    expect(level.outside).toEqual([]);
    expect(level.externals).toEqual([]);
  });

  it('上面一條列出用到這一層的，下面一條列出這一層用到的，數字是連到幾個這一層的單元', () => {
    const boundary = splitDependencyBoundary(LEVEL);

    expect(boundary.users.map((item) => [item.id, item.insideIds, item.count])).toEqual([['frontend:api', ['a'], 5]]);
    expect(boundary.used.map((item) => [item.id, item.insideIds, item.count])).toEqual([['frontend:i18n', ['a', 'b'], 8], ['database', ['c'], 2]]);
  });

  it('每張卡的標籤分成被用到和用到，帶著那條線的引用數', () => {
    const chips = splitDependencyBoundary(LEVEL).chipsByCard;

    expect(chips.get('a')?.users.map((chip) => [chip.item.id, chip.edge.count])).toEqual([['frontend:api', 5]]);
    expect(chips.get('a')?.used.map((chip) => [chip.item.id, chip.edge.count])).toEqual([['frontend:i18n', 7]]);
    expect(chips.get('c')?.used.map((chip) => chip.item.id)).toEqual(['database']);
  });

  it('標籤照寬度折行，一個放不下的標籤自己一行', () => {
    expect(countWrappedLines([], 100, 4)).toBe(0);
    expect(countWrappedLines([40, 40, 40], 100, 4)).toBe(2);
    expect(countWrappedLines([120, 20], 100, 4)).toBe(2);
  });
});
