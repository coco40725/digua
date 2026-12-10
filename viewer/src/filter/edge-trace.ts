import { translate } from '../i18n/translate';
import type { CardModel, EdgeModel } from '../view-data/card-model';

export type TraceDirection = 'down' | 'up' | 'both' | 'hidden';

export type TraceFlow = NonNullable<EdgeModel['trace']>;

export const TRACE_DIRECTIONS: readonly TraceDirection[] = ['down', 'up', 'both', 'hidden'];

export const TRACE_LABELS: Record<TraceDirection, string> = { down: translate('canvas.trace.down'), up: translate('canvas.trace.up'), both: translate('canvas.trace.both'), hidden: translate('canvas.trace.hidden') };

export const TRACE_HINTS: Record<TraceDirection, string> = {
  down: translate('canvas.trace.downHint'),
  up: translate('canvas.trace.upHint'),
  both: translate('canvas.trace.bothHint'),
  hidden: translate('canvas.trace.hiddenHint'),
};

interface TracePoint {
  cardId: string;
  rowId?: string;
}

export interface TraceStart {
  point: TracePoint;
  direction: TraceDirection;
}

type EdgeSide = 'source' | 'target';

function readRowId(handle: string): string | undefined {
  const separator = handle.indexOf(':');

  return separator < 0 ? undefined : handle.slice(separator + 1);
}

function readEnd(edge: EdgeModel, side: EdgeSide): TracePoint {
  return side === 'source' ? { cardId: edge.source, rowId: readRowId(edge.sourceHandle) } : { cardId: edge.target, rowId: readRowId(edge.targetHandle) };
}

function isTouching(edge: EdgeModel, point: TracePoint, side: EdgeSide): boolean {
  const end = readEnd(edge, side);

  return end.cardId === point.cardId && (point.rowId === undefined || end.rowId === undefined || end.rowId === point.rowId);
}

export function locateTraceStart(cards: readonly CardModel[], focusId: string): TracePoint | undefined {
  const card = cards.find((candidate) => candidate.id === focusId || candidate.members.some((row) => row.id === focusId));

  return card && { cardId: card.id, rowId: card.id === focusId ? undefined : focusId };
}

export interface TraceStartParts {
  name: string;
  owner?: string;
}

export function findTraceStartParts(cards: readonly CardModel[], focusId: string): TraceStartParts {
  const card = cards.find((candidate) => candidate.id === focusId || candidate.members.some((row) => row.id === focusId));
  const row = card?.members.find((candidate) => candidate.id === focusId);

  if (card === undefined) {
    return { name: focusId };
  }

  return row === undefined ? { name: card.title } : { name: row.label, owner: card.title };
}

export function describeTraceStart(cards: readonly CardModel[], focusId: string): string {
  const card = cards.find((candidate) => candidate.id === focusId || candidate.members.some((row) => row.id === focusId));
  const row = card?.members.find((candidate) => candidate.id === focusId);

  if (card === undefined) {
    return focusId;
  }

  if (row === undefined) {
    return card.title;
  }

  return card.kind === 'database' ? row.label : `${row.label} · ${card.title}`;
}

export function collectTracedEdges(edges: readonly EdgeModel[], starts: readonly TraceStart[]): Map<string, TraceFlow> {
  const flowsById = new Map<string, TraceFlow>();
  const upStarts = starts.filter((start) => start.direction === 'up' || start.direction === 'both');
  const downStarts = starts.filter((start) => start.direction === 'down' || start.direction === 'both');

  const ownEdges = edges.filter((edge) => edge.foldedSource !== true && edge.foldedTarget !== true);

  ownEdges.filter((edge) => upStarts.some((start) => isTouching(edge, start.point, 'target'))).forEach((edge) => flowsById.set(edge.id, 'up'));
  ownEdges.filter((edge) => edge.offChange !== true && downStarts.some((start) => isTouching(edge, start.point, 'source'))).forEach((edge) => flowsById.set(edge.id, 'down'));

  return flowsById;
}
