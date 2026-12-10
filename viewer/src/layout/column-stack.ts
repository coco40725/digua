import { CARD_WIDTH, type CardModel, type RegionBox } from '../view-data/card-model';
import { readCardWidth } from './card-width';
import type { Region } from '../view-data/regions';

const REGION_PADDING = 24;
const REGION_HEADER = 48;
const CARD_GAP = 32;
const EMPTY_HEIGHT = 110;
const COLUMN_GAP = 72;

export interface ColumnPlacement {
  cards: CardModel[];
  region: RegionBox;
}

export function placeColumn(cards: readonly CardModel[], region: Region, origin: { x: number; y: number }): ColumnPlacement {
  let top = origin.y + REGION_HEADER + REGION_PADDING;
  const placed = cards.map((card) => {
    const position = { x: origin.x + REGION_PADDING, y: top };

    top += card.height + CARD_GAP;

    return { ...card, ...position, width: readCardWidth(card) };
  });
  const height = cards.length === 0 ? EMPTY_HEIGHT : top - origin.y - CARD_GAP + REGION_PADDING;
  const width = Math.max(CARD_WIDTH, ...placed.map((card) => card.width));

  return { cards: placed, region: { region, x: origin.x, y: origin.y, width: width + REGION_PADDING * 2, height, empty: cards.length === 0 } };
}

export function placeColumns(columns: readonly (readonly CardModel[])[], region: Region): ColumnPlacement[] {
  const placements: ColumnPlacement[] = [];
  let left = 0;

  for (const cards of columns) {
    const placement = placeColumn(cards, region, { x: left, y: 0 });

    placements.push(placement);
    left += placement.region.width + COLUMN_GAP;
  }

  return placements;
}

export const STACK_GAP = 120;
