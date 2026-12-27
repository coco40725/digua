import type { EdgeModel } from '../view-data/card-model';

export type RelationHover = { kind: 'row'; rowId: string } | { kind: 'trunk' | 'line'; edgeId: string };

const readRowId = (handle: string) => handle.slice(handle.indexOf(':') + 1);

export function formatTrunkKey(edge: EdgeModel): string {
  return `${edge.sourceHandle}|${edge.ends?.source ?? ''}`;
}

export function listHoveredRelations(edges: readonly EdgeModel[], hover: RelationHover | undefined): EdgeModel[] {
  const relations = edges.filter((edge) => edge.ends !== undefined);

  if (hover === undefined) {
    return [];
  }

  if (hover.kind === 'row') {
    return relations.filter((edge) => readRowId(edge.sourceHandle) === hover.rowId || readRowId(edge.targetHandle) === hover.rowId);
  }

  const hovered = relations.find((edge) => edge.id === hover.edgeId);

  if (hovered === undefined || hover.kind === 'line') {
    return hovered === undefined ? [] : [hovered];
  }

  return relations.filter((edge) => formatTrunkKey(edge) === formatTrunkKey(hovered));
}

export function collectRelationRows(relations: readonly EdgeModel[]): ReadonlySet<string> {
  return new Set(relations.flatMap((edge) => [readRowId(edge.sourceHandle), readRowId(edge.targetHandle)]));
}
