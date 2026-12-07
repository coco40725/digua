type Point = { x: number; y: number };

const CORNER_RADIUS = 12;

function computeCornerPoint(from: Point, to: Point, distance: number): Point {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;

  return { x: from.x + ((to.x - from.x) / length) * distance, y: from.y + ((to.y - from.y) / length) * distance };
}

export function formatRoutePath(points: readonly Point[]): string {
  const [first, ...rest] = points;

  if (first === undefined) {
    return '';
  }

  const segments = rest.map((point, index) => {
    const previous = points[index] ?? first;
    const next = rest[index + 1];

    if (next === undefined) {
      return `L ${point.x} ${point.y}`;
    }

    const radius = Math.min(CORNER_RADIUS, Math.hypot(point.x - previous.x, point.y - previous.y) / 2, Math.hypot(next.x - point.x, next.y - point.y) / 2);
    const before = computeCornerPoint(point, previous, radius);
    const after = computeCornerPoint(point, next, radius);

    return `L ${before.x} ${before.y} Q ${point.x} ${point.y} ${after.x} ${after.y}`;
  });

  return [`M ${first.x} ${first.y}`, ...segments].join(' ');
}
