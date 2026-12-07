import { CARD_WIDTH, type RegionBox } from './card-model';
import type { Region } from './regions';

const COLUMN_GAP = 80;
const ROW_GAP = 36;
const REGION_PADDING = 24;
const REGION_HEADER = 48;
const REGION_GAP = 40;
const EMPTY_REGION_WIDTH = 120;
const EMPTY_STACK_WIDTH = 240;
const BAND_GAP = 72;
const EMPTY_REGION_HEIGHT = 110;
const GRID_REGIONS: readonly Region[] = ['frontend', 'backend', 'database'];

export interface LayoutRequest {
  chains: readonly string[][];
  classify: (key: string) => Region;
  measureHeight: (key: string) => number;
  stackedKeys: readonly string[];
  showStacked: boolean;
  findAnchor: (key: string) => string | undefined;
  columnBudget?: number;
}

export interface CardLayout {
  positions: Map<string, { x: number; y: number }>;
  regions: RegionBox[];
}

type Point = { x: number; y: number };

function pushColumnsRight(request: LayoutRequest, columns: Map<string, number>): boolean {
  let changed = false;

  for (const chain of request.chains) {
    const previousByRegion = new Map<Region, number>();

    for (const key of chain) {
      const region = request.classify(key);
      const column = Math.max(columns.get(key) ?? 0, (previousByRegion.get(region) ?? -1) + 1);

      changed ||= column !== columns.get(key);
      columns.set(key, column);
      previousByRegion.set(region, column);
    }
  }

  return changed;
}

function placeColumns(request: LayoutRequest): Map<string, number> {
  const columns = new Map<string, number>();

  for (let pass = 0; pass < 4 && pushColumnsRight(request, columns); pass += 1);

  return columns;
}

function findFreeRow(taken: ReadonlySet<string>, cell: string, floor: number): number {
  let row = floor;

  while (taken.has(`${cell}|${row}`)) {
    row += 1;
  }

  return row;
}

function placeRows(request: LayoutRequest, columns: ReadonlyMap<string, number>): Map<string, number> {
  const rowsByKey = new Map<string, number>();
  const taken = new Set<string>();

  for (const chain of request.chains) {
    let floor = 0;

    for (const key of chain) {
      const cell = `${request.classify(key)}|${columns.get(key) ?? 0}`;
      const row = rowsByKey.get(key) ?? findFreeRow(taken, cell, floor);

      rowsByKey.set(key, row);
      taken.add(`${cell}|${row}`);
      floor = Math.max(floor, row);
    }
  }

  return rowsByKey;
}

function measureRowOffsets(rowsByKey: ReadonlyMap<string, number>, measureHeight: (key: string) => number): number[] {
  const heights: number[] = [];

  for (const [key, row] of rowsByKey) {
    heights[row] = Math.max(heights[row] ?? 0, measureHeight(key));
  }

  const offsets = [REGION_HEADER + REGION_PADDING];

  heights.forEach((height, row) => offsets.push((offsets[row] ?? 0) + (height ?? 0) + ROW_GAP));

  return offsets;
}

function measureColumnCount(columns: ReadonlyMap<string, number>, request: LayoutRequest, region: Region): number {
  const regionColumns = [...columns.entries()].filter(([key]) => request.classify(key) === region).map(([, column]) => column);

  return regionColumns.length === 0 ? 0 : Math.max(...regionColumns) + 1;
}

function findColumnLimit(columns: ReadonlyMap<string, number>, request: LayoutRequest): number {
  const counts = GRID_REGIONS.map((region) => measureColumnCount(columns, request, region));
  const budget = request.columnBudget ?? Number.POSITIVE_INFINITY;
  const widest = Math.max(0, ...counts);
  const isFitting = (limit: number) => counts.reduce((sum, count) => sum + Math.min(count, limit), 0) <= budget;
  const limits = Array.from({ length: Math.max(0, widest - 1) }, (_, index) => widest - index).filter((limit) => limit >= 2);

  return limits.find(isFitting) ?? Math.min(widest, 2);
}

function measureGridRegions(columns: ReadonlyMap<string, number>, request: LayoutRequest, grid: { height: number; limit: number }): RegionBox[] {
  let left = 0;

  return GRID_REGIONS.map((region) => {
    const count = Math.min(measureColumnCount(columns, request, region), grid.limit);
    const width = count === 0 ? EMPTY_REGION_WIDTH : REGION_PADDING * 2 + count * (CARD_WIDTH + COLUMN_GAP) - COLUMN_GAP;
    const box = { region, x: left, y: 0, width, height: grid.height, empty: count === 0 };

    left += width + REGION_GAP;

    return box;
  });
}

const STACK_GROUPS = [
  { anchor: 'frontend', key: 'external-frontend', label: '外部服務（前端呼叫）' },
  { anchor: 'backend', key: 'external-backend', label: '外部服務（後端呼叫）' },
] as const;

function placeStacked(request: LayoutRequest, stackedKeys: readonly string[], anchor: RegionBox, positions: Map<string, Point>): RegionBox {
  const top = anchor.y + anchor.height + REGION_GAP;
  const findPreferredX = (key: string) => positions.get(request.findAnchor(key) ?? '')?.x ?? anchor.x + REGION_PADDING;
  const ordered = [...stackedKeys].sort((left, right) => findPreferredX(left) - findPreferredX(right));
  let nextFree = anchor.x + REGION_PADDING;

  for (const key of ordered) {
    const left = Math.max(findPreferredX(key), nextFree);

    positions.set(key, { x: left, y: top + REGION_HEADER + REGION_PADDING });
    nextFree = left + CARD_WIDTH + COLUMN_GAP / 2;
  }

  const tallest = Math.max(0, ...ordered.map((key) => request.measureHeight(key)));
  const width = ordered.length === 0 ? EMPTY_STACK_WIDTH : nextFree - COLUMN_GAP / 2 + REGION_PADDING - anchor.x;

  return { region: 'external', x: anchor.x, y: top, width, height: ordered.length === 0 ? EMPTY_REGION_HEIGHT : REGION_HEADER + REGION_PADDING * 2 + tallest, empty: ordered.length === 0 };
}

function placeStackedGroups(request: LayoutRequest, regions: readonly RegionBox[], positions: Map<string, Point>): RegionBox[] {
  const findCallerRegion = (key: string) => {
    const anchor = request.findAnchor(key);

    return anchor !== undefined && request.classify(anchor) === 'frontend' ? 'frontend' : 'backend';
  };

  return STACK_GROUPS.flatMap((group) => {
    const stackedKeys = request.stackedKeys.filter((key) => findCallerRegion(key) === group.anchor);
    const anchorBox = regions.find((box) => box.region === group.anchor);

    if (anchorBox === undefined || (stackedKeys.length === 0 && group.anchor === 'frontend')) {
      return [];
    }

    return [{ ...placeStacked(request, stackedKeys, anchorBox, positions), key: group.key, label: group.label }];
  });
}

export function placeCards(request: LayoutRequest): CardLayout {
  const columns = placeColumns(request);
  const rowsByKey = placeRows(request, columns);
  const offsets = measureRowOffsets(rowsByKey, request.measureHeight);
  const limit = Math.max(1, findColumnLimit(columns, request));
  const bandStride = (offsets.at(-1) ?? 0) - (offsets[0] ?? 0) + BAND_GAP;
  const bands = Math.max(1, ...[...columns.values()].map((column) => Math.floor(column / limit) + 1));
  const gridHeight = Math.max((offsets.at(-1) ?? 0) - ROW_GAP + REGION_PADDING + (bands - 1) * bandStride, EMPTY_REGION_HEIGHT);
  const regions = measureGridRegions(columns, request, { height: gridHeight, limit });
  const regionLeft = new Map(regions.map((box) => [box.region, box.x]));
  const positions = new Map<string, Point>();

  for (const [key, column] of columns) {
    positions.set(key, {
      x: (regionLeft.get(request.classify(key)) ?? 0) + REGION_PADDING + (column % limit) * (CARD_WIDTH + COLUMN_GAP),
      y: (offsets[rowsByKey.get(key) ?? 0] ?? 0) + Math.floor(column / limit) * bandStride,
    });
  }

  return { positions, regions: request.showStacked ? [...regions, ...placeStackedGroups(request, regions, positions)] : regions };
}
