import type { BoundaryItem } from '../filter/dependency-boundary';
import { measureTextWidth } from './card-width';
import { describeBoundaryName, wrapLines } from './outside-names';

export const BOUNDARY_ITEM = { height: 30, gap: 8, padding: 10, font: 13, countGap: 8, countFont: 12, open: 28 } as const;
export const BOUNDARY_STRIP = { padding: 12, label: 26, gap: 40 } as const;

export const isBoundaryOpenable = (item: BoundaryItem) => item.unit !== undefined || item.external?.kind === 'database';

function measureItemWidth(item: BoundaryItem): number {
  const name = measureTextWidth(describeBoundaryName(item), BOUNDARY_ITEM.font, 'ui');
  const count = measureTextWidth(String(item.insideIds.length), BOUNDARY_ITEM.countFont, 'ui');

  return Math.ceil(name + BOUNDARY_ITEM.countGap + count + 2 * BOUNDARY_ITEM.padding + 2 + (isBoundaryOpenable(item) ? BOUNDARY_ITEM.open : 0));
}

export function measureStripHeight(boundaryItems: readonly BoundaryItem[], width: number): number {
  const lineCount = wrapLines(boundaryItems.map(measureItemWidth), width - 2 * BOUNDARY_STRIP.padding, BOUNDARY_ITEM.gap).length;

  return lineCount === 0 ? 0 : 2 * BOUNDARY_STRIP.padding + BOUNDARY_STRIP.label + lineCount * (BOUNDARY_ITEM.height + BOUNDARY_ITEM.gap) - BOUNDARY_ITEM.gap;
}

export type BoundaryTone = 'unit' | 'database' | 'external';

export function describeBoundaryTone(item: BoundaryItem | undefined): BoundaryTone {
  if (item?.external === undefined) {
    return 'unit';
  }

  return item.external.kind === 'database' ? 'database' : 'external';
}
