import { createButton, createElement } from './dom.ts';
import { CHANGE_LABELS, ENTRYPOINT_LABELS, LAYER_LABELS } from './labels.ts';
import type { ChangeTrace, EntrypointPath, GraphNode } from './report-model.ts';
import { createPathKey, listDistinctEntrypoints, type ViewBuilder, type ViewState } from './view-state.ts';

export interface DetailsActions {
  togglePath: (changeId: string, entrypointId: string) => void;
  showAllEntrypoints: (changeId: string) => void;
  focusNode: (id: string) => void;
}

const MAX_LISTED = 40;

export class DetailsPanel {
  readonly #container: HTMLElement;
  readonly #builder: ViewBuilder;
  readonly #actions: DetailsActions;

  constructor(container: HTMLElement, builder: ViewBuilder, actions: DetailsActions) {
    this.#container = container;
    this.#builder = builder;
    this.#actions = actions;
    this.show(undefined, undefined);
  }

  show(id: string | undefined, state: ViewState | undefined): void {
    const node = id === undefined ? undefined : this.#builder.findNode(id);

    this.#container.hidden = node === undefined || state === undefined;

    if (node === undefined || state === undefined) {
      this.#container.replaceChildren();

      return;
    }

    const changes = this.#builder.listSelectedChanges(state);
    const ownChange = changes.find((change) => change.id === node.id);
    const sections = ownChange === undefined ? this.#renderPathsThrough(node, changes, state) : this.#renderChange(ownChange, state);

    this.#container.replaceChildren(createElement('h2', '', node.name), renderFacts(node), ...sections, createButton('複製 id', () => void navigator.clipboard?.writeText(node.id)));
  }

  #renderChange(change: ChangeTrace, state: ViewState): HTMLElement[] {
    const entrypointList = createElement('ol', 'entry-list');

    const entrypoints = listDistinctEntrypoints(change.entrypoints);

    for (const entrypoint of entrypoints.slice(0, MAX_LISTED)) {
      entrypointList.append(this.#renderEntrypointItem(change.id, entrypoint, state));
    }

    const entrypointSection = createElement('section', 'related');

    entrypointSection.append(createElement('h3', '', `會影響的入口（${entrypoints.length}）`), entrypointList);

    if (entrypoints.length > MAX_LISTED) {
      entrypointSection.append(createButton(`在圖上顯示全部 ${entrypoints.length} 個入口`, () => this.#actions.showAllEntrypoints(change.id)));
    }

    return [entrypointSection, renderTables(change)];
  }

  #renderEntrypointItem(changeId: string, entrypoint: EntrypointPath, state: ViewState): HTMLElement {
    const item = createElement('li', '');
    const isExpanded = state.expandedPathKeys.has(createPathKey(changeId, entrypoint.id));
    const label = createButton(`${ENTRYPOINT_LABELS[entrypoint.kind] ?? entrypoint.kind}　${entrypoint.route}`, () => this.#actions.focusNode(entrypoint.id), 'link-button');
    const toggle = createButton(isExpanded ? '收合路徑' : `展開路徑（${entrypoint.path.length - 2} 層）`, () => this.#actions.togglePath(changeId, entrypoint.id), 'chip-button');

    toggle.disabled = entrypoint.path.length <= 2;
    item.append(label, toggle);

    return item;
  }

  #renderPathsThrough(node: GraphNode, changes: ChangeTrace[], state: ViewState): HTMLElement[] {
    const paths = changes.flatMap((change) => change.entrypoints.filter((entrypoint) => entrypoint.path.includes(node.id)).map((entrypoint) => ({ change, entrypoint })));

    return paths.slice(0, 5).map(({ change, entrypoint }) => {
      const section = createElement('section', 'related');
      const steps = createElement('ol', 'path-steps');
      const isExpanded = state.expandedPathKeys.has(createPathKey(change.id, entrypoint.id));

      entrypoint.names.forEach((name, index) => {
        const stepId = entrypoint.path[index] ?? '';

        steps.append(createElement('li', stepId === node.id ? 'is-current' : ''));
        steps.lastElementChild?.append(createButton(name, () => this.#actions.focusNode(stepId), 'link-button'));
      });
      section.append(createElement('h3', '', `${entrypoint.route} → ${change.name}`), steps);

      if (entrypoint.path.length > 2) {
        section.append(createButton(isExpanded ? '收合這條路徑' : '在圖上展開這條路徑', () => this.#actions.togglePath(change.id, entrypoint.id), 'chip-button'));
      }

      return section;
    });
  }
}

function renderFacts(node: GraphNode): HTMLElement {
  const facts = createElement('dl', 'facts');
  const rows: [string, string | undefined][] = [
    ['這一層', LAYER_LABELS[node.layer]],
    ['位置', node.location === undefined ? undefined : `${node.location.path}:${node.location.start_line}`],
    ['入口', node.entrypoint === undefined ? undefined : `${ENTRYPOINT_LABELS[node.entrypoint.kind] ?? node.entrypoint.kind} ${node.entrypoint.route}`],
    ['改動', node.change === undefined ? undefined : CHANGE_LABELS[node.change]],
  ];

  for (const [term, value] of rows) {
    if (value !== undefined) {
      facts.append(createElement('dt', '', term), createElement('dd', '', value));
    }
  }

  return facts;
}

function renderTables(change: ChangeTrace): HTMLElement {
  const section = createElement('section', 'related');

  if (change.tables.length === 0) {
    return section;
  }

  const list = createElement('ul', 'table-list');

  for (const table of change.tables) {
    const isWritten = table.operations.some((operation) => operation !== 'select');

    list.append(createElement('li', isWritten ? 'is-written' : '', `${table.table}　${table.operations.map((operation) => operation.toUpperCase()).join('、')}`));
  }

  section.append(createElement('h3', '', `碰到的資料表（${change.tables.length}）`), list);

  return section;
}
