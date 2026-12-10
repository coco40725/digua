import type { CardModel } from '../view-data/card-model';
import { readCardWidth } from './card-width';

type Point = { x: number; y: number };

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface RowEnds {
  startY: number;
  endY: number;
}

const LANE_GAP = 16;
const LANE_STEP = 24;
const MAX_LANES = 12;
const EDGE_MARGIN = 2;

function toBox(card: CardModel): Box {
  const left = card.x ?? 0;
  const top = card.y ?? 0;

  return { left: left + EDGE_MARGIN, right: left + readCardWidth(card) - EDGE_MARGIN, top: top + EDGE_MARGIN, bottom: top + card.height - EDGE_MARGIN };
}

function isCrossing(from: Point, to: Point, box: Box): boolean {
  return Math.max(from.x, to.x) > box.left && Math.min(from.x, to.x) < box.right && Math.max(from.y, to.y) > box.top && Math.min(from.y, to.y) < box.bottom;
}

export function countCrossings(route: readonly Point[], boxes: readonly Box[]): number {
  return route.slice(1).reduce((total, point, index) => {
    const previous = route[index] ?? point;

    return total + boxes.filter((box) => isCrossing(previous, point, box)).length;
  }, 0);
}

function listLaneYs(source: CardModel, target: CardModel, isBelow: boolean): number[] {
  const sourceTop = source.y ?? 0;
  const targetTop = target.y ?? 0;
  const first = isBelow ? targetTop - LANE_GAP : targetTop + target.height + LANE_GAP;
  const limit = isBelow ? sourceTop + source.height + LANE_GAP / 2 : sourceTop - LANE_GAP / 2;
  const direction = isBelow ? -1 : 1;
  const lanes = Array.from({ length: MAX_LANES }, (_, index) => first + direction * index * LANE_STEP);

  return [first, ...lanes.slice(1).filter((laneY) => (isBelow ? laneY > limit : laneY < limit))];
}

function buildLaneRoute(source: CardModel, target: CardModel, ends: RowEnds, lane: { facesRight: boolean; laneY: number }): Point[] {
  const startX = lane.facesRight ? (source.x ?? 0) + readCardWidth(source) : (source.x ?? 0);
  const endX = lane.facesRight ? (target.x ?? 0) : (target.x ?? 0) + readCardWidth(target);
  const jogX = startX + (lane.facesRight ? LANE_GAP : -LANE_GAP);
  const entryX = endX + (lane.facesRight ? -LANE_GAP : LANE_GAP);

  return [
    { x: startX, y: ends.startY }, { x: jogX, y: ends.startY }, { x: jogX, y: lane.laneY },
    { x: entryX, y: lane.laneY }, { x: entryX, y: ends.endY }, { x: endX, y: ends.endY },
  ];
}

function buildBrackets(source: CardModel, target: CardModel, ends: RowEnds): Point[][] {
  const sourceLeft = source.x ?? 0;
  const targetLeft = target.x ?? 0;
  const sourceRight = sourceLeft + readCardWidth(source);
  const targetRight = targetLeft + readCardWidth(target);

  const overlap = Math.min(sourceRight, targetRight) - Math.max(sourceLeft, targetLeft);

  if (overlap < Math.min(readCardWidth(source), readCardWidth(target)) / 2) {
    return [];
  }

  const rightX = Math.max(sourceRight, targetRight) + LANE_GAP;
  const leftX = Math.min(sourceLeft, targetLeft) - LANE_GAP;

  return [
    [{ x: sourceRight, y: ends.startY }, { x: rightX, y: ends.startY }, { x: rightX, y: ends.endY }, { x: targetRight, y: ends.endY }],
    [{ x: sourceLeft, y: ends.startY }, { x: leftX, y: ends.startY }, { x: leftX, y: ends.endY }, { x: targetLeft, y: ends.endY }],
  ];
}

export function routeAcrossRows(source: CardModel, target: CardModel, ends: RowEnds, obstacles: readonly CardModel[]): Point[] | undefined {
  const sourceTop = source.y ?? 0;
  const targetTop = target.y ?? 0;
  const isBelow = targetTop >= sourceTop + source.height;

  if (!isBelow && targetTop + target.height > sourceTop) {
    return undefined;
  }

  const facesRight = (target.x ?? 0) + readCardWidth(target) / 2 >= (source.x ?? 0) + readCardWidth(source) / 2;
  const laneYs = listLaneYs(source, target, isBelow);
  const lanes = [facesRight, !facesRight].flatMap((side) => laneYs.map((laneY) => buildLaneRoute(source, target, ends, { facesRight: side, laneY })));
  const candidates = [...buildBrackets(source, target, ends), ...lanes];
  const boxes = obstacles.map(toBox);
  const scored = candidates.map((route) => ({ route, crossings: countCrossings(route, boxes) }));

  return scored.find((option) => option.crossings === 0)?.route ?? [...scored].sort((left, right) => left.crossings - right.crossings)[0]?.route;
}

export function routeAroundRow({ source, target }: { source: CardModel; target: CardModel }, ends: RowEnds, obstacles: readonly CardModel[], direct: Point[]): Point[] {
  const boxes = obstacles.map(toBox);

  if (countCrossings(direct, boxes) === 0) {
    return direct;
  }

  const facesRight = (target.x ?? 0) + readCardWidth(target) / 2 >= (source.x ?? 0) + readCardWidth(source) / 2;
  const top = Math.min(source.y ?? 0, target.y ?? 0);
  const bottom = Math.max((source.y ?? 0) + source.height, (target.y ?? 0) + target.height);
  const laneYs = Array.from({ length: MAX_LANES }, (_, index) => [top - LANE_GAP - index * LANE_STEP, bottom + LANE_GAP + index * LANE_STEP]).flat();
  const scored = [direct, ...laneYs.map((laneY) => buildLaneRoute(source, target, ends, { facesRight, laneY }))].map((route) => ({ route, crossings: countCrossings(route, boxes) }));

  return scored.find((option) => option.crossings === 0)?.route ?? [...scored].sort((left, right) => left.crossings - right.crossings)[0]?.route ?? direct;
}
