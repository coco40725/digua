import type { CanvasModel } from '../view-data/card-model';
import type { Arrangement, ElkVariant } from './elk-variants';

export interface Point {
  x: number;
  y: number;
}

export interface Viewport extends Point {
  zoom: number;
}

export interface ScreenAnchor {
  targetId: string;
  screen: Point;
  expiresAt: number;
}

const REGION_PREFIX = 'region:';
const GROUP_PREFIX = 'group:';

export function findPlacement(canvas: CanvasModel | undefined, targetId: string): Point | undefined {
  const regionKey = targetId.startsWith(REGION_PREFIX) ? targetId.slice(REGION_PREFIX.length) : `${GROUP_PREFIX}${targetId}`;
  const card = canvas?.cards.find((candidate) => candidate.id === targetId);
  const region = canvas?.regions.find((box) => (box.key ?? box.region) === regionKey);

  return card ?? region;
}

export function createAnchor(targetId: string, placement: Point, viewport: Viewport, expiresAt: number): ScreenAnchor {
  return { targetId, screen: { x: placement.x * viewport.zoom + viewport.x, y: placement.y * viewport.zoom + viewport.y }, expiresAt };
}

export function computeAnchoredViewport(anchor: ScreenAnchor, placement: Point, zoom: number): Viewport {
  return { zoom, x: anchor.screen.x - placement.x * zoom, y: anchor.screen.y - placement.y * zoom };
}

export function filterStickyVariants(variants: readonly ElkVariant[], sticky: Arrangement | undefined): ElkVariant[] {
  const kept = variants.filter((variant) => variant.arrangement === sticky);

  return kept.length > 0 ? kept : [...variants];
}
