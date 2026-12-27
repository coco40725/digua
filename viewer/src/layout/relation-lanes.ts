import { measureRowCenter, type CardModel, type EdgeModel } from '../view-data/card-model';
import { formatTrunkKey } from '../filter/relation-hover';
import { readCardWidth } from './card-width';

export const LANE_MARGIN = 64;
export const LANE_SPACING = 16;

const SEARCH_LIMIT = 7;
const OVERLAP_COST = 10;
const SAME_ROW = 1;

interface LaneEdge {
  edge: EdgeModel;
  source: CardModel;
  target: CardModel;
  sourceY: number;
  targetY: number;
}

interface LaneUnit {
  handle: string;
  sourceY: number;
  targetYs: number[];
  top: number;
  bottom: number;
}

function findRowY(card: CardModel, handle: string): number {
  const rowId = handle.slice(handle.indexOf(':') + 1);
  const index = Math.max(0, card.members.findIndex((row) => row.id === rowId));

  return card.y + measureRowCenter(index);
}

function isInside(value: number, unit: LaneUnit): boolean {
  return value > unit.top + SAME_ROW && value < unit.bottom - SAME_ROW;
}

function measurePairCost(left: LaneUnit, right: LaneUnit): number {
  const overlaps = left.targetYs.some((targetY) => Math.abs(targetY - right.sourceY) < SAME_ROW) ? OVERLAP_COST : 0;
  const crossings = left.targetYs.filter((targetY) => isInside(targetY, right)).length + (isInside(right.sourceY, left) ? 1 : 0);

  return overlaps + crossings;
}

function measureOrderCost(order: readonly LaneUnit[]): number {
  return order.reduce((sum, left, index) => sum + order.slice(index + 1).reduce((pairs, right) => pairs + measurePairCost(left, right), 0), 0);
}

function listOrders(units: readonly LaneUnit[]): LaneUnit[][] {
  if (units.length <= 1) {
    return [[...units]];
  }

  return units.flatMap((unit, index) => listOrders(units.filter((_, other) => other !== index)).map((rest) => [unit, ...rest]));
}

function sortBySpan(units: readonly LaneUnit[]): LaneUnit[] {
  return [...units].sort((left, right) => right.bottom - right.top - (left.bottom - left.top) || left.handle.localeCompare(right.handle));
}

function selectOrder(units: readonly LaneUnit[]): LaneUnit[] {
  const fallback = sortBySpan(units);

  if (units.length > SEARCH_LIMIT) {
    return fallback;
  }

  return listOrders(fallback).reduce((best, order) => (measureOrderCost(order) < measureOrderCost(best) ? order : best), fallback);
}

function groupUnits(group: readonly LaneEdge[]): LaneUnit[] {
  const units = new Map<string, LaneUnit>();

  for (const { edge, sourceY, targetY } of group) {
    const known = units.get(formatTrunkKey(edge)) ?? { handle: formatTrunkKey(edge), sourceY, targetYs: [], top: sourceY, bottom: sourceY };

    units.set(formatTrunkKey(edge), { ...known, targetYs: [...known.targetYs, targetY], top: Math.min(known.top, targetY), bottom: Math.max(known.bottom, targetY) });
  }

  return [...units.values()];
}

function placeGroupLanes(group: readonly LaneEdge[]): Map<string, number> {
  const start = Math.max(...group.map(({ source }) => source.x + readCardWidth(source))) + LANE_MARGIN;
  const end = Math.min(...group.map(({ target }) => target.x)) - LANE_MARGIN;
  const order = selectOrder(groupUnits(group));
  const step = order.length <= 1 ? 0 : Math.min(LANE_SPACING * 2, (end - start) / (order.length - 1));
  const first = (start + end - step * (order.length - 1)) / 2;
  const laneByHandle = new Map(order.map((unit, index) => [unit.handle, first + index * step]));

  return new Map(group.map(({ edge }) => [edge.id, laneByHandle.get(formatTrunkKey(edge)) ?? first]));
}

export function routeRelationLanes(cards: readonly CardModel[], edges: readonly EdgeModel[]): EdgeModel[] {
  const byId = new Map(cards.map((card) => [card.id, card]));
  const groups = new Map<number, LaneEdge[]>();

  for (const edge of edges) {
    const source = byId.get(edge.source);
    const target = byId.get(edge.target);

    if (source !== undefined && target !== undefined && source.x < target.x) {
      const group = groups.get(target.x) ?? [];

      group.push({ edge, source, target, sourceY: findRowY(source, edge.sourceHandle) + (edge.ends?.sourceShift ?? 0), targetY: findRowY(target, edge.targetHandle) });
      groups.set(target.x, group);
    }
  }

  const lanes = new Map([...groups.values()].flatMap((group) => [...placeGroupLanes(group)]));

  return edges.map((edge) => {
    const laneX = lanes.get(edge.id);

    return laneX === undefined || edge.ends === undefined ? edge : { ...edge, ends: { ...edge.ends, laneX } };
  });
}
