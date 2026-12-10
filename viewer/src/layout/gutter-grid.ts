export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface GutterGrid {
  xs: number[];
  ys: number[];
  free: boolean[];
  openRight: boolean[];
  openDown: boolean[];
  areas: number[];
  near: boolean[];
}

export interface GridShapes {
  obstacles: readonly Box[];
  margins: readonly Box[];
  areas: readonly Box[];
}

interface Cell {
  x: number;
  y: number;
  column: number;
  row: number;
}

export interface GridLines {
  xs: readonly number[];
  ys: readonly number[];
}

const OUTER_LANE = 40;
const MERGE_GAP = 8;

const normalizeLine = (value: number) => Math.round(value * 10) / 10;

export function expandBox(box: Box, margin: number): Box {
  return { left: box.left - margin, top: box.top - margin, right: box.right + margin, bottom: box.bottom + margin };
}

function listMidpoints(edges: readonly number[]): number[] {
  const sorted = [...new Set(edges.map(normalizeLine))].sort((one, other) => one - other);
  const first = sorted[0] ?? 0;
  const last = sorted.at(-1) ?? 0;

  return [first - OUTER_LANE, ...sorted.slice(1).map((value, index) => normalizeLine((value + (sorted[index] ?? value)) / 2)), last + OUTER_LANE];
}

function sortLines(values: readonly number[]): number[] {
  return [...new Set(values.map(normalizeLine))].sort((one, other) => one - other);
}

function mergeLines(optional: readonly number[], required: readonly number[]): number[] {
  const kept = sortLines(required);
  const isClear = (value: number) => kept.every((line) => Math.abs(line - value) >= MERGE_GAP);

  sortLines(optional).forEach((value) => {
    if (isClear(value)) {
      kept.push(value);
    }
  });

  return sortLines(kept);
}

export function listGridLines(outlines: readonly Box[], required: GridLines): GridLines {
  return {
    xs: mergeLines(listMidpoints(outlines.flatMap((box) => [box.left, box.right])), required.xs),
    ys: mergeLines(listMidpoints(outlines.flatMap((box) => [box.top, box.bottom])), required.ys),
  };
}

const isInside = (box: Box, pointX: number, pointY: number) => box.left < pointX && pointX < box.right && box.top < pointY && pointY < box.bottom;
const isAcrossRow = (box: Box, lineY: number, from: number, to: number) => box.top < lineY && lineY < box.bottom && box.left < to && box.right > from;
const isAcrossColumn = (box: Box, lineX: number, from: number, to: number) => box.left < lineX && lineX < box.right && box.top < to && box.bottom > from;

function locateAreas(lines: GridLines, cells: readonly Cell[], areas: readonly Box[]): number[] {
  const findArea = (pointX: number, pointY: number) => areas.findIndex((box) => isInside(box, pointX, pointY));

  return cells.flatMap((cell) => [findArea((cell.x + (lines.xs[cell.column + 1] ?? cell.x)) / 2, cell.y), findArea(cell.x, (cell.y + (lines.ys[cell.row + 1] ?? cell.y)) / 2)]);
}

function markNear(lines: GridLines, cells: readonly Cell[], margins: readonly Box[]): boolean[] {
  return cells.flatMap((cell) => {
    const nextX = lines.xs[cell.column + 1] ?? cell.x;
    const nextY = lines.ys[cell.row + 1] ?? cell.y;

    return [margins.some((box) => isAcrossRow(box, cell.y, cell.x, nextX)), margins.some((box) => isAcrossColumn(box, cell.x, cell.y, nextY))];
  });
}

export function buildGutterGrid(lines: GridLines, shapes: GridShapes): GutterGrid {
  const { obstacles } = shapes;
  const { xs, ys } = lines;
  const height = ys.length;
  const cells: Cell[] = xs.flatMap((lineX, column) => ys.map((lineY, row) => ({ x: lineX, y: lineY, column, row })));
  const free = cells.map((cell) => !obstacles.some((box) => isInside(box, cell.x, cell.y)));
  const openRight = cells.map((cell, index) => {
    const nextX = xs[cell.column + 1];

    return nextX !== undefined && free[index] === true && free[index + height] === true && !obstacles.some((box) => isAcrossRow(box, cell.y, cell.x, nextX));
  });
  const openDown = cells.map((cell, index) => {
    const nextY = ys[cell.row + 1];

    return nextY !== undefined && free[index] === true && free[index + 1] === true && !obstacles.some((box) => isAcrossColumn(box, cell.x, cell.y, nextY));
  });

  return { xs: [...xs], ys: [...ys], free, openRight, openDown, areas: locateAreas(lines, cells, shapes.areas), near: markNear(lines, cells, shapes.margins) };
}

export function locateGridNode(grid: GutterGrid, pointX: number, pointY: number): number {
  const column = grid.xs.indexOf(normalizeLine(pointX));
  const row = grid.ys.indexOf(normalizeLine(pointY));

  return column < 0 || row < 0 ? -1 : column * grid.ys.length + row;
}
