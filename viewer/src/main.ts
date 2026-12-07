import { DetailsPanel } from './details-panel.ts';
import { GraphView } from './graph-view.ts';
import { LAYER_LABELS, LAYER_ORDER } from './labels.ts';
import { Minimap } from './minimap.ts';
import type { GraphNode, ImpactReport } from './report-model.ts';
import { SearchBox } from './search-box.ts';
import { createButton, createElement, Sidebar } from './sidebar.ts';
import { applyTheme, findInitialTheme, type ThemeName } from './theme.ts';

interface TraceState {
  isActive: boolean;
  startId: string | undefined;
}

startViewer();

function startViewer(): void {
  const report = readReport();
  const theme: { current: ThemeName } = { current: findInitialTheme() };
  const trace: TraceState = { isActive: false, startId: undefined };
  const status = requireElement('status');
  const emptyState = requireElement('empty');

  applyTheme(theme.current);

  const graphView: GraphView = new GraphView(requireElement('graph'), report, theme.current, {
    onNodeSelected: (node) => selectNode(node),
    onNodeClicked: (node) => handleTraceClick(node, trace, graphView, status),
  });
  const details = new DetailsPanel(requireElement('details'), graphView);

  Object.defineProperty(window, '__diguaCy', { value: graphView.cy });
  const minimap = new Minimap(requireElement('canvas-area'), graphView.cy, theme.current);
  const selectNode = (node: GraphNode | undefined): void => {
    details.show(node);
    graphView.highlightNeighborhood(node?.id);
  };
  const describeGraph = (): string => {
    const counts = `圖上 ${graphView.cy.nodes().length} 個節點、${graphView.cy.edges().length} 條邊`;

    return graphView.isShowingEverything() ? counts : `${counts}，目前聚焦在改動附近，按 0 看全部`;
  };
  const resetView = (): void => {
    trace.isActive = false;
    trace.startId = undefined;
    selectNode(undefined);
    status.textContent = describeGraph();
  };
  const search = new SearchBox(requireElement('search'), graphView, (id) => {
    graphView.focusNode(id);
    selectNode(graphView.findNode(id));
  });
  const actions = createActions(graphView, minimap, theme, trace, status);

  renderToolbar(requireElement('toolbar'), actions);
  renderLegend(requireElement('legend'), graphView);
  bindKeyboard(actions, search, resetView);

  const sidebar = new Sidebar(requireElement('sidebar'), report, {
    onSelectionChanged: (selectedIds) => {
      const nodeIds = new Set(report.changes.filter((change) => selectedIds.has(change.id)).flatMap((change) => change.nodes));

      emptyState.hidden = nodeIds.size > 0;
      graphView.showNodes(nodeIds);
      resetView();
    },
  });

  sidebar.selectInitial(report.changes);
}

interface ViewerActions {
  startTrace: () => void;
  fit: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  toggleMinimap: () => void;
  toggleTheme: () => void;
}

function createActions(graphView: GraphView, minimap: Minimap, theme: { current: ThemeName }, trace: TraceState, status: HTMLElement): ViewerActions {
  return {
    startTrace: () => {
      trace.isActive = true;
      trace.startId = undefined;
      graphView.clearHighlight();
      status.textContent = '追路徑：點起點';
    },
    fit: () => graphView.fit(),
    zoomIn: () => graphView.zoomBy(1.25),
    zoomOut: () => graphView.zoomBy(0.8),
    toggleMinimap: () => minimap.toggle(),
    toggleTheme: () => {
      theme.current = theme.current === 'dark' ? 'light' : 'dark';
      applyTheme(theme.current);
      graphView.setTheme(theme.current);
      minimap.setTheme(theme.current);
    },
  };
}

function handleTraceClick(node: GraphNode, trace: TraceState, graphView: GraphView, status: HTMLElement): boolean {
  if (!trace.isActive) {
    return false;
  }

  if (trace.startId === undefined) {
    trace.startId = node.id;
    status.textContent = `追路徑：起點是 ${node.name}，再點終點`;

    return true;
  }

  const isFound = graphView.highlightPath(trace.startId, node.id);

  trace.isActive = false;
  status.textContent = isFound ? '已標出路徑，按 Esc 取消' : '這兩個節點之間沒有順著箭頭的路徑';

  return true;
}

function renderToolbar(toolbar: HTMLElement, actions: ViewerActions): void {
  toolbar.append(
    createButton('追路徑（R）', actions.startTrace),
    createButton('全部顯示（0）', actions.fit),
    createButton('放大（+）', actions.zoomIn),
    createButton('縮小（-）', actions.zoomOut),
    createButton('小地圖（M）', actions.toggleMinimap),
    createButton('明暗（T）', actions.toggleTheme),
  );
}

function renderLegend(legend: HTMLElement, graphView: GraphView): void {
  for (const layer of LAYER_ORDER) {
    const chip = createButton(LAYER_LABELS[layer], () => chip.classList.toggle('off', !graphView.toggleLayer(layer)));

    chip.className = `legend-chip layer-${layer}`;
    chip.title = `顯示或隱藏「${LAYER_LABELS[layer]}」`;
    legend.append(chip);
  }

  legend.append(createElement('span', 'legend-note', '橘框是改動 · 虛線是前端請求 · 紅線是寫入'));
}

function bindKeyboard(actions: ViewerActions, search: SearchBox, clearSelection: () => void): void {
  const actionsByKey: Record<string, () => void> = {
    r: actions.startTrace,
    '0': actions.fit,
    '+': actions.zoomIn,
    '=': actions.zoomIn,
    '-': actions.zoomOut,
    m: actions.toggleMinimap,
    t: actions.toggleTheme,
  };

  document.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement || event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }

    if (event.key === '/') {
      event.preventDefault();
      search.focus();
    } else if (event.key === 'Escape') {
      clearSelection();
    } else {
      actionsByKey[event.key.toLowerCase()]?.();
    }
  });
}

function readReport(): ImpactReport {
  return JSON.parse(requireElement('digua-data').textContent ?? '{}') as ImpactReport;
}

function requireElement(id: string): HTMLElement {
  const element = document.getElementById(id);

  if (element === null) {
    throw new Error(`report.html is missing #${id}`);
  }

  return element;
}
