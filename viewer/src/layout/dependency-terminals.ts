import type { PlacedDependencyNode } from './dependency-canvas';
import { locateGridNode, type Box, type GutterGrid } from './gutter-grid';
import { HORIZONTAL, VERTICAL } from './gutter-search';
import type { RoutePoint } from './gutter-spread';

export type Side = 'top' | 'bottom' | 'left' | 'right';

export interface TerminalSide {
  node: PlacedDependencyNode;
  side: Side;
  stub: number;
}

export interface TerminalChoice {
  gridNode: number;
  axis: number;
  cost: number;
  port: RoutePoint;
  blocked: number;
}

const CLEARANCE = 14;
const MIN_STUB = CLEARANCE + 2;
const MAX_STUB = 24;
const EDGE_INSET = 0.12;
const CENTER_PULL = 0.3;

const normalizeCoordinate = (value: number) => Math.round(value * 10) / 10;
const measureCenterX = (node: Pick<PlacedDependencyNode, 'x' | 'width'>) => node.x + node.width / 2;
const measureCenterY = (node: Pick<PlacedDependencyNode, 'y' | 'height'>) => node.y + node.height / 2;
export const isVerticalSide = (side: Side) => side === 'top' || side === 'bottom';

const isOverlapping = (low: number, high: number, otherLow: number, otherHigh: number) => low < otherHigh && otherLow < high;

function isCrossRegion(source: PlacedDependencyNode, target: PlacedDependencyNode): boolean {
  return source.kind === 'unit' && target.kind === 'unit' && source.region !== target.region;
}

function isSideClear(source: PlacedDependencyNode, target: PlacedDependencyNode, cards: readonly Box[]): boolean {
  const [low, high] = measureCenterX(source) < measureCenterX(target) ? [source.x + source.width, target.x] : [target.x + target.width, source.x];

  return !cards.some((box) => isOverlapping(box.top, box.bottom, source.y, source.y + source.height) && isOverlapping(box.left, box.right, low, high) && !(box.left === target.x && box.top === target.y));
}

export function selectSides(source: PlacedDependencyNode, target: PlacedDependencyNode, cards: readonly Box[]): [Side, Side] {
  if (isCrossRegion(source, target)) {
    const facing: Side = measureCenterX(source) < measureCenterX(target) ? 'left' : 'right';
    const leaving: Side = facing === 'left' ? 'right' : 'left';
    const vertical: Side = measureCenterY(target) < source.y ? 'top' : 'bottom';

    return [isSideClear(source, target, cards) ? leaving : vertical, facing];
  }

  return [target.y >= source.y + source.height ? 'bottom' : 'top', 'top'];
}

function measureFacingGap(node: PlacedDependencyNode, side: Side, boxes: readonly Box[]): number {
  const own = { left: node.x, top: node.y, right: node.x + node.width, bottom: node.y + node.height };
  const gaps = boxes.flatMap((box) => {
    const facing = isVerticalSide(side) ? isOverlapping(box.left, box.right, own.left, own.right) : isOverlapping(box.top, box.bottom, own.top, own.bottom);
    const gap = { top: own.top - box.bottom, bottom: box.top - own.bottom, left: own.left - box.right, right: box.left - own.right }[side];

    return facing && gap > 0 ? [gap] : [];
  });

  return Math.min(Number.POSITIVE_INFINITY, ...gaps);
}

export function measureTerminalSide(node: PlacedDependencyNode, side: Side, boxes: readonly Box[]): TerminalSide {
  return { node, side, stub: Math.min(MAX_STUB, Math.max(MIN_STUB, measureFacingGap(node, side, boxes) / 2)) };
}

export function measureStubLine(terminal: TerminalSide): number {
  const { node, side, stub } = terminal;
  const line = { top: node.y - stub, bottom: node.y + node.height + stub, left: node.x - stub, right: node.x + node.width + stub }[side];

  return normalizeCoordinate(line);
}

export function measureCenterLine(terminal: TerminalSide): number {
  return normalizeCoordinate(isVerticalSide(terminal.side) ? measureCenterX(terminal.node) : measureCenterY(terminal.node));
}

function measureSpan(terminal: TerminalSide): [number, number] {
  const { node } = terminal;
  const [start, length] = isVerticalSide(terminal.side) ? [node.x, node.width] : [node.y, node.height];

  return [start + length * EDGE_INSET, start + length * (1 - EDGE_INSET)];
}

export function measureOverlapLine(one: TerminalSide, other: TerminalSide): number | undefined {
  if (isVerticalSide(one.side) !== isVerticalSide(other.side)) {
    return undefined;
  }

  const [low, high] = measureSpan(one);
  const [otherLow, otherHigh] = measureSpan(other);

  return isOverlapping(low, high, otherLow, otherHigh) ? normalizeCoordinate((Math.max(low, otherLow) + Math.min(high, otherHigh)) / 2) : undefined;
}

function findTowardCard(grid: GutterGrid, gridNode: number, side: Side): number {
  const height = grid.ys.length;
  const segments = { top: gridNode * 2 + 1, bottom: (gridNode - 1) * 2 + 1, left: gridNode * 2, right: (gridNode - height) * 2 };

  return segments[side];
}

function placePort(terminal: TerminalSide, along: number): RoutePoint {
  const { node, side } = terminal;
  const across = { top: node.y, bottom: node.y + node.height, left: node.x, right: node.x + node.width }[side];

  return isVerticalSide(side) ? { x: along, y: across } : { x: across, y: along };
}

export function listTerminalChoices(grid: GutterGrid, terminal: TerminalSide): TerminalChoice[] {
  const vertical = isVerticalSide(terminal.side);
  const [low, high] = measureSpan(terminal);
  const center = measureCenterLine(terminal);
  const stubLine = measureStubLine(terminal);

  return (vertical ? grid.xs : grid.ys).filter((value) => value >= low && value <= high).flatMap((value) => {
    const gridNode = vertical ? locateGridNode(grid, value, stubLine) : locateGridNode(grid, stubLine, value);

    return gridNode < 0 || grid.free[gridNode] !== true ? [] : [{ gridNode, axis: vertical ? VERTICAL : HORIZONTAL, cost: Math.abs(value - center) * CENTER_PULL, port: placePort(terminal, value), blocked: findTowardCard(grid, gridNode, terminal.side) }];
  });
}
