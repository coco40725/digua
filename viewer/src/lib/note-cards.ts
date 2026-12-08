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
}

type Slot = { shelf: 'byCard' | 'byRoute'; key: string };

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
  const placement: NotePlacement = { byCard: new Map(), byRoute: new Map() };
  const ordered = [...notes].sort((left, right) => left.created_at.localeCompare(right.created_at));

  for (const note of ordered) {
    const slot = locateNote(note.target, nodesById);
    const shelf = placement[slot.shelf];

    shelf.set(slot.key, [...(shelf.get(slot.key) ?? []), note]);
  }

  return placement;
}
