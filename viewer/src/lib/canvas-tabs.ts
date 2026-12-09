export type FocusLayout = 'split' | 'tabs';

export type CanvasTab = 'map' | 'focus';

export function selectCanvasTab(current: CanvasTab, previousCount: number, count: number): CanvasTab {
  if (count === 0) {
    return 'map';
  }

  return previousCount === 0 ? 'focus' : current;
}

export function countFocusItems(routeCount: number, traceStartCount: number): number {
  return routeCount > 0 ? routeCount : traceStartCount;
}
