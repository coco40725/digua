export interface ArcSpan {
  id: string;
  from: number;
  to: number;
}

export const ARC_BASE = 34;
export const ARC_GAP = 8;
export const ARC_OUT = 0.35;
export const ARC_IN = 0.65;
const ARC_MARGIN = 10;

const measureLength = (span: ArcSpan) => Math.abs(span.to - span.from);
const measureLow = (span: ArcSpan) => Math.min(span.from, span.to);
const measureHigh = (span: ArcSpan) => Math.max(span.from, span.to);
const isApart = (one: ArcSpan, other: ArcSpan) => measureHigh(one) + ARC_MARGIN <= measureLow(other) || measureHigh(other) + ARC_MARGIN <= measureLow(one);
const compareIds = (one: string, other: string) => (one < other ? -1 : Number(one > other));

export function placeArcLanes(spans: readonly ArcSpan[]): Map<string, number> {
  const lanes: ArcSpan[][] = [];
  const assigned = new Map<string, number>();
  const sorted = [...spans].sort((one, other) => measureLength(one) - measureLength(other) || measureLow(one) - measureLow(other) || compareIds(one.id, other.id));

  for (const span of sorted) {
    const free = lanes.findIndex((lane) => lane.every((other) => isApart(span, other)));
    const lane = free === -1 ? lanes.length : free;

    lanes[lane] = [...(lanes[lane] ?? []), span];
    assigned.set(span.id, lane);
  }

  return assigned;
}

export function countArcLanes(spans: readonly ArcSpan[]): number {
  return Math.max(0, ...[...placeArcLanes(spans).values()].map((lane) => lane + 1));
}

export function measureArcRoom(laneCount: number): number {
  return laneCount === 0 ? 0 : ARC_BASE + (laneCount - 1) * ARC_GAP;
}
