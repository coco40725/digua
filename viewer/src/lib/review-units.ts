import type { EntrypointPath, GraphNode, ImpactReport, TableImpact } from './report-model';
import type { ReviewChange } from './review-changes';
import { formatSymbolName } from './symbol-names';
import { isWrittenTable, mergeTables } from './table-impacts';
import { isTestLocation } from './test-locations';

export type UnitKind = 'page' | 'api';

export interface PathHop {
  target: string;
  member?: string;
  name: string;
  kind: string;
}

export interface ImpactPath {
  key: string;
  changeKey: string;
  symbolIds: string[];
  names: string[];
  label: string;
  hops?: PathHop[];
}

export interface ReviewUnit {
  key: string;
  kind: UnitKind;
  title: string;
  entryKind?: string;
  isTest: boolean;
  changeKeys: string[];
  tables: TableImpact[];
  paths: ImpactPath[];
}

export type ReviewUnits = Record<UnitKind, ReviewUnit[]>;

interface ReachedPath {
  change: ReviewChange;
  entrypoint: EntrypointPath;
}

function describePath(reached: ReachedPath, nodes: ReadonlyMap<string, GraphNode>): string {
  const changed = reached.change.name;
  const entryIndex = reached.entrypoint.path.findIndex((symbolId, index) => index > 0 && nodes.get(symbolId)?.layer === 'backend-entry');
  const entryName = reached.entrypoint.names[entryIndex];

  return entryIndex > 0 && entryName !== undefined && entryName !== changed ? `${entryName} → ${changed}` : changed;
}

function buildPaths(reachedPaths: readonly ReachedPath[], nodes: ReadonlyMap<string, GraphNode>): ImpactPath[] {
  const seen = new Set<string>();
  const paths: ImpactPath[] = [];

  for (const reached of reachedPaths) {
    const names = reached.entrypoint.path.map((symbolId, index) => formatSymbolName(symbolId, reached.entrypoint.names[index] ?? symbolId));
    const signature = `${reached.entrypoint.route}|${names.join('→')}`;

    if (seen.has(signature)) {
      continue;
    }

    seen.add(signature);
    paths.push({ key: `${reached.change.key}|${signature}`, changeKey: reached.change.key, symbolIds: reached.entrypoint.path, names, label: describePath(reached, nodes) });
  }

  return paths;
}

function buildEntryUnit(key: string, reachedPaths: readonly ReachedPath[], nodes: ReadonlyMap<string, GraphNode>): ReviewUnit {
  const entrypoint = reachedPaths[0]?.entrypoint;
  const kind: UnitKind = entrypoint?.kind === 'page' ? 'page' : 'api';
  const changes = [...new Map(reachedPaths.map((reached) => [reached.change.key, reached.change])).values()];
  const pageLocation = nodes.get(entrypoint?.path[0] ?? '')?.location?.path;

  return {
    key,
    kind,
    title: entrypoint?.route ?? key,
    entryKind: entrypoint?.kind,
    isTest: kind === 'page' && isTestLocation(pageLocation),
    changeKeys: changes.map((change) => change.key),
    tables: mergeTables(changes.flatMap((change) => change.tables)),
    paths: buildPaths(reachedPaths, nodes),
  };
}

function groupEntrypointPaths(changes: readonly ReviewChange[]): Map<string, ReachedPath[]> {
  const groups = new Map<string, ReachedPath[]>();

  for (const change of changes) {
    for (const entrypoint of change.entrypoints) {
      const key = `${entrypoint.kind}:${entrypoint.route}`;

      groups.set(key, [...(groups.get(key) ?? []), { change, entrypoint }]);
    }
  }

  return groups;
}

function compareUnits(left: ReviewUnit, right: ReviewUnit): number {
  const countWrites = (unit: ReviewUnit) => unit.tables.filter(isWrittenTable).length;

  return Number(left.isTest) - Number(right.isTest)
    || right.changeKeys.length - left.changeKeys.length
    || countWrites(right) - countWrites(left)
    || left.title.localeCompare(right.title);
}

export function buildReviewUnits(report: ImpactReport, changes: readonly ReviewChange[]): ReviewUnits {
  const nodes = new Map(report.graph.nodes.map((node) => [node.id, node]));
  const entryUnits = [...groupEntrypointPaths(changes).entries()].map(([key, reached]) => buildEntryUnit(key, reached, nodes));

  return {
    page: entryUnits.filter((unit) => unit.kind === 'page').sort(compareUnits),
    api: entryUnits.filter((unit) => unit.kind === 'api').sort(compareUnits),
  };
}

export function countCountedUnits(units: readonly ReviewUnit[]): number {
  return units.filter((unit) => !unit.isTest).length;
}
