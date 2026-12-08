import { resolveCard } from './card-keys';
import type { GraphNode, ImpactReport } from './report-model';

export type NoteTarget = { symbol: string } | { card: string } | { table: string } | { route: string };

export interface Note {
  id: string;
  target: NoteTarget;
  text: string;
  author: string;
  created_at: string;
}

export interface NotePlacement {
  byCard: Map<string, Note[]>;
  byRoute: Map<string, Note[]>;
  byTarget: Map<string, Note[]>;
}

const ARCHITECTURE_CLASS_PREFIX = 'class:';

function compareNotes(left: Note, right: Note): number {
  return left.created_at.localeCompare(right.created_at) || left.id.localeCompare(right.id, undefined, { numeric: true });
}

type Slot = { shelf: 'byCard' | 'byRoute'; key: string };

function describeTarget(target: NoteTarget): string {
  if ('symbol' in target) {
    return target.symbol;
  }

  if ('table' in target) {
    return `table:${target.table}`;
  }

  return 'card' in target ? target.card : target.route;
}

function pushNote(shelf: Map<string, Note[]>, key: string, note: Note): void {
  shelf.set(key, [...(shelf.get(key) ?? []), note]);
}

function locateNote(target: NoteTarget, nodesById: Map<string, GraphNode>): Slot {
  if ('route' in target) {
    return { shelf: 'byRoute', key: target.route };
  }

  if ('table' in target) {
    return { shelf: 'byCard', key: `table:${target.table}` };
  }

  if ('card' in target) {
    return { shelf: 'byCard', key: target.card };
  }

  return { shelf: 'byCard', key: resolveCard(target.symbol, nodesById.get(target.symbol)).key };
}

export function mapNotesToCards(notes: readonly Note[], report: ImpactReport): NotePlacement {
  const nodesById = new Map(report.graph.nodes.map((node) => [node.id, node]));
  const placement: NotePlacement = { byCard: new Map(), byRoute: new Map(), byTarget: new Map() };
  const ordered = [...notes].sort(compareNotes);

  for (const note of ordered) {
    const slot = locateNote(note.target, nodesById);

    pushNote(placement[slot.shelf], slot.key, note);
    pushNote(placement.byTarget, describeTarget(note.target), note);
  }

  return placement;
}

export function listCardNotes(placement: NotePlacement, cardId: string, rowIds: readonly string[]): Note[] {
  const classKey = cardId.startsWith(ARCHITECTURE_CLASS_PREFIX) ? cardId.slice(ARCHITECTURE_CLASS_PREFIX.length) : cardId;
  const found = [classKey, ...rowIds].flatMap((key) => [...(placement.byCard.get(key) ?? []), ...(placement.byTarget.get(key) ?? [])]);
  const unique = new Map(found.map((note) => [note.id, note]));

  return [...unique.values()].sort(compareNotes);
}

export function countUnreadNotes(notes: readonly Note[], seenIds: ReadonlySet<string>): number {
  return notes.filter((note) => !seenIds.has(note.id)).length;
}
