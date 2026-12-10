import type { BoundaryChip, BoundaryItem, DependencyBoundary } from '../filter/dependency-boundary';
import { translate } from '../i18n/translate';
import { measureTextWidth } from './card-width';

const BOUNDARY_CHIP = { height: 20, gap: 4, padding: 7, font: 12 } as const;
export const BOUNDARY_ITEM = { height: 30, gap: 8, padding: 10, font: 13, countGap: 8, countFont: 12 } as const;
export const BOUNDARY_STRIP = { padding: 12, label: 26, gap: 40 } as const;

const CARD_INNER_WIDTH = 232 - 2 * 14 - 2;
const CHIP_ICON = 18;
const CHIP_ROW = BOUNDARY_CHIP.height + BOUNDARY_CHIP.gap;
const CHIP_AREA_TOP = 8;
const CHIP_AREA_WIDTH = CARD_INNER_WIDTH - CHIP_ICON;

export function describeBoundaryName(item: BoundaryItem): string {
  const external = item.external;

  if (external === undefined) {
    return item.unit?.name ?? item.id;
  }

  return external.kind === 'service' ? external.name : translate(`canvas.dependency.external.${external.kind}`);
}

function measureChipWidth(chip: BoundaryChip): number {
  const width = measureTextWidth(describeBoundaryName(chip.item), BOUNDARY_CHIP.font, 'ui') + 2 * BOUNDARY_CHIP.padding + 2;

  return Math.min(CHIP_AREA_WIDTH, Math.ceil(width));
}

export function countWrappedLines(widths: readonly number[], rowWidth: number, gap: number): number {
  let lineCount = widths.length === 0 ? 0 : 1;
  let used = 0;

  for (const width of widths) {
    const next = used === 0 ? width : used + gap + width;

    lineCount += Number(next > rowWidth && used > 0);
    used = next > rowWidth && used > 0 ? width : next;
  }

  return lineCount;
}

function countChipRows(chips: readonly BoundaryChip[]): number {
  return countWrappedLines(chips.map(measureChipWidth), CHIP_AREA_WIDTH, BOUNDARY_CHIP.gap);
}

export function measureChipArea(boundary: DependencyBoundary, cardId: string): number {
  const chips = boundary.chipsByCard.get(cardId);
  const lineCount = chips === undefined ? 0 : countChipRows(chips.users) + countChipRows(chips.used);

  return lineCount === 0 ? 0 : CHIP_AREA_TOP + lineCount * CHIP_ROW - BOUNDARY_CHIP.gap;
}

function measureItemWidth(item: BoundaryItem): number {
  const name = measureTextWidth(describeBoundaryName(item), BOUNDARY_ITEM.font, 'ui');
  const count = measureTextWidth(String(item.insideIds.length), BOUNDARY_ITEM.countFont, 'ui');

  return Math.ceil(name + BOUNDARY_ITEM.countGap + count + 2 * BOUNDARY_ITEM.padding + 2);
}

export function measureStripHeight(boundaryItems: readonly BoundaryItem[], width: number): number {
  const lineCount = countWrappedLines(boundaryItems.map(measureItemWidth), width - 2 * BOUNDARY_STRIP.padding, BOUNDARY_ITEM.gap);

  return lineCount === 0 ? 0 : 2 * BOUNDARY_STRIP.padding + BOUNDARY_STRIP.label + lineCount * (BOUNDARY_ITEM.height + BOUNDARY_ITEM.gap) - BOUNDARY_ITEM.gap;
}

export type BoundaryTone = 'unit' | 'database' | 'external';

export function describeBoundaryTone(item: BoundaryItem | undefined): BoundaryTone {
  if (item?.external === undefined) {
    return 'unit';
  }

  return item.external.kind === 'database' ? 'database' : 'external';
}
