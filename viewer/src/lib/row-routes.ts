import { measureRowCenter, type CardModel, type EdgeModel } from './card-model';
import { readCardWidth } from './card-width';

type Point = { x: number; y: number };

const JOG = 16;

function findRowY(card: CardModel | undefined, handle: string, side: 'in:' | 'out:'): number | undefined {
  if (card === undefined || card.kind === 'database' || !handle.startsWith(side)) {
    return undefined;
  }

  const index = card.members.findIndex((row) => row.id === handle.slice(side.length));

  return index < 0 ? undefined : card.y + measureRowCenter(index);
}

function isVerticalTurn(route: readonly Point[]): boolean {
  const [first, second, third] = route;

  return first !== undefined && second !== undefined && third !== undefined && first.y === second.y && second.x === third.x;
}

function insertRowJog(route: readonly Point[], rowY: number | undefined): Point[] {
  const [first, second] = route;

  if (rowY === undefined || first === undefined || second === undefined || rowY === first.y) {
    return [...route];
  }

  if (isVerticalTurn(route)) {
    return [{ x: first.x, y: rowY }, { x: second.x, y: rowY }, ...route.slice(2)];
  }

  const turnX = first.x + Math.sign(second.x - first.x) * Math.min(JOG, Math.abs(second.x - first.x) / 2);

  return [{ x: first.x, y: rowY }, { x: turnX, y: rowY }, { x: turnX, y: first.y }, ...route.slice(1)];
}

function findPortY(card: CardModel, handle: string): number {
  const index = card.kind === 'database' ? card.members.findIndex((row) => `in:${row.id}` === handle) : -1;

  return index < 0 ? card.y + card.height / 2 : card.y + measureRowCenter(index);
}

const DETOUR_GAP = 32;

function routeSideBySide(start: Point, end: Point): Point[] {
  const middle = (start.x + end.x) / 2;

  return [start, { x: middle, y: start.y }, { x: middle, y: end.y }, end];
}

const LANE_GAP = 16;

function routeAcrossRows(source: CardModel, target: CardModel, ends: { startY: number; endY: number }): Point[] | undefined {
  const sourceLeft = source.x ?? 0;
  const targetLeft = target.x ?? 0;
  const sourceTop = source.y ?? 0;
  const targetTop = target.y ?? 0;
  const isBelow = targetTop >= sourceTop + source.height;
  const isAbove = targetTop + target.height <= sourceTop;

  if (!isBelow && !isAbove) {
    return undefined;
  }

  const facesRight = targetLeft + readCardWidth(target) / 2 >= sourceLeft + readCardWidth(source) / 2;
  const startX = facesRight ? sourceLeft + readCardWidth(source) : sourceLeft;
  const endX = facesRight ? targetLeft : targetLeft + readCardWidth(target);
  const jogX = startX + (facesRight ? LANE_GAP : -LANE_GAP);
  const entryX = endX + (facesRight ? -LANE_GAP : LANE_GAP);
  const laneY = isBelow ? targetTop - LANE_GAP : targetTop + target.height + LANE_GAP;

  return [
    { x: startX, y: ends.startY }, { x: jogX, y: ends.startY }, { x: jogX, y: laneY },
    { x: entryX, y: laneY }, { x: entryX, y: ends.endY }, { x: endX, y: ends.endY },
  ];
}

function routeWithinRow(source: CardModel, target: CardModel, ends: { startY: number; endY: number }): Point[] {
  const sourceRight = (source.x ?? 0) + readCardWidth(source);
  const targetRight = (target.x ?? 0) + readCardWidth(target);

  if (sourceRight <= (target.x ?? 0)) {
    return routeSideBySide({ x: sourceRight, y: ends.startY }, { x: target.x ?? 0, y: ends.endY });
  }

  if (targetRight <= (source.x ?? 0)) {
    return routeSideBySide({ x: source.x ?? 0, y: ends.startY }, { x: targetRight, y: ends.endY });
  }

  const detourX = Math.max(sourceRight, targetRight) + DETOUR_GAP;

  return [{ x: sourceRight, y: ends.startY }, { x: detourX, y: ends.startY }, { x: detourX, y: ends.endY }, { x: targetRight, y: ends.endY }];
}

export function buildDirectRoute(edge: EdgeModel, cardsById: ReadonlyMap<string, CardModel>): Point[] | undefined {
  const source = cardsById.get(edge.source);
  const target = cardsById.get(edge.target);

  if (source === undefined || target === undefined) {
    return undefined;
  }

  const ends = { startY: (source.y ?? 0) + source.height / 2, endY: findPortY(target, edge.targetHandle) };

  return routeAcrossRows(source, target, ends) ?? routeWithinRow(source, target, ends);
}

const BUS_GAP = 36;

export function buildBusRoute(edge: EdgeModel, cardsById: ReadonlyMap<string, CardModel>, busSide: 'source' | 'target'): Point[] | undefined {
  const source = cardsById.get(edge.source);
  const target = cardsById.get(edge.target);

  if (source === undefined || target === undefined || source.x + readCardWidth(source) > target.x) {
    return buildDirectRoute(edge, cardsById);
  }

  const start = { x: source.x + readCardWidth(source), y: source.y + source.height / 2 };
  const end = { x: target.x, y: findPortY(target, edge.targetHandle) };
  const busX = busSide === 'target' ? end.x - BUS_GAP : start.x + BUS_GAP;

  return [start, { x: busX, y: start.y }, { x: busX, y: end.y }, end];
}

export function resolveRowRoute(edge: EdgeModel, routes: ReadonlyMap<string, Point[]>, cardsById: ReadonlyMap<string, CardModel>): Point[] | undefined {
  const route = routes.get(edge.id) ?? routes.get(edge.routeKey ?? edge.id) ?? buildDirectRoute(edge, cardsById);

  if (route === undefined) {
    return undefined;
  }

  const fromRow = insertRowJog(route, findRowY(cardsById.get(edge.source), edge.sourceHandle, 'out:'));

  return insertRowJog(fromRow.reverse(), findRowY(cardsById.get(edge.target), edge.targetHandle, 'in:')).reverse();
}
