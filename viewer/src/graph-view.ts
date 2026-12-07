import cytoscape, { type Core, type ElementDefinition, type NodeSingular, type StylesheetJson } from 'cytoscape';
import dagre from 'cytoscape-dagre';
import { describeNodeLabel } from './labels.ts';
import type { GraphEdge, GraphNode, ImpactReport, NodeLayer } from './report-model.ts';
import { readThemeColors, type ThemeName } from './theme.ts';

cytoscape.use(dagre);

const MIN_READABLE_ZOOM = 0.6;
const FOCUS_MAX_ZOOM = 1.2;
const LAYOUT_OPTIONS = { name: 'dagre', rankDir: 'LR', nodeSep: 16, rankSep: 110, edgeSep: 8, animate: false, fit: true, padding: 40 } as const;

export interface GraphViewEvents {
  onNodeSelected: (node: GraphNode | undefined) => void;
  onNodeClicked: (node: GraphNode) => boolean;
}

export class GraphView {
  readonly cy: Core;
  readonly #nodesById: Map<string, GraphNode>;
  readonly #edges: GraphEdge[];
  readonly #hiddenLayers = new Set<NodeLayer>();

  constructor(container: HTMLElement, report: ImpactReport, theme: ThemeName, events: GraphViewEvents) {
    this.#nodesById = new Map(report.graph.nodes.map((node) => [node.id, node]));
    this.#edges = report.graph.edges;
    this.cy = cytoscape({ container, style: buildStyle(theme), wheelSensitivity: 0.25, minZoom: 0.05, maxZoom: 3 });
    this.cy.on('tap', 'node', (event) => {
      const node = this.#nodesById.get(event.target.id());

      if (node !== undefined && !events.onNodeClicked(node)) {
        events.onNodeSelected(node);
      }
    });
    this.cy.on('tap', (event) => {
      if (event.target === this.cy) {
        events.onNodeSelected(undefined);
      }
    });
    new ResizeObserver(() => this.cy.resize()).observe(container);
  }

  findNode(id: string): GraphNode | undefined {
    return this.#nodesById.get(id);
  }

  listNodes(): GraphNode[] {
    return this.cy.nodes().map((element) => this.#nodesById.get(element.id())).filter((node): node is GraphNode => node !== undefined);
  }

  showNodes(nodeIds: ReadonlySet<string>): void {
    const elements = buildElements(nodeIds, this.#nodesById, this.#edges);

    this.cy.elements().remove();
    this.cy.add(elements);
    this.#applyHiddenLayers();

    const layout = this.cy.layout(LAYOUT_OPTIONS);

    layout.one('layoutstop', () => this.#focusChangesWhenUnreadable());
    layout.run();
  }

  #focusChangesWhenUnreadable(): void {
    const changed = this.cy.nodes('[change != ""]');

    if (this.cy.zoom() >= MIN_READABLE_ZOOM || changed.empty()) {
      return;
    }

    const busiestChange = changed.max((node) => node.degree(false)).ele;

    this.cy.zoom(Math.min(MIN_READABLE_ZOOM * 1.5, FOCUS_MAX_ZOOM));
    this.cy.center(busiestChange);
  }

  isShowingEverything(): boolean {
    const visible = this.cy.elements(':visible').renderedBoundingBox();

    return visible.x1 >= 0 && visible.y1 >= 0 && visible.x2 <= this.cy.width() && visible.y2 <= this.cy.height();
  }

  setTheme(theme: ThemeName): void {
    this.cy.style(buildStyle(theme));
  }

  toggleLayer(layer: NodeLayer): boolean {
    if (this.#hiddenLayers.has(layer)) {
      this.#hiddenLayers.delete(layer);
    } else {
      this.#hiddenLayers.add(layer);
    }

    this.#applyHiddenLayers();

    return !this.#hiddenLayers.has(layer);
  }

  focusNode(id: string): void {
    const element = this.cy.getElementById(id);

    if (element.empty()) {
      return;
    }

    this.cy.elements().unselect();
    element.select();
    this.cy.animate({ center: { eles: element }, zoom: Math.max(this.cy.zoom(), 1) }, { duration: 250 });
  }

  highlightNeighborhood(id: string | undefined): void {
    this.clearHighlight();

    if (id === undefined) {
      return;
    }

    const element = this.cy.getElementById(id);
    const related = element.union(element.predecessors()).union(element.successors());

    this.cy.elements().not(related).addClass('faded');
    element.addClass('focused');
  }

  highlightPath(fromId: string, toId: string): boolean {
    const forward = this.#findPath(fromId, toId);
    const path = forward ?? this.#findPath(toId, fromId);

    this.clearHighlight();

    if (path === undefined) {
      return false;
    }

    this.cy.elements().not(path).addClass('faded');
    path.addClass('on-path');

    return true;
  }

  clearHighlight(): void {
    this.cy.elements().removeClass('faded focused on-path');
  }

  fit(): void {
    this.cy.animate({ fit: { eles: this.cy.elements(':visible'), padding: 40 } }, { duration: 250 });
  }

  zoomBy(factor: number): void {
    const center = { x: this.cy.width() / 2, y: this.cy.height() / 2 };

    this.cy.zoom({ level: this.cy.zoom() * factor, renderedPosition: center });
  }

  listUpstream(id: string, layer: NodeLayer): GraphNode[] {
    return this.#listRelated(this.cy.getElementById(id).predecessors('node'), layer);
  }

  listDownstream(id: string, layer: NodeLayer): GraphNode[] {
    return this.#listRelated(this.cy.getElementById(id).successors('node'), layer);
  }

  countNeighbors(id: string): { upstream: number; downstream: number } {
    const element = this.cy.getElementById(id) as NodeSingular;

    return { upstream: element.incomers('node').length, downstream: element.outgoers('node').length };
  }

  #listRelated(elements: cytoscape.NodeCollection, layer: NodeLayer): GraphNode[] {
    return elements.map((element) => this.#nodesById.get(element.id())).filter((node): node is GraphNode => node !== undefined && node.layer === layer);
  }

  #findPath(fromId: string, toId: string): cytoscape.CollectionReturnValue | undefined {
    const root = this.cy.getElementById(fromId);
    const goal = this.cy.getElementById(toId);

    if (root.empty() || goal.empty()) {
      return undefined;
    }

    const result = this.cy.elements().aStar({ root, goal, directed: true });

    return result.found ? result.path : undefined;
  }

  #applyHiddenLayers(): void {
    this.cy.nodes().forEach((element) => {
      const node = this.#nodesById.get(element.id());

      element.toggleClass('layer-hidden', node !== undefined && this.#hiddenLayers.has(node.layer));
    });
  }
}

function buildElements(nodeIds: ReadonlySet<string>, nodesById: Map<string, GraphNode>, edges: GraphEdge[]): ElementDefinition[] {
  const nodeElements = [...nodeIds].flatMap((id) => {
    const node = nodesById.get(id);

    return node === undefined ? [] : [{ group: 'nodes' as const, data: { id: node.id, label: describeNodeLabel(node.name, node.entrypoint?.route), layer: node.layer, change: node.change ?? '', entry: node.entrypoint === undefined ? '' : 'yes' } }];
  });
  const shownIds = new Set(nodeElements.map((element) => element.data.id));
  const edgeElements = edges
    .filter((edge) => shownIds.has(edge.from) && shownIds.has(edge.to) && edge.from !== edge.to)
    .map((edge) => ({ group: 'edges' as const, data: { id: `${edge.from}→${edge.to}→${edge.kind}`, source: edge.from, target: edge.to, kind: edge.kind } }));

  return [...nodeElements, ...edgeElements];
}

function buildStyle(theme: ThemeName): StylesheetJson {
  const colors = readThemeColors(theme);
  const layerStyles = Object.entries(colors.layers).map(([layer, color]) => ({ selector: `node[layer = "${layer}"]`, style: { 'background-color': color } }));

  return [
    {
      selector: 'node',
      style: {
        label: 'data(label)',
        'text-wrap': 'wrap',
        'text-valign': 'center',
        'text-halign': 'center',
        'font-size': 12,
        'font-family': 'ui-sans-serif, system-ui, "Noto Sans TC", sans-serif',
        color: colors.text,
        shape: 'round-rectangle',
        width: 'label',
        height: 'label',
        padding: '8px',
        'border-width': 1,
        'border-color': colors.edge,
      },
    },
    ...layerStyles,
    { selector: 'node[entry = "yes"]', style: { 'font-weight': 'bold', 'border-width': 2 } },
    { selector: 'node[layer = "table"]', style: { shape: 'barrel' } },
    { selector: 'node[change != ""]', style: { 'border-width': 3, 'border-color': colors.changed } },
    { selector: 'node:selected', style: { 'border-width': 3, 'border-color': colors.path } },
    {
      selector: 'edge',
      style: { width: 1.2, 'line-color': colors.edge, 'target-arrow-color': colors.edge, 'target-arrow-shape': 'triangle', 'curve-style': 'bezier', 'arrow-scale': 0.8 },
    },
    { selector: 'edge[kind = "requests"]', style: { 'line-style': 'dashed', 'line-color': colors.requestEdge, 'target-arrow-color': colors.requestEdge } },
    { selector: 'edge[kind = "writes"]', style: { 'line-color': colors.writeEdge, 'target-arrow-color': colors.writeEdge, width: 2 } },
    { selector: 'edge[kind = "implements"], edge[kind = "overrides"]', style: { 'line-style': 'dotted' } },
    { selector: '.faded', style: { opacity: 0.15 } },
    { selector: '.focused', style: { 'border-color': colors.path, 'border-width': 3 } },
    { selector: 'node.on-path', style: { 'border-color': colors.path, 'border-width': 3 } },
    { selector: 'edge.on-path', style: { 'line-color': colors.path, 'target-arrow-color': colors.path, width: 3 } },
    { selector: '.layer-hidden', style: { display: 'none' } },
  ];
}
