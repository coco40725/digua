import type { ChangeTrace, EntrypointPath, GraphEdgeKind, GraphNode, ImpactReport, NodeLayer } from './report-model.ts';

export const MAX_COLLAPSED_ENTRYPOINTS = 6;

export type ViewEdgeKind = GraphEdgeKind | 'summary' | 'summary-writes' | 'summary-reads';

export interface ViewState {
  selectedChangeIds: Set<string>;
  expandedPathKeys: Set<string>;
  expandedOverflowChangeIds: Set<string>;
  expandedReadTableChangeIds: Set<string>;
  isFullGraph: boolean;
}

export interface ViewNode {
  id: string;
  label: string;
  layer: NodeLayer | 'overflow';
  change: string;
  isEntrypoint: boolean;
  overflowChangeId?: string;
  overflowKind?: 'entrypoints' | 'read-tables';
}

export interface ViewEdge {
  id: string;
  source: string;
  target: string;
  kind: ViewEdgeKind;
  label: string;
  pathKey?: string;
}

export interface ViewElements {
  nodes: ViewNode[];
  edges: ViewEdge[];
}

export function createViewState(): ViewState {
  return { selectedChangeIds: new Set(), expandedPathKeys: new Set(), expandedOverflowChangeIds: new Set(), expandedReadTableChangeIds: new Set(), isFullGraph: false };
}

export function createPathKey(changeId: string, entrypointId: string): string {
  return `${changeId}|${entrypointId}`;
}

export function sortEntrypoints(entrypoints: EntrypointPath[]): EntrypointPath[] {
  return [...entrypoints].sort((left, right) => Number(right.kind === 'page') - Number(left.kind === 'page') || left.route.localeCompare(right.route));
}

export function listDistinctEntrypoints(entrypoints: EntrypointPath[]): EntrypointPath[] {
  const shortestByRoute = new Map<string, EntrypointPath>();

  for (const entrypoint of entrypoints) {
    const key = `${entrypoint.kind} ${entrypoint.route}`;
    const existing = shortestByRoute.get(key);

    if (existing === undefined || entrypoint.path.length < existing.path.length) {
      shortestByRoute.set(key, entrypoint);
    }
  }

  return sortEntrypoints([...shortestByRoute.values()]);
}

export class ViewBuilder {
  readonly #report: ImpactReport;
  readonly #nodesById: Map<string, GraphNode>;
  readonly #edgeKindsByPair: Map<string, GraphEdgeKind>;

  constructor(report: ImpactReport) {
    this.#report = report;
    this.#nodesById = new Map(report.graph.nodes.map((node) => [node.id, node]));
    this.#edgeKindsByPair = new Map(report.graph.edges.map((edge) => [`${edge.from}→${edge.to}`, edge.kind]));
  }

  findNode(id: string): GraphNode | undefined {
    return this.#nodesById.get(id);
  }

  listSelectedChanges(state: ViewState): ChangeTrace[] {
    return this.#report.changes.filter((change) => state.selectedChangeIds.has(change.id));
  }

  build(state: ViewState): ViewElements {
    const elements = new ElementCollector(this.#nodesById);
    const changes = this.listSelectedChanges(state);

    for (const change of changes) {
      if (state.isFullGraph) {
        this.#addFullGraph(change, elements);
      } else {
        this.#addSummary(change, state, elements);
      }
    }

    return elements.toElements();
  }

  countFullGraphNodes(state: ViewState): number {
    return new Set(this.listSelectedChanges(state).flatMap((change) => change.nodes)).size;
  }

  #addFullGraph(change: ChangeTrace, elements: ElementCollector): void {
    const nodeIds = new Set(change.nodes);

    nodeIds.forEach((id) => elements.addGraphNode(id));

    for (const edge of this.#report.graph.edges) {
      if (nodeIds.has(edge.from) && nodeIds.has(edge.to)) {
        elements.addEdge(edge.from, edge.to, edge.kind, '');
      }
    }
  }

  #addSummary(change: ChangeTrace, state: ViewState, elements: ElementCollector): void {
    const entrypoints = listDistinctEntrypoints(change.entrypoints);
    const isOverflowExpanded = state.expandedOverflowChangeIds.has(change.id);
    const visibleEntrypoints = isOverflowExpanded ? entrypoints : entrypoints.slice(0, MAX_COLLAPSED_ENTRYPOINTS);

    elements.addGraphNode(change.id, describeChangeSubtitle(change));

    for (const entrypoint of visibleEntrypoints) {
      this.#addEntrypointPath(change.id, entrypoint, state.expandedPathKeys.has(createPathKey(change.id, entrypoint.id)), elements);
    }

    if (visibleEntrypoints.length < entrypoints.length) {
      elements.addOverflow(change.id, 'entrypoints', `還有 ${entrypoints.length - visibleEntrypoints.length} 個入口`, true);
    }

    const writtenTables = change.tables.filter((table) => table.operations.some((operation) => operation !== 'select'));
    const readTables = change.tables.filter((table) => !writtenTables.includes(table));
    const isReadExpanded = state.expandedReadTableChangeIds.has(change.id);

    for (const table of [...writtenTables, ...(isReadExpanded ? readTables : [])]) {
      const isWritten = writtenTables.includes(table);
      const tableId = `table:${table.table}`;

      elements.addGraphNode(tableId, isWritten ? '寫入' : '讀取');
      elements.addEdge(change.id, tableId, isWritten ? 'summary-writes' : 'summary-reads', isWritten ? '寫入' : '讀取');
    }

    if (!isReadExpanded && readTables.length > 0) {
      elements.addOverflow(change.id, 'read-tables', `另外讀 ${readTables.length} 張表`, false);
    }
  }

  #addEntrypointPath(changeId: string, entrypoint: EntrypointPath, isExpanded: boolean, elements: ElementCollector): void {
    const pathKey = createPathKey(changeId, entrypoint.id);
    const hiddenStepCount = entrypoint.path.length - 2;

    if (hiddenStepCount <= 0 || isExpanded) {
      entrypoint.path.forEach((id, index) => elements.addPathNode(id, entrypoint.names[index] ?? id));
      entrypoint.path.slice(1).forEach((id, index) => {
        const from = entrypoint.path[index] ?? id;

        elements.addEdge(from, id, this.#edgeKindsByPair.get(`${from}→${id}`) ?? 'calls', '', pathKey);
      });

      return;
    }

    elements.addGraphNode(entrypoint.id);
    elements.addEdge(entrypoint.id, changeId, 'summary', `經過 ${hiddenStepCount} 層`, pathKey);
  }
}

class ElementCollector {
  readonly #nodesById: Map<string, GraphNode>;
  readonly #viewNodes = new Map<string, ViewNode>();
  readonly #viewEdges = new Map<string, ViewEdge>();

  constructor(nodesById: Map<string, GraphNode>) {
    this.#nodesById = nodesById;
  }

  addGraphNode(id: string, subtitle?: string): void {
    const node = this.#nodesById.get(id);

    if (node === undefined || this.#viewNodes.has(id)) {
      return;
    }

    const label = `${describeTitle(node)}\n${subtitle ?? describeSubtitle(node)}`;

    this.#viewNodes.set(id, { id, label, layer: node.layer, change: node.change ?? '', isEntrypoint: node.entrypoint !== undefined });
  }

  addPathNode(id: string, name: string): void {
    if (this.#nodesById.has(id)) {
      this.addGraphNode(id);

      return;
    }

    const layer = id.startsWith('ts:') ? 'frontend' : 'backend';
    const title = describeTitle({ id, name, layer } as GraphNode);

    this.#viewNodes.set(id, { id, label: `${title}\n${SUBTITLES_BY_LAYER[layer] ?? layer}`, layer, change: '', isEntrypoint: false });
  }

  addOverflow(changeId: string, kind: 'entrypoints' | 'read-tables', label: string, pointsToChange: boolean): void {
    const id = `overflow:${kind}:${changeId}`;

    this.#viewNodes.set(id, { id, label: `${label}\n點一下展開`, layer: 'overflow', change: '', isEntrypoint: false, overflowChangeId: changeId, overflowKind: kind });

    if (pointsToChange) {
      this.addEdge(id, changeId, 'summary', '', undefined);
    } else {
      this.addEdge(changeId, id, 'summary-reads', '', undefined);
    }
  }

  addEdge(source: string, target: string, kind: ViewEdgeKind, label: string, pathKey?: string): void {
    const id = `${source}→${target}→${kind}`;

    if (source === target || this.#viewEdges.has(id)) {
      return;
    }

    this.#viewEdges.set(id, { id, source, target, kind, label, ...(pathKey === undefined ? {} : { pathKey }) });
  }

  toElements(): ViewElements {
    const edges = [...this.#viewEdges.values()].filter((edge) => this.#viewNodes.has(edge.source) && this.#viewNodes.has(edge.target));

    return { nodes: [...this.#viewNodes.values()], edges };
  }
}

const SUBTITLES_BY_ENTRYPOINT: Record<string, string> = { page: '頁面', http: 'HTTP API', graphql: 'GraphQL', grpc: 'gRPC', job: '背景工作', main: '程式進入點' };
const SUBTITLES_BY_LAYER: Record<string, string> = { frontend: '前端', request: 'GraphQL 文件', backend: '後端', table: '資料表' };

function describeTitle(node: GraphNode): string {
  const title = node.entrypoint?.route ?? node.name.split('(')[0] ?? node.name;

  return title.length > 36 ? `…${title.slice(-35)}` : title;
}

function describeSubtitle(node: GraphNode): string {
  if (node.entrypoint !== undefined) {
    return SUBTITLES_BY_ENTRYPOINT[node.entrypoint.kind] ?? node.entrypoint.kind;
  }

  return SUBTITLES_BY_LAYER[node.layer] ?? node.layer;
}

function describeChangeSubtitle(change: ChangeTrace): string {
  const changeLabel = change.change === 'added' ? '新增' : change.change === 'removed' ? '刪除' : '內容修改';

  const entrypointCount = listDistinctEntrypoints(change.entrypoints).length;

  return entrypointCount === 0 ? `${changeLabel} · 追不到入口` : `${changeLabel} · ${entrypointCount} 個入口`;
}
