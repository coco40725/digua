import { DetailsPanel } from './details-panel.ts';
import { createButton, createElement } from './dom.ts';
import { FileTree } from './file-tree.ts';
import { GraphView, type FocusTarget } from './graph-view.ts';
import { ENTRYPOINT_LABELS, LAYER_LABELS, LAYER_ORDER } from './labels.ts';
import { Minimap } from './minimap.ts';
import type { ChangeTrace, GraphNode, ImpactReport } from './report-model.ts';
import { SearchBox } from './search-box.ts';
import { applyTheme, findInitialTheme, type ThemeName } from './theme.ts';
import { createPathKey, createViewState, listDistinctEntrypoints, ViewBuilder, type ViewEdge, type ViewState } from './view-state.ts';

const LARGE_GRAPH_NODES = 150;

interface Viewer {
  report: ImpactReport;
  builder: ViewBuilder;
  state: ViewState;
  graphView: GraphView;
  details: DetailsPanel;
  minimap: Minimap;
  theme: ThemeName;
  trace: { isActive: boolean; startId: string | undefined };
  selectedNodeId: string | undefined;
  elements: { status: HTMLElement; crumbs: HTMLElement; empty: HTMLElement };
}

startViewer();

function startViewer(): void {
  const report = JSON.parse(requireElement('digua-data').textContent ?? '{}') as ImpactReport;
  const theme = findInitialTheme();

  applyTheme(theme);

  const viewer = createViewer(report, theme);

  Object.defineProperty(window, '__diguaCy', { value: viewer.graphView.cy });
  renderToolbar(viewer);
  renderZoomControls(viewer);
  renderLegend(viewer);

  const search = new SearchBox(requireElement('search'), () => listReachableNodes(viewer), (id) => revealNode(viewer, id));
  const fileTree = new FileTree(requireElement('sidebar'), report, {
    onSelectionChanged: (selectedIds) => {
      viewer.state = { ...createViewState(), selectedChangeIds: new Set(selectedIds) };
      rerender(viewer, { kind: 'all' });
    },
  });

  bindKeyboard(viewer, search);
  fileTree.selectInitial(report.changes);
}

function createViewer(report: ImpactReport, theme: ThemeName): Viewer {
  const builder = new ViewBuilder(report);
  const viewer = { report, builder, state: createViewState(), theme, trace: { isActive: false, startId: undefined }, selectedNodeId: undefined } as unknown as Viewer;

  viewer.elements = { status: requireElement('status'), crumbs: requireElement('crumbs'), empty: requireElement('empty') };
  viewer.graphView = new GraphView(requireElement('graph'), theme, {
    onNodeTap: (id) => handleNodeTap(viewer, id),
    onEdgeTap: (edge) => handleEdgeTap(viewer, edge),
    onBackgroundTap: () => selectNode(viewer, undefined),
  });
  viewer.details = new DetailsPanel(requireElement('details'), builder, {
    togglePath: (changeId, entrypointId) => togglePath(viewer, createPathKey(changeId, entrypointId)),
    showAllEntrypoints: (changeId) => {
      viewer.state.expandedOverflowChangeIds.add(changeId);
      rerender(viewer, { kind: 'all' });
    },
    focusNode: (id) => revealNode(viewer, id),
  });
  viewer.minimap = new Minimap(requireElement('canvas-area'), viewer.graphView.cy, theme);

  return viewer;
}

function rerender(viewer: Viewer, focus: FocusTarget): void {
  const view = viewer.builder.build(viewer.state);

  viewer.elements.empty.hidden = view.nodes.length > 0;
  viewer.graphView.render(view, focus);
  renderCrumbs(viewer);
  selectNode(viewer, viewer.selectedNodeId !== undefined && viewer.graphView.hasNode(viewer.selectedNodeId) ? viewer.selectedNodeId : undefined);
  viewer.elements.status.textContent = `${view.nodes.length} 個節點 · 雙擊節點放大到它附近`;
}

function selectNode(viewer: Viewer, id: string | undefined): void {
  viewer.selectedNodeId = id;
  viewer.details.show(id, viewer.state);
  viewer.graphView.highlightNeighborhood(id);
}

function handleNodeTap(viewer: Viewer, id: string): void {
  if (viewer.trace.isActive) {
    handleTraceClick(viewer, id);

    return;
  }

  if (id.startsWith('overflow:entrypoints:')) {
    viewer.state.expandedOverflowChangeIds.add(id.slice('overflow:entrypoints:'.length));
    rerender(viewer, { kind: 'all' });

    return;
  }

  if (id.startsWith('overflow:read-tables:')) {
    viewer.state.expandedReadTableChangeIds.add(id.slice('overflow:read-tables:'.length));
    rerender(viewer, { kind: 'all' });

    return;
  }

  selectNode(viewer, id);
}

function handleEdgeTap(viewer: Viewer, edge: ViewEdge): void {
  if (edge.pathKey !== undefined) {
    togglePath(viewer, edge.pathKey);
  }
}

function togglePath(viewer: Viewer, pathKey: string): void {
  const isExpanding = !viewer.state.expandedPathKeys.has(pathKey);

  if (isExpanding) {
    viewer.state.expandedPathKeys.add(pathKey);
  } else {
    viewer.state.expandedPathKeys.delete(pathKey);
  }

  rerender(viewer, isExpanding ? { kind: 'path', pathKey } : { kind: 'all' });
}

function revealNode(viewer: Viewer, id: string): void {
  if (!viewer.graphView.hasNode(id)) {
    expandPathContaining(viewer, id);
  }

  if (!viewer.graphView.hasNode(id) && !viewer.state.isFullGraph) {
    viewer.state.isFullGraph = true;
    rerender(viewer, { kind: 'node', id });
  }

  viewer.graphView.focusNeighborhood(id);
  selectNode(viewer, id);
}

function expandPathContaining(viewer: Viewer, id: string): void {
  for (const change of viewer.builder.listSelectedChanges(viewer.state)) {
    const entrypoint = change.entrypoints.find((candidate) => candidate.path.includes(id));

    if (entrypoint !== undefined) {
      viewer.state.expandedPathKeys.add(createPathKey(change.id, entrypoint.id));
      viewer.state.expandedOverflowChangeIds.add(change.id);
      rerender(viewer, { kind: 'node', id });

      return;
    }
  }
}

function listReachableNodes(viewer: Viewer): GraphNode[] {
  const ids = new Set(viewer.builder.listSelectedChanges(viewer.state).flatMap((change) => change.nodes));

  return [...ids].map((id) => viewer.builder.findNode(id)).filter((node): node is GraphNode => node !== undefined);
}

function renderCrumbs(viewer: Viewer): void {
  const changes = viewer.builder.listSelectedChanges(viewer.state);
  const expandedCount = viewer.state.expandedPathKeys.size;
  const collapse = createButton('收合', () => {
    viewer.state = { ...createViewState(), selectedChangeIds: viewer.state.selectedChangeIds };
    rerender(viewer, { kind: 'all' });
  });
  const fullGraph = createButton(viewer.state.isFullGraph ? '回到摘要' : '完整呼叫圖', () => toggleFullGraph(viewer));
  const hint = viewer.state.isFullGraph ? '完整呼叫圖：所有經過的程式都畫出來' : expandedCount === 0 ? '虛線代表中間還有程式，點虛線才展開' : `展開了 ${expandedCount} 條路徑`;

  collapse.hidden = expandedCount === 0 && viewer.state.expandedOverflowChangeIds.size === 0 && viewer.state.expandedReadTableChangeIds.size === 0 && !viewer.state.isFullGraph;
  viewer.elements.crumbs.replaceChildren(
    createElement('h2', 'caption-title', describeCaption(changes)),
    createElement('p', 'caption-hint', hint),
    createElement('div', 'caption-actions'),
  );
  viewer.elements.crumbs.lastElementChild?.append(collapse, fullGraph);
}

function describeCaption(changes: ChangeTrace[]): string {
  if (changes.length === 0) {
    return '從左邊挑一個改動';
  }

  const kinds = new Map<string, number>();

  for (const entrypoint of listDistinctEntrypoints(changes.flatMap((change) => change.entrypoints))) {
    kinds.set(entrypoint.kind, (kinds.get(entrypoint.kind) ?? 0) + 1);
  }

  const subject = changes.length === 1 ? (changes[0]?.name.split('(')[0] ?? '') : `${changes.length} 個改動`;
  const reach = [...kinds].map(([kind, count]) => `${count} 個 ${ENTRYPOINT_LABELS[kind] ?? kind}`).join('、');

  return reach.length === 0 ? `${subject} 追不到任何入口` : `${subject} 影響 ${reach}`;
}

function toggleFullGraph(viewer: Viewer): void {
  const nodeCount = viewer.builder.countFullGraphNodes(viewer.state);
  const isConfirmed = viewer.state.isFullGraph || nodeCount <= LARGE_GRAPH_NODES || window.confirm(`完整呼叫圖有 ${nodeCount} 個節點，會很擠。還是要顯示嗎？`);

  if (isConfirmed) {
    viewer.state.isFullGraph = !viewer.state.isFullGraph;
    rerender(viewer, { kind: 'all' });
  }
}

function startTrace(viewer: Viewer): void {
  viewer.trace = { isActive: true, startId: undefined };
  viewer.graphView.clearHighlight();
  viewer.elements.status.textContent = '追路徑：點起點';
}

function handleTraceClick(viewer: Viewer, id: string): void {
  if (viewer.trace.startId === undefined) {
    viewer.trace.startId = id;
    viewer.elements.status.textContent = '追路徑：再點終點';

    return;
  }

  const isFound = viewer.graphView.highlightPath(viewer.trace.startId, id);

  viewer.trace = { isActive: false, startId: undefined };
  viewer.elements.status.textContent = isFound ? '已標出路徑，按 Esc 取消' : '圖上這兩個節點之間沒有順著箭頭的路徑，試試先展開路徑';
}

function toggleTheme(viewer: Viewer): void {
  viewer.theme = viewer.theme === 'dark' ? 'light' : 'dark';
  applyTheme(viewer.theme);
  viewer.graphView.setTheme(viewer.theme);
  viewer.minimap.setTheme(viewer.theme);
}

function renderToolbar(viewer: Viewer): void {
  const guide = requireElement('guide');
  const toggleGuide = createButton('說明（?）', () => {
    guide.hidden = !guide.hidden;
  });

  toggleGuide.setAttribute('aria-controls', 'guide');
  requireElement('toolbar').append(toggleGuide);
  guide.append(
    createElement('h2', '', '怎麼看這張圖'),
    createElement('p', '', '由上到下：頁面、API 入口、改動、資料表。橘框是這次改動，虛線代表中間還有程式，點虛線才展開。'),
    createElement('div', 'guide-actions'),
  );
  guide.lastElementChild?.append(
    createButton('追路徑（R）', () => startTrace(viewer)),
    createButton('小地圖（M）', () => viewer.minimap.toggle()),
    createButton('明暗（T）', () => toggleTheme(viewer)),
  );
  guide.append(createElement('h3', '', '只看某幾種（點一下隱藏）'), requireElement('legend'));
  guide.append(createElement('h3', '', '快捷鍵'), createElement('p', 'shortcuts', '/ 找節點 · 方向鍵 平移 · + - 縮放 · 0 全部放進畫面 · F 放大到選取 · Esc 取消'));
}

function renderZoomControls(viewer: Viewer): void {
  const controls = requireElement('zoom-controls');
  const buttons: [string, string, () => void][] = [
    ['＋', '放大（+）', () => viewer.graphView.zoomBy(1.3)],
    ['－', '縮小（-）', () => viewer.graphView.zoomBy(1 / 1.3)],
    ['⤢', '全部放進畫面（0）', () => viewer.graphView.fit()],
    ['◎', '放大到選取的節點（F）', () => viewer.selectedNodeId !== undefined && viewer.graphView.focusNeighborhood(viewer.selectedNodeId)],
  ];

  for (const [symbol, label, action] of buttons) {
    const button = createButton(symbol, action, 'zoom-button');

    button.setAttribute('aria-label', label);
    button.title = label;
    controls.append(button);
  }
}

function renderLegend(viewer: Viewer): void {
  const legend = requireElement('legend');

  for (const layer of LAYER_ORDER) {
    const chip = createButton(LAYER_LABELS[layer], () => chip.classList.toggle('off', !viewer.graphView.toggleLayer(layer)), `legend-chip layer-${layer}`);

    chip.title = `顯示或隱藏「${LAYER_LABELS[layer]}」`;
    legend.append(chip);
  }

}

function bindKeyboard(viewer: Viewer, search: SearchBox): void {
  const panByKey: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const actionsByKey: Record<string, () => void> = {
    r: () => startTrace(viewer),
    '0': () => viewer.graphView.fit(),
    '+': () => viewer.graphView.zoomBy(1.3),
    '=': () => viewer.graphView.zoomBy(1.3),
    '-': () => viewer.graphView.zoomBy(1 / 1.3),
    f: () => viewer.selectedNodeId !== undefined && viewer.graphView.focusNeighborhood(viewer.selectedNodeId),
    m: () => viewer.minimap.toggle(),
    t: () => toggleTheme(viewer),
  };

  document.addEventListener('keydown', (event) => {
    const isTyping = event.target instanceof HTMLInputElement || event.target instanceof HTMLButtonElement;

    if (isTyping || event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }

    if (event.key === '?') {
      const guide = requireElement('guide');

      guide.hidden = !guide.hidden;
    } else if (event.key === '/') {
      event.preventDefault();
      search.focus();
    } else if (event.key === 'Escape') {
      viewer.trace = { isActive: false, startId: undefined };
      selectNode(viewer, undefined);
    } else if (panByKey[event.key] !== undefined) {
      event.preventDefault();
      viewer.graphView.panBy(...(panByKey[event.key] as [number, number]));
    } else {
      actionsByKey[event.key.toLowerCase()]?.();
    }
  });
}

function requireElement(id: string): HTMLElement {
  const element = document.getElementById(id);

  if (element === null) {
    throw new Error(`report.html is missing #${id}`);
  }

  return element;
}
