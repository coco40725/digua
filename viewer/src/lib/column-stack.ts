import { CARD_WIDTH, type CardModel, type RegionBox } from './card-model';
import type { Region } from './regions';

const REGION_PADDING = 24;
const REGION_HEADER = 48;
const CARD_GAP = 32;
const EMPTY_HEIGHT = 110;

export interface ColumnPlacement {
  cards: CardModel[];
  region: RegionBox;
}

export function placeColumn(cards: readonly CardModel[], region: Region, origin: { x: number; y: number }): ColumnPlacement {
  let top = origin.y + REGION_HEADER + REGION_PADDING;
  const placed = cards.map((card) => {
    const position = { x: origin.x + REGION_PADDING, y: top };

    top += card.height + CARD_GAP;

    return { ...card, ...position };
  });
  const height = cards.length === 0 ? EMPTY_HEIGHT : top - origin.y - CARD_GAP + REGION_PADDING;

  return { cards: placed, region: { region, x: origin.x, y: origin.y, width: CARD_WIDTH + REGION_PADDING * 2, height, empty: cards.length === 0 } };
}

export const COLUMN_STEP = CARD_WIDTH + REGION_PADDING * 2 + 72;
export const STACK_GAP = 120;
