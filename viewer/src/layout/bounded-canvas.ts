import { isInsideEdge, splitDependencyBoundary, type BoundaryDirection, type BoundaryItem, type DependencyBoundary } from '../filter/dependency-boundary';
import type { DependencyLevelView } from '../filter/dependency-level';
import { hasUnitFacts } from '../filter/unit-facts';
import { REGION_ORDER } from '../view-data/regions';
import { BOUNDARY_STRIP, measureStripHeight } from './boundary-layout';
import { DEPENDENCY_CARD_HEIGHT, DEPENDENCY_CARD_WIDTH, placeColumnLines, placeColumns, type PlacedDependencyNode } from './dependency-canvas';
import { placeOutsideNames, type OutsideNames } from './outside-names';
import { measureUnitsExtraHeight } from './unit-card-text';

export interface BoundedLevel {
  level: DependencyLevelView;
  boundary: DependencyBoundary;
  names: OutsideNames;
}

const MIN_STRIP_WIDTH = 760;
const UNIT_FACTS_LINE = 16;
const normalizeCoordinate = (value: number) => Math.round(value * 10) / 10;

export function splitBoundedLevel(level: DependencyLevelView): BoundedLevel {
  const insideIds = new Set(level.cards.map((card) => card.unit.id));

  const boundary = splitDependencyBoundary(level);

  return { boundary, names: placeOutsideNames(boundary, (hasUnitFacts(level.cards.map((card) => card.unit)) ? UNIT_FACTS_LINE : 0) + measureUnitsExtraHeight(level.cards, true)), level: { ...level, edges: level.edges.filter((edge) => isInsideEdge(edge, insideIds)), outside: [], externals: [] } };
}

function placeStrip(direction: BoundaryDirection, boundaryItems: BoundaryItem[], box: { top: number; width: number; height: number }): PlacedDependencyNode[] {
  return boundaryItems.length === 0 ? [] : [{ id: `strip:${direction}`, kind: 'strip', strip: { direction, entries: boundaryItems }, x: 0, y: box.top, width: box.width, height: box.height, expandable: false }];
}

export function placeBoundedNodes({ level, boundary, names }: BoundedLevel): PlacedDependencyNode[] {
  const cardHeight = Math.max(DEPENDENCY_CARD_HEIGHT + names.factsHeight, ...level.cards.map((card) => names.byCard.get(card.unit.id)?.height ?? 0));
  const regions = REGION_ORDER.filter((region) => level.cards.some((card) => card.unit.region === region));
  const columns = regions.map((region) => placeColumnLines(region, level.cards.filter((card) => card.unit.region === region), level, cardHeight));
  const columnsWidth = Math.max(DEPENDENCY_CARD_WIDTH, ...placeColumns(columns, 0).map((node) => node.x + node.width));
  const width = Math.max(MIN_STRIP_WIDTH, columnsWidth);
  const usersHeight = measureStripHeight(boundary.users, width);
  const shift = (width - columnsWidth) / 2;
  const columnNodes = placeColumns(columns, usersHeight === 0 ? 0 : usersHeight + BOUNDARY_STRIP.gap).map((node) => ({ ...node, x: node.x + shift }));
  const columnsBottom = Math.max(0, ...columnNodes.map((node) => node.y + node.height));
  const nodes = [
    ...placeStrip('users', boundary.users, { top: 0, width, height: usersHeight }),
    ...columnNodes,
    ...placeStrip('used', boundary.used, { top: columnsBottom + BOUNDARY_STRIP.gap, width, height: measureStripHeight(boundary.used, width) }),
  ];

  return nodes.map((node) => ({ ...node, x: normalizeCoordinate(node.x), y: normalizeCoordinate(node.y) }));
}
