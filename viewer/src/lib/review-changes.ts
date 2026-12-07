import type { ChangeKind, ChangeTrace, EntrypointPath, GraphNode, ImpactReport, SourceLocation, TableImpact } from './report-model';
import { mergeTables } from './table-impacts';

export type ReviewChangeKind = ChangeKind | 'signature';

export interface ReviewChange {
  key: string;
  symbolIds: string[];
  name: string;
  kind: ReviewChangeKind;
  location?: SourceLocation;
  entrypoints: EntrypointPath[];
  tables: TableImpact[];
}

function toReviewChange(change: ChangeTrace, nodes: ReadonlyMap<string, GraphNode>): ReviewChange {
  return {
    key: change.id,
    symbolIds: [change.id],
    name: change.name,
    kind: change.change,
    location: nodes.get(change.id)?.location,
    entrypoints: change.entrypoints,
    tables: change.tables,
  };
}

function isSignatureChange(group: readonly ChangeTrace[]): boolean {
  const kinds = new Set(group.map((change) => change.change));

  return group.length === 2 && kinds.has('added') && kinds.has('removed');
}

function mergeEntrypoints(changes: readonly ChangeTrace[]): EntrypointPath[] {
  const seen = new Map<string, EntrypointPath>();

  for (const entrypoint of changes.flatMap((change) => change.entrypoints)) {
    const key = `${entrypoint.kind}|${entrypoint.route}|${entrypoint.names.join('→')}`;

    if (!seen.has(key)) {
      seen.set(key, entrypoint);
    }
  }

  return [...seen.values()];
}

function mergeSignatureGroup(group: readonly ChangeTrace[], nodes: ReadonlyMap<string, GraphNode>): ReviewChange {
  const ordered = [...group].sort((left, right) => Number(right.change === 'added') - Number(left.change === 'added'));
  const [added] = ordered;

  return {
    key: added?.id ?? '',
    symbolIds: ordered.map((change) => change.id),
    name: added?.name ?? '',
    kind: 'signature',
    location: nodes.get(added?.id ?? '')?.location,
    entrypoints: mergeEntrypoints(ordered),
    tables: mergeTables(ordered.flatMap((change) => change.tables)),
  };
}

export function mergeSignatureChanges(report: ImpactReport): ReviewChange[] {
  const nodes = new Map(report.graph.nodes.map((node) => [node.id, node]));
  const groups = new Map<string, ChangeTrace[]>();

  for (const change of report.changes) {
    const key = `${nodes.get(change.id)?.location?.path ?? ''}|${change.name}`;

    groups.set(key, [...(groups.get(key) ?? []), change]);
  }

  return [...groups.values()].flatMap((group) =>
    isSignatureChange(group) ? [mergeSignatureGroup(group, nodes)] : group.map((change) => toReviewChange(change, nodes)));
}
