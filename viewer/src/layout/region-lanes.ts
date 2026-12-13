import type { Region } from '../view-data/regions';

export interface RegionExtent {
  key: string;
  region: Region;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RegionViewport {
  x: number;
  y: number;
  zoom: number;
}

export interface CanvasSize {
  width: number;
  height: number;
}

export interface ScreenRegionLane {
  key: string;
  region: Region;
  label: string;
  left: number;
  top: number;
  width: number;
  showLabel: boolean;
  pinned: boolean;
  bounds: { x: number; y: number; width: number; height: number };
}

const PILL_INSET = 8;
const PILL_HEIGHT = 24;
const MIN_VISIBLE_WIDTH = 24;
const MIN_VISIBLE_HEIGHT = 16;
const MIN_LABEL_WIDTH = 104;

function computeStickyTop(rawTop: number, rawBottom: number): number {
  const naturalTop = rawTop + PILL_INSET;
  const maxTop = Math.max(naturalTop, rawBottom - PILL_HEIGHT - PILL_INSET);

  return Math.min(Math.max(PILL_INSET, naturalTop), maxTop);
}

function computeRegionLane(extent: RegionExtent, viewport: RegionViewport, size: CanvasSize): ScreenRegionLane | undefined {
  if (extent.width <= 0 || extent.height <= 0) {
    return undefined;
  }

  const rawLeft = extent.x * viewport.zoom + viewport.x;
  const rawRight = (extent.x + extent.width) * viewport.zoom + viewport.x;
  const rawTop = extent.y * viewport.zoom + viewport.y;
  const rawBottom = (extent.y + extent.height) * viewport.zoom + viewport.y;

  if (rawRight <= 0 || rawLeft >= size.width || rawBottom <= 0 || rawTop >= size.height) {
    return undefined;
  }

  const left = Math.max(0, rawLeft);
  const width = Math.min(size.width, rawRight) - left;
  const visibleHeight = Math.min(size.height, rawBottom) - Math.max(0, rawTop);

  if (width < MIN_VISIBLE_WIDTH || visibleHeight < MIN_VISIBLE_HEIGHT) {
    return undefined;
  }

  return {
    key: extent.key,
    region: extent.region,
    label: extent.label,
    left: left + PILL_INSET,
    top: computeStickyTop(rawTop, rawBottom),
    width,
    showLabel: width >= MIN_LABEL_WIDTH,
    pinned: rawTop < 0,
    bounds: { x: extent.x, y: extent.y, width: extent.width, height: extent.height },
  };
}

export function listScreenRegionLanes(extents: readonly RegionExtent[], viewport: RegionViewport, size: CanvasSize): ScreenRegionLane[] {
  if (size.width <= 0 || size.height <= 0 || viewport.zoom <= 0 || extents.length === 0) {
    return [];
  }

  return extents.flatMap((extent) => {
    const lane = computeRegionLane(extent, viewport, size);

    return lane === undefined ? [] : [lane];
  });
}
