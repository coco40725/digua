import { createButton, createElement } from './dom.ts';
import { CHANGE_LABELS, ENTRYPOINT_LABELS } from './labels.ts';
import type { ChangeTrace, ImpactReport } from './report-model.ts';

export interface FileTreeEvents {
  onSelectionChanged: (selectedIds: ReadonlySet<string>) => void;
}

interface FolderNode {
  name: string;
  folders: Map<string, FolderNode>;
  files: Map<string, ChangeTrace[]>;
}

const UNKNOWN_LOCATION = '（不知道在哪個檔案）';

export class FileTree {
  readonly #selectedIds = new Set<string>();
  readonly #checkboxesById = new Map<string, HTMLInputElement>();
  readonly #events: FileTreeEvents;
  readonly #pathsByChangeId: Map<string, string>;

  constructor(container: HTMLElement, report: ImpactReport, events: FileTreeEvents) {
    this.#events = events;
    this.#pathsByChangeId = new Map(report.changes.map((change) => [change.id, findChangePath(change, report)]));

    const root = buildFolderTree(report.changes, this.#pathsByChangeId);
    const tree = createElement('ul', 'file-tree');

    tree.setAttribute('role', 'tree');
    tree.append(...this.#renderFolderChildren(compressFolder(root)));
    container.replaceChildren(renderSummary(report), this.#renderControls(), report.changes.length === 0 ? createElement('p', 'empty', '這次沒有內容有改的程式。') : tree);
  }

  selectInitial(changes: ChangeTrace[]): void {
    const widestChange = [...changes].sort((left, right) => right.entrypoints.length - left.entrypoints.length || left.name.localeCompare(right.name))[0];

    this.select(widestChange === undefined ? [] : [widestChange.id]);
    this.#checkboxesById.get(widestChange?.id ?? '')?.scrollIntoView({ block: 'center' });
  }

  select(ids: string[]): void {
    this.#selectedIds.clear();
    ids.forEach((id) => this.#selectedIds.add(id));

    for (const [id, checkbox] of this.#checkboxesById) {
      checkbox.checked = this.#selectedIds.has(id);
      checkbox.closest('.tree-change')?.classList.toggle('is-selected', checkbox.checked);
    }

    this.#events.onSelectionChanged(this.#selectedIds);
  }

  #renderControls(): HTMLElement {
    const controls = createElement('div', 'tree-controls');

    controls.append(createButton('全選', () => this.select([...this.#checkboxesById.keys()])), createButton('清除', () => this.select([])));

    return controls;
  }

  #renderFolderChildren(folder: FolderNode): HTMLElement[] {
    const folders = [...folder.folders.values()].sort((left, right) => left.name.localeCompare(right.name)).map((child) => this.#renderFolder(compressFolder(child)));
    const files = [...folder.files.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([name, changes]) => this.#renderFile(name, changes));

    return [...folders, ...files];
  }

  #renderFolder(folder: FolderNode): HTMLElement {
    const item = createElement('li', 'tree-folder');
    const details = createElement('details', '');
    const summary = createElement('summary', 'tree-row');

    details.open = true;
    item.setAttribute('role', 'treeitem');
    summary.append(createElement('span', 'tree-icon folder-icon'), createElement('span', 'tree-name', `${folder.name}/`), createElement('span', 'tree-count', String(countChanges(folder))));

    const children = createElement('ul', '');

    children.setAttribute('role', 'group');
    children.append(...this.#renderFolderChildren(folder));
    details.append(summary, children);
    item.append(details);

    return item;
  }

  #renderFile(name: string, changes: ChangeTrace[]): HTMLElement {
    const item = createElement('li', 'tree-file');
    const row = createButton('', () => this.select(changes.map((change) => change.id)), 'tree-row file-row');
    const list = createElement('ul', '');

    item.setAttribute('role', 'treeitem');
    row.title = `只看這個檔案的 ${changes.length} 個改動`;
    row.append(createElement('span', 'tree-icon file-icon'), createElement('span', 'tree-name', name), createElement('span', 'tree-count', String(changes.length)));
    list.setAttribute('role', 'group');
    list.append(...[...changes].sort((left, right) => left.name.localeCompare(right.name)).map((change) => this.#renderChange(change, name)));
    item.append(row, list);

    return item;
  }

  #renderChange(change: ChangeTrace, fileName: string): HTMLElement {
    const item = createElement('li', change.entrypoints.length === 0 ? 'tree-change unreached' : 'tree-change');
    const checkbox = createElement('input', '');
    const title = createButton(describeShortName(change.name, fileName), () => this.select([change.id]), 'change-title');

    checkbox.type = 'checkbox';
    checkbox.setAttribute('aria-label', `一起顯示 ${change.name}`);
    checkbox.addEventListener('change', () => this.#toggle(change.id, checkbox.checked));
    title.title = change.name;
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

    this.select([...this.#selectedIds]);
  }
}

function findChangePath(change: ChangeTrace, report: ImpactReport): string {
  return report.graph.nodes.find((node) => node.id === change.id)?.location?.path ?? UNKNOWN_LOCATION;
}

function buildFolderTree(changes: ChangeTrace[], pathsByChangeId: Map<string, string>): FolderNode {
  const root: FolderNode = { name: '', folders: new Map(), files: new Map() };

  for (const change of changes) {
    const segments = (pathsByChangeId.get(change.id) ?? UNKNOWN_LOCATION).split('/');
    const fileName = segments.pop() ?? UNKNOWN_LOCATION;
    const folder = segments.reduce((current, segment) => findOrCreateFolder(current, segment), root);

    folder.files.set(fileName, [...(folder.files.get(fileName) ?? []), change]);
  }

  return root;
}

function findOrCreateFolder(parent: FolderNode, name: string): FolderNode {
  const existing = parent.folders.get(name);

  if (existing !== undefined) {
    return existing;
  }

  const created: FolderNode = { name, folders: new Map(), files: new Map() };

  parent.folders.set(name, created);

  return created;
}

function compressFolder(folder: FolderNode): FolderNode {
  let current = folder;

  while (current.files.size === 0 && current.folders.size === 1) {
    const onlyChild = [...current.folders.values()][0] as FolderNode;

    current = { ...onlyChild, name: current.name.length === 0 ? onlyChild.name : `${current.name}/${onlyChild.name}` };
  }

  return current;
}

function countChanges(folder: FolderNode): number {
  const fileCount = [...folder.files.values()].reduce((total, changes) => total + changes.length, 0);

  return [...folder.folders.values()].reduce((total, child) => total + countChanges(child), fileCount);
}

function describeShortName(name: string, fileName: string): string {
  const withoutParameters = name.split('(')[0] ?? name;
  const fileStem = fileName.replace(/\.[^.]+$/, '');
  const withoutFileType = withoutParameters.startsWith(`${fileStem}.`) ? withoutParameters.slice(fileStem.length + 1) : withoutParameters;

  return withoutFileType.length > 40 ? `…${withoutFileType.slice(-39)}` : withoutFileType;
}

function renderSummary(report: ImpactReport): HTMLElement {
  const summary = createElement('section', 'summary');
  const analyzedCount = report.projects.filter((project) => project.status === 'analyzed').length;
  const fileCount = new Set(report.graph.nodes.filter((node) => node.change !== undefined).map((node) => node.location?.path)).size;
  const lines = [`${report.changes.length} 個改動、${fileCount} 個檔案`, `分析了 ${analyzedCount}／${report.projects.length} 個專案`];

  if (report.request_target_count > 0) {
    lines.push(`前端請求 ${report.request_target_count} 個，${report.unmatched_request_targets.length} 個對不上後端`);
  }

  summary.append(createElement('h2', '', '改到的檔案'), ...lines.map((line) => createElement('p', '', line)));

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

  const entrypointText = [...countsByKind].map(([kind, count]) => `${ENTRYPOINT_LABELS[kind] ?? kind} ${count}`).join(' · ');
  const writtenCount = change.tables.filter((table) => table.operations.some((operation) => operation !== 'select')).length;

  return writtenCount === 0 ? entrypointText : `${entrypointText} · 寫入 ${writtenCount} 張表`;
}
