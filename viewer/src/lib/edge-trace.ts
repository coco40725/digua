import type { CardModel, EdgeModel } from './card-model';

export type TraceDirection = 'down' | 'up' | 'both';

export const TRACE_DIRECTIONS: readonly TraceDirection[] = ['down', 'up', 'both'];

export const TRACE_LABELS: Record<TraceDirection, string> = { down: '往下', up: '往上', both: '全部' };

export const TRACE_HINTS: Record<TraceDirection, string> = {
  down: '從這張卡出發，會跑到哪些地方',
  up: '哪些地方會走到這張卡',
  both: '經過這張卡的整條鏈',
};

interface TracePoint {
  cardId: string;
  rowId?: string;
}

type EdgeSide = 'source' | 'target';

const OPPOSITE: Record<EdgeSide, EdgeSide> = { source: 'target', target: 'source' };

function readRowId(handle: string): string | undefined {
  const separator = handle.indexOf(':');

  return separator < 0 ? undefined : handle.slice(separator + 1);
}

function readEnd(edge: EdgeModel, side: EdgeSide): TracePoint {
  return side === 'source' ? { cardId: edge.source, rowId: readRowId(edge.sourceHandle) } : { cardId: edge.target, rowId: readRowId(edge.targetHandle) };
}

function isLeaving(edge: EdgeModel, point: TracePoint, side: EdgeSide): boolean {
  const end = readEnd(edge, side);

  return end.cardId === point.cardId && (point.rowId === undefined || end.rowId === undefined || end.rowId === point.rowId);
}

const FOLDER_CARD_PATTERN = /^(module|project|rest):/;

function isFolderCard(cardId: string): boolean {
  return FOLDER_CARD_PATTERN.test(cardId);
}

function collectOneWay(edges: readonly EdgeModel[], start: TracePoint, from: EdgeSide): Set<string> {
  const tracedIds = new Set<string>();
  const visited = new Set<string>();
  const pending: TracePoint[] = [start];

  for (let point = pending.shift(); point !== undefined; point = pending.shift()) {
    const key = `${point.cardId}|${point.rowId ?? ''}`;

    if (visited.has(key)) {
      continue;
    }

    visited.add(key);

    for (const edge of edges.filter((candidate) => !tracedIds.has(candidate.id) && isLeaving(candidate, point, from))) {
      const next = readEnd(edge, OPPOSITE[from]);

      tracedIds.add(edge.id);

      if (!isFolderCard(next.cardId)) {
        pending.push(next);
      }
    }
  }

  return tracedIds;
}

export function locateTraceStart(cards: readonly CardModel[], focusId: string): TracePoint | undefined {
  const card = cards.find((candidate) => candidate.id === focusId || candidate.members.some((row) => row.id === focusId));

  return card && { cardId: card.id, rowId: card.id === focusId ? undefined : focusId };
}

export function collectTracedEdges(edges: readonly EdgeModel[], starts: readonly TracePoint[], direction: TraceDirection): Set<string> {
  const downIds = direction === 'up' ? [] : starts.flatMap((start) => [...collectOneWay(edges, start, 'source')]);
  const upIds = direction === 'down' ? [] : starts.flatMap((start) => [...collectOneWay(edges, start, 'target')]);

  return new Set([...downIds, ...upIds]);
}
