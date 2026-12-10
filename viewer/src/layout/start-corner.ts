import type { CardModel, RegionBox } from '../view-data/card-model';

export const EDGE_GAP = 24;

const CARD_GAP = 240;

const OUTER_FRAME_MARGIN = 48;

export interface ViewportCorner {
  x: number;
  y: number;
}

interface Corner {
  x: number;
  y: number;
}

function findContentCorner(contents: readonly Corner[], outermost: readonly Corner[]): Corner {
  const contentLeft = Math.min(...contents.map((corner) => corner.x));
  const contentTop = Math.min(...contents.map((corner) => corner.y));
  const frameLeft = Math.min(...outermost.map((corner) => corner.x));
  const frameTop = Math.min(...outermost.map((corner) => corner.y));

  return { x: Math.max(frameLeft, contentLeft - OUTER_FRAME_MARGIN), y: Math.max(frameTop, contentTop - OUTER_FRAME_MARGIN) };
}

export function computeStartCorner(cards: readonly CardModel[], regions: readonly RegionBox[], firstChange: CardModel | undefined, zoom: number): ViewportCorner {
  const contents = [...cards, ...regions.filter((box) => (box.level ?? 0) >= 1)];

  if (contents.length === 0) {
    return { x: EDGE_GAP, y: EDGE_GAP };
  }

  const corner = findContentCorner(contents, [...contents, ...regions]);
  const anchorX = firstChange === undefined ? corner.x : Math.max(corner.x, firstChange.x - CARD_GAP);
  const anchorY = firstChange === undefined ? corner.y : Math.max(corner.y, firstChange.y - CARD_GAP);

  return { x: EDGE_GAP - anchorX * zoom, y: EDGE_GAP - anchorY * zoom };
}
