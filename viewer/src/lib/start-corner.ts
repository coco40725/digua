import type { CardModel, RegionBox } from './card-model';

export const EDGE_GAP = 24;

const CARD_GAP = 240;

export interface ViewportCorner {
  x: number;
  y: number;
}

export function computeStartCorner(cards: readonly CardModel[], regions: readonly RegionBox[], firstChange: CardModel | undefined, zoom: number): ViewportCorner {
  const corners = [...cards, ...regions];

  if (corners.length === 0) {
    return { x: EDGE_GAP, y: EDGE_GAP };
  }

  const left = Math.min(...corners.map((corner) => corner.x));
  const top = Math.min(...corners.map((corner) => corner.y));
  const anchorX = firstChange === undefined ? left : Math.max(left, firstChange.x - CARD_GAP);
  const anchorY = firstChange === undefined ? top : Math.max(top, firstChange.y - CARD_GAP);

  return { x: EDGE_GAP - anchorX * zoom, y: EDGE_GAP - anchorY * zoom };
}
