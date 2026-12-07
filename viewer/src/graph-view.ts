import cytoscape, { type Core, type ElementDefinition, type StylesheetJson } from 'cytoscape';
import dagre from 'cytoscape-dagre';
import { readThemeColors, type ThemeName } from './theme.ts';
import type { ViewEdge, ViewElements } from './view-state.ts';

cytoscape.use(dagre);

const LAYOUT_OPTIONS = { name: 'dagre', rankDir: 'TB', nodeSep: 28, rankSep: 80, edgeSep: 12, animate: false, fit: false } as const;
const FIT_PADDING = 60;
const MAX_FIT_ZOOM = 1.25;
const MIN_READABLE_ZOOM = 0.8;
const FOCUS_MAX_ZOOM = 1.6;
const PAN_STEP = 120;

export type FocusTarget = { kind: 'all' } | { kind: 'node'; id: string } | { kind: 'path'; pathKey: string };

export interface GraphViewEvents {
  onNodeTap: (id: string) => void;
  onEdgeTap: (edge: ViewEdge) => void;
  onBackgroundTap: () => void;
}

export class GraphView {
  readonly cy: Core;
  readonly #edgesById = new Map<string, ViewEdge>();
  readonly #hiddenLayers = new Set<string>();

  constructor(container: HTMLElement, theme: ThemeName, events: GraphViewEvents) {
    this.cy = cytoscape({ container, style: buildStyle(theme), minZoom: 0.08, maxZoom: 2.5, boxSelectionEnabled: false });
    this.cy.on('tap', 'node', (event) => events.onNodeTap(event.target.id()));
    this.cy.on('dbltap', 'node', (event) => this.focusNeighborhood(event.target.id()));
    this.cy.on('tap', 'edge', (event) => {
      const edge = this.#edgesById.get(event.target.id());

      if (edge !== undefined) {
        events.onEdgeTap(edge);
      }
    });
    this.cy.on('tap', (event) => {
      if (event.target === this.cy) {
        events.onBackgroundTap();
      }
    });
    this.cy.on('mouseover', 'edge[pathKey], node[layer = "overflow"]', () => container.classList.add('is-pointing'));
    this.cy.on('mouseout', 'edge, node', () => container.classList.remove('is-pointing'));
    new ResizeObserver(() => this.cy.resize()).observe(container);
  }

  render(view: ViewElements, focus: FocusTarget): void {
    this.#edgesById.clear();
    view.edges.forEach((edge) => this.#edgesById.set(edge.id, edge));
    this.cy.elements().remove();
    this.cy.add(buildElements(view));
    this.#applyHiddenLayers();

    const layout = this.cy.layout(LAYOUT_OPTIONS);

    layout.one('layoutstop', () => this.#applyFocus(focus));
    layout.run();
  }

  hasNode(id: string): boolean {
    return this.cy.getElementById(id).nonempty();
  }

  setTheme(theme: ThemeName): void {
    this.cy.style(buildStyle(theme));
  }

  toggleLayer(layer: string): boolean {
    if (this.#hiddenLayers.has(layer)) {
      this.#hiddenLayers.delete(layer);
    } else {
      this.#hiddenLayers.add(layer);
    }

    this.#applyHiddenLayers();

    return !this.#hiddenLayers.has(layer);
  }

  fit(): void {
    const visible = this.cy.elements(':visible');

    if (visible.empty()) {
      return;
    }

    this.#fitReadable(visible, visible.filter('node[change != ""]'));
  }

  #fitReadable(target: cytoscape.CollectionReturnValue, anchor: cytoscape.CollectionReturnValue): void {
    this.cy.fit(target, FIT_PADDING);

    if (this.cy.zoom() > MAX_FIT_ZOOM) {
      this.cy.zoom(MAX_FIT_ZOOM);
      this.cy.center(target);
    }

    if (this.cy.zoom() < MIN_READABLE_ZOOM) {
      this.cy.zoom(MIN_READABLE_ZOOM);
      this.cy.center(anchor.nonempty() ? anchor : target);
    }
  }

  focusNeighborhood(id: string): void {
    const element = this.cy.getElementById(id);

    if (element.empty()) {
      return;
    }

    this.cy.animate({ fit: { eles: element.closedNeighborhood(), padding: FIT_PADDING } }, { duration: 220, complete: () => this.#capZoom(FOCUS_MAX_ZOOM, element) });
  }

  zoomBy(factor: number): void {
    this.cy.animate({ zoom: { level: this.cy.zoom() * factor, renderedPosition: { x: this.cy.width() / 2, y: this.cy.height() / 2 } } }, { duration: 150 });
  }

  panBy(directionX: number, directionY: number): void {
    this.cy.panBy({ x: -directionX * PAN_STEP, y: -directionY * PAN_STEP });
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
    const path = this.#findPath(fromId, toId) ?? this.#findPath(toId, fromId);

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

  #applyFocus(focus: FocusTarget): void {
    if (focus.kind === 'node') {
      this.focusNeighborhood(focus.id);

      return;
    }

    const pathElements = focus.kind === 'path' ? this.cy.edges().filter((edge) => edge.data('pathKey') === focus.pathKey) : this.cy.collection();

    if (pathElements.empty()) {
      this.fit();

      return;
    }

    const target = pathElements.union(pathElements.connectedNodes());

    this.#fitReadable(target, target.filter('node'));
  }

  #capZoom(maxZoom: number, element: cytoscape.CollectionReturnValue): void {
    if (this.cy.zoom() > maxZoom) {
      this.cy.zoom(maxZoom);
      this.cy.center(element);
    }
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
      element.toggleClass('layer-hidden', this.#hiddenLayers.has(element.data('layer') as string));
    });
  }
}

function buildElements(view: ViewElements): ElementDefinition[] {
  const nodes = view.nodes.map((node) => ({ group: 'nodes' as const, data: { id: node.id, label: node.label, layer: node.layer, change: node.change, entry: node.isEntrypoint ? 'yes' : '' } }));
  const edges = view.edges.map((edge) => ({ group: 'edges' as const, data: { id: edge.id, source: edge.source, target: edge.target, kind: edge.kind, label: edge.label, ...(edge.pathKey === undefined ? {} : { pathKey: edge.pathKey }) } }));

  return [...nodes, ...edges];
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
        'font-size': 13,
        'font-family': 'ui-monospace, SFMono-Regular, "JetBrains Mono", Menlo, Consolas, monospace',
        'min-zoomed-font-size': 9,
        color: colors.text,
        shape: 'round-rectangle',
        width: 'label',
        height: 'label',
        padding: '10px',
        'border-width': 1,
        'border-color': colors.nodeBorder,
      },
    },
    ...layerStyles,
    { selector: 'node[layer = "page"]', style: { shape: 'round-tag', 'padding-left': '16px' } },
    { selector: 'node[layer = "backend-entry"]', style: { shape: 'round-hexagon', 'padding-left': '18px', 'padding-right': '18px' } },
    { selector: 'node[layer = "request"]', style: { shape: 'cut-rectangle' } },
    { selector: 'node[layer = "table"]', style: { shape: 'barrel' } },
    { selector: 'node[layer = "overflow"]', style: { 'border-style': 'dashed', 'border-width': 2, color: colors.mutedText } },
    { selector: 'node[entry = "yes"]', style: { 'font-weight': 'bold', 'border-width': 2 } },
    { selector: 'node[change != ""]', style: { 'border-width': 4, 'border-color': colors.changed, 'font-weight': 'bold' } },
    {
      selector: 'edge',
      style: {
        width: 1.5,
        'line-color': colors.edge,
        'target-arrow-color': colors.edge,
        'target-arrow-shape': 'triangle',
        'curve-style': 'bezier',
        'arrow-scale': 0.9,
        label: 'data(label)',
        'font-size': 11,
        color: colors.mutedText,
        'text-background-color': colors.labelBackground,
        'text-background-opacity': 1,
        'text-background-padding': '2px',
        'min-zoomed-font-size': 9,
      },
    },
    { selector: 'edge[kind = "summary"]', style: { 'line-style': 'dashed', 'line-dash-pattern': [6, 4], 'line-color': colors.summaryEdge, 'target-arrow-color': colors.summaryEdge, width: 2 } },
    { selector: 'edge[kind = "requests"]', style: { 'line-style': 'dashed', 'line-color': colors.requestEdge, 'target-arrow-color': colors.requestEdge } },
    { selector: 'edge[kind = "writes"], edge[kind = "summary-writes"]', style: { 'line-color': colors.writeEdge, 'target-arrow-color': colors.writeEdge, width: 2.5 } },
    { selector: 'edge[kind = "implements"], edge[kind = "overrides"]', style: { 'line-style': 'dotted' } },
    { selector: '.faded', style: { opacity: 0.18 } },
    { selector: '.focused', style: { 'border-color': colors.focus, 'border-width': 4 } },
    { selector: 'node.on-path', style: { 'border-color': colors.focus, 'border-width': 4 } },
    { selector: 'edge.on-path', style: { 'line-color': colors.focus, 'target-arrow-color': colors.focus, width: 3.5 } },
    { selector: '.layer-hidden', style: { display: 'none' } },
  ];
}
