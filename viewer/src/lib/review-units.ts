import type { BackendTree, GraphEdge, GraphNode, ImpactReport, TableImpact, TouchedPath, TouchedPathKind } from './report-model';
import { listEdgeTables } from './edge-tables';
import { translate } from './i18n/translate';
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
  routeKind?: TouchedPathKind;
  edges?: GraphEdge[];
  changeKeys?: string[];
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

interface UnitContext {
  nodes: ReadonlyMap<string, GraphNode>;
  treesByEntry: ReadonlyMap<string, BackendTree>;
  reviewKeys: ReadonlyMap<string, string>;
}

export const SCREEN_PATH_LABEL = translate('shell.reviewUnits.screenPathLabel');

export const SCREEN_PATH_HINT = translate('shell.reviewUnits.screenPathHint');
const TABLE_PREFIX = 'table:';

function deduplicateEdges(edges: readonly GraphEdge[]): GraphEdge[] {
  return [...new Map(edges.map((edge) => [`${edge.from}>${edge.to}>${edge.kind}`, edge])).values()];
}

function mergeTouchedPaths(touchedPaths: readonly TouchedPath[]): TouchedPath[] {
  const merged = new Map<string, TouchedPath>();

  for (const touched of touchedPaths) {
    const key = `${touched.kind}|${touched.page_id ?? ''}|${touched.route}`;
    const known = merged.get(key);

    merged.set(key, known === undefined ? touched : {
      ...known,
      entry_ids: [...new Set([...(known.entry_ids ?? []), ...(touched.entry_ids ?? [])])],
      change_ids: [...new Set([...known.change_ids, ...touched.change_ids])],
      frontend_edges: deduplicateEdges([...known.frontend_edges, ...touched.frontend_edges]),
      backend_edges: deduplicateEdges([...(known.backend_edges ?? []), ...(touched.backend_edges ?? [])]),
    });
  }

  return [...merged.values()];
}

function listPathEdges(touched: TouchedPath, context: UnitContext): GraphEdge[] {
  const treeEdges = (touched.entry_ids ?? []).flatMap((entryId) => context.treesByEntry.get(entryId)?.edges ?? []);

  return deduplicateEdges([...touched.frontend_edges, ...treeEdges, ...(touched.backend_edges ?? [])]);
}

function listPathTables(touched: TouchedPath, edges: readonly GraphEdge[], context: UnitContext): TableImpact[] {
  const treeTables = (touched.entry_ids ?? []).flatMap((entryId) => context.treesByEntry.get(entryId)?.tables ?? []);
  const edgeTables = listEdgeTables(edges);
  const knownTables = new Set(treeTables.map((table) => table.table));

  return mergeTables([...treeTables, ...edgeTables.filter((table) => !knownTables.has(table.table))]);
}

function describeRoutePath(touched: TouchedPath): string {
  return touched.kind === 'screen' ? SCREEN_PATH_LABEL : touched.route;
}

function buildRoutePath(unitKey: string, touched: TouchedPath, context: UnitContext): ImpactPath {
  const edges = listPathEdges(touched, context);
  const nodeIds = [...new Set([...edges.flatMap((edge) => [edge.from, edge.to]), ...touched.change_ids, ...(touched.entry_ids ?? [])])];
  const symbolIds = nodeIds.filter((nodeId) => !nodeId.startsWith(TABLE_PREFIX));
  const changeKeys = [...new Set(touched.change_ids.map((changeId) => context.reviewKeys.get(changeId) ?? changeId))];

  return {
    key: `${unitKey}|${touched.kind}|${touched.route}`,
    changeKey: changeKeys[0] ?? '',
    changeKeys,
    symbolIds,
    names: symbolIds.map((symbolId) => formatSymbolName(symbolId, context.nodes.get(symbolId)?.name ?? symbolId)),
    label: describeRoutePath(touched),
    routeKind: touched.kind,
    edges,
  };
}

function comparePaths(left: ImpactPath, right: ImpactPath): number {
  const measureRank = (path: ImpactPath) => (path.routeKind === 'screen' ? 1 : 0);

  return measureRank(left) - measureRank(right) || (right.changeKeys?.length ?? 0) - (left.changeKeys?.length ?? 0) || left.label.localeCompare(right.label);
}

function buildUnit(unitKey: string, touchedPaths: readonly TouchedPath[], context: UnitContext): ReviewUnit {
  const first = touchedPaths[0];
  const isPage = first?.page_id !== undefined;
  const entryNode = context.nodes.get(isPage ? (first?.page_id ?? '') : (first?.entry_ids?.[0] ?? ''));
  const paths = touchedPaths.map((touched) => buildRoutePath(unitKey, touched, context)).sort(comparePaths);
  const tables = touchedPaths.flatMap((touched) => listPathTables(touched, listPathEdges(touched, context), context));

  return {
    key: unitKey,
    kind: isPage ? 'page' : 'api',
    title: isPage ? (entryNode?.entrypoint?.route ?? first?.route ?? unitKey) : (first?.route ?? unitKey),
    entryKind: entryNode?.entrypoint?.kind ?? (isPage ? 'page' : undefined),
    isTest: isPage && isTestLocation(entryNode?.location?.path),
    changeKeys: [...new Set(paths.flatMap((path) => path.changeKeys ?? []))],
    tables: mergeTables(tables),
    paths,
  };
}

function describeUnitKey(touched: TouchedPath, nodes: ReadonlyMap<string, GraphNode>): string {
  if (touched.page_id !== undefined) {
    return `page:${nodes.get(touched.page_id)?.entrypoint?.route ?? touched.page_id}`;
  }

  return `${nodes.get(touched.entry_ids?.[0] ?? '')?.entrypoint?.kind ?? 'entry'}:${touched.route}`;
}

function groupTouchedPaths(touchedPaths: readonly TouchedPath[], nodes: ReadonlyMap<string, GraphNode>): Map<string, TouchedPath[]> {
  const groups = new Map<string, TouchedPath[]>();

  for (const touched of touchedPaths) {
    const key = describeUnitKey(touched, nodes);

    groups.set(key, [...(groups.get(key) ?? []), touched]);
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
  const context: UnitContext = {
    nodes,
    treesByEntry: new Map((report.backend_trees ?? []).map((tree) => [tree.entry_id, tree])),
    reviewKeys: new Map(changes.flatMap((change) => change.symbolIds.map((symbolId) => [symbolId, change.key] as const))),
  };
  const groups = groupTouchedPaths(mergeTouchedPaths(report.touched_paths ?? []), nodes);
  const units = [...groups.entries()].map(([unitKey, touchedPaths]) => buildUnit(unitKey, touchedPaths, context));

  return {
    page: units.filter((unit) => unit.kind === 'page').sort(compareUnits),
    api: units.filter((unit) => unit.kind === 'api').sort(compareUnits),
  };
}

export function countCountedUnits(units: readonly ReviewUnit[]): number {
  return units.filter((unit) => !unit.isTest).length;
}
