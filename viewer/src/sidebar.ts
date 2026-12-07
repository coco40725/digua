import { CHANGE_LABELS, ENTRYPOINT_LABELS } from './labels.ts';
import type { ChangeTrace, ImpactReport } from './report-model.ts';

export interface SidebarEvents {
  onSelectionChanged: (selectedIds: ReadonlySet<string>) => void;
}

export class Sidebar {
  readonly #selectedIds = new Set<string>();
  readonly #checkboxesById = new Map<string, HTMLInputElement>();
  readonly #events: SidebarEvents;

  constructor(container: HTMLElement, report: ImpactReport, events: SidebarEvents) {
    this.#events = events;
    container.replaceChildren(renderSummary(report), this.#renderControls(), this.#renderChangeList(report.changes));
  }

  selectInitial(changes: ChangeTrace[], maxInitialNodes: number): void {
    const reachedChanges = changes.filter((change) => change.entrypoints.length > 0);
    const totalNodes = new Set(reachedChanges.flatMap((change) => change.nodes)).size;
    const initial = totalNodes <= maxInitialNodes ? reachedChanges : reachedChanges.slice(0, 1);

    this.#replaceSelection((initial.length > 0 ? initial : changes.slice(0, 1)).map((change) => change.id));
  }

  #renderControls(): HTMLElement {
    const controls = createElement('div', 'change-controls');
    const selectAll = createButton('全選', () => this.#replaceSelection([...this.#checkboxesById.keys()]));
    const clear = createButton('清除', () => this.#replaceSelection([]));

    controls.append(selectAll, clear);

    return controls;
  }

  #renderChangeList(changes: ChangeTrace[]): HTMLElement {
    const list = createElement('ol', 'change-list');

    if (changes.length === 0) {
      list.append(createElement('li', 'empty', '這次沒有內容有改的 method。'));
    }

    for (const change of changes) {
      list.append(this.#renderChangeItem(change));
    }

    return list;
  }

  #renderChangeItem(change: ChangeTrace): HTMLElement {
    const item = createElement('li', change.entrypoints.length === 0 ? 'change unreached' : 'change');
    const checkbox = document.createElement('input');
    const title = createElement('button', 'change-title', change.name);

    checkbox.type = 'checkbox';
    checkbox.setAttribute('aria-label', `顯示 ${change.name}`);
    checkbox.addEventListener('change', () => this.#toggle(change.id, checkbox.checked));
    title.title = change.name;
    title.addEventListener('click', () => this.#replaceSelection([change.id]));
    this.#checkboxesById.set(change.id, checkbox);
    item.append(checkbox, title, createElement('span', `badge ${change.change}`, CHANGE_LABELS[change.change]), createElement('p', 'change-meta', describeImpact(change)));

    return item;
  }

  #toggle(id: string, isSelected: boolean): void {
    if (isSelected) {
      this.#selectedIds.add(id);
    } else {
      this.#selectedIds.delete(id);
    }

    this.#events.onSelectionChanged(this.#selectedIds);
  }

  #replaceSelection(ids: string[]): void {
    this.#selectedIds.clear();
    ids.forEach((id) => this.#selectedIds.add(id));

    for (const [id, checkbox] of this.#checkboxesById) {
      checkbox.checked = this.#selectedIds.has(id);
    }

    this.#events.onSelectionChanged(this.#selectedIds);
  }
}

function renderSummary(report: ImpactReport): HTMLElement {
  const summary = createElement('section', 'summary');
  const analyzedCount = report.projects.filter((project) => project.status === 'analyzed').length;
  const lines = [
    `base ${report.base.slice(0, 10)} → head ${report.head.slice(0, 10)}`,
    `分析了 ${analyzedCount}／${report.projects.length} 個專案，追不下去的呼叫 ${report.unresolved_count} 處`,
  ];

  if (report.request_target_count > 0) {
    lines.push(`前端請求 ${report.request_target_count} 個，${report.unmatched_request_targets.length} 個對不上後端入口`);
  }

  if (report.graph.truncated) {
    lines.push('影響圖的節點太多，只畫出一部分');
  }

  summary.append(createElement('h2', '', `改動（${report.changes.length}）`), ...lines.map((line) => createElement('p', '', line)));

  return summary;
}

function describeImpact(change: ChangeTrace): string {
  if (change.entrypoints.length === 0) {
    return '追不到入口';
  }

  const countsByKind = new Map<string, number>();

  for (const entrypoint of change.entrypoints) {
    countsByKind.set(entrypoint.kind, (countsByKind.get(entrypoint.kind) ?? 0) + 1);
  }

  const entrypointText = [...countsByKind].map(([kind, count]) => `${ENTRYPOINT_LABELS[kind] ?? kind} ${count}`).join('、');
  const writtenTables = change.tables.filter((table) => table.operations.some((operation) => operation !== 'select')).map((table) => table.table);

  return writtenTables.length === 0 ? entrypointText : `${entrypointText} · 寫入 ${writtenTables.join('、')}`;
}

export function createElement<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, className: string, text?: string): HTMLElementTagNameMap[Tag] {
  const element = document.createElement(tag);

  if (className.length > 0) {
    element.className = className;
  }

  if (text !== undefined) {
    element.textContent = text;
  }

  return element;
}

export function createButton(text: string, onClick: () => void): HTMLButtonElement {
  const button = createElement('button', 'tool-button', text);

  button.type = 'button';
  button.addEventListener('click', onClick);

  return button;
}
