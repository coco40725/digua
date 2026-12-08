import type { ImpactReport, SystemClass, SystemModule, SystemProject } from './report-model';
import { listMapProjects } from './frontend-features';

export interface FolderNode {
  key: string;
  label: string;
  path: string;
  classes: SystemClass[];
  folders: FolderNode[];
  fileCount: number;
}

interface FolderDraft {
  segment: string;
  path: string;
  classes: SystemClass[];
  folders: Map<string, FolderDraft>;
}

interface TreeContext {
  project: SystemProject;
  separator: string;
}

const ROOT_MODULES = new Set(['', '.', '(global)']);
const SOURCE_ROOT = 'src';
const trees = new WeakMap<SystemProject, FolderNode>();
const chainCache = new WeakMap<ImpactReport, Map<string, string[]>>();
const projectCache = new WeakMap<ImpactReport, Map<string, string>>();

function createDraft(segment: string, path: string): FolderDraft {
  return { segment, path, classes: [], folders: new Map() };
}

function insertModule(root: FolderDraft, module: SystemModule, separator: string): void {
  let folder = root;

  if (!ROOT_MODULES.has(module.name)) {
    for (const segment of module.name.split(separator)) {
      const child = folder.folders.get(segment) ?? createDraft(segment, folder.path === '' ? segment : `${folder.path}${separator}${segment}`);

      folder.folders.set(segment, child);
      folder = child;
    }
  }

  folder.classes.push(...module.classes);
}

function countFiles(classes: readonly SystemClass[], folders: readonly FolderNode[]): number {
  return folders.reduce((sum, folder) => sum + folder.fileCount, classes.length);
}

function buildFolder(draft: FolderDraft, context: TreeContext, label: string): FolderNode {
  const children = [...draft.folders.values()];
  const [only] = children;

  if (draft.classes.length === 0 && children.length === 1 && only !== undefined) {
    return buildFolder(only, context, `${label}${context.separator}${only.segment}`);
  }

  const folders = children.map((child) => buildFolder(child, context, child.segment)).sort((left, right) => left.label.localeCompare(right.label));

  return { key: `module:${context.project.name}/${draft.path}`, label, path: draft.path, classes: draft.classes, folders, fileCount: countFiles(draft.classes, folders) };
}

function listLeafFolders(folder: FolderNode, topPath: string, separator: string): FolderNode[] {
  return folder.folders.flatMap((child) => {
    const label = child.path.slice(topPath.length + separator.length);
    const own = child.classes.length > 0 ? [{ ...child, label, folders: [], fileCount: child.classes.length }] : [];

    return [...own, ...listLeafFolders(child, topPath, separator)];
  });
}

function truncateDepth(folder: FolderNode, separator: string): FolderNode {
  const leaves = listLeafFolders(folder, folder.path, separator).sort((left, right) => left.label.localeCompare(right.label));

  return { ...folder, folders: leaves };
}

function mergeSourceRoot(root: FolderDraft): void {
  const sourceRoot = root.folders.get(SOURCE_ROOT);

  if (sourceRoot === undefined) {
    return;
  }

  for (const [segment, child] of sourceRoot.folders) {
    if (!root.folders.has(segment)) {
      root.folders.set(segment, child);
      sourceRoot.folders.delete(segment);
    }
  }

  if (sourceRoot.classes.length === 0 && sourceRoot.folders.size === 0) {
    root.folders.delete(SOURCE_ROOT);
  }
}

function buildProjectRoot(project: SystemProject): FolderNode {
  const context: TreeContext = { project, separator: project.region === 'frontend' ? '/' : '.' };
  const root = createDraft('', '');

  project.modules.forEach((module) => insertModule(root, module, context.separator));

  if (project.region === 'frontend') {
    mergeSourceRoot(root);
  }

  const folders = [...root.folders.values()].map((child) => buildFolder(child, context, child.segment)).sort((left, right) => left.label.localeCompare(right.label));
  const [only] = folders;
  const flattened = root.classes.length === 0 && folders.length === 1 && only !== undefined;
  const classes = flattened ? only.classes : root.classes;
  const children = (flattened ? only.folders : folders).map((child) => truncateDepth(child, context.separator));

  return { key: `project:${project.name}`, label: project.name, path: '', classes, folders: children, fileCount: countFiles(classes, children) };
}

export function buildFolderTree(project: SystemProject): FolderNode {
  const cached = trees.get(project);

  if (cached !== undefined) {
    return cached;
  }

  const root = buildProjectRoot(project);

  trees.set(project, root);

  return root;
}

function walkChains(folder: FolderNode, chain: readonly string[], found: Map<string, string[]>): void {
  folder.classes.forEach((cls) => found.has(cls.key) || found.set(cls.key, [...chain]));
  folder.folders.forEach((child) => walkChains(child, [...chain, child.key], found));
}

export function mapFolderChains(report: ImpactReport): Map<string, string[]> {
  const cached = chainCache.get(report);

  if (cached !== undefined) {
    return cached;
  }

  const found = new Map<string, string[]>();

  listMapProjects(report).forEach((project) => walkChains(buildFolderTree(project), [], found));
  chainCache.set(report, found);

  return found;
}

export function formatRestKey(folderKey: string): string {
  return `rest:${folderKey}`;
}

export function listFolderClasses(folder: FolderNode): SystemClass[] {
  return [...folder.classes, ...folder.folders.flatMap(listFolderClasses)];
}

export function mapClassProjects(report: ImpactReport): Map<string, string> {
  const cached = projectCache.get(report) ?? new Map(listMapProjects(report).flatMap((project) =>
    project.modules.flatMap((module) => module.classes.map((cls) => [cls.key, project.name] as const))));

  projectCache.set(report, cached);

  return cached;
}

function listNestedKeys(folder: FolderNode): string[] {
  return folder.folders.flatMap((child) => [child.key, ...listNestedKeys(child)]);
}

export function listFolderKeys(report: ImpactReport): string[] {
  return listMapProjects(report).flatMap((project) => listNestedKeys(buildFolderTree(project)));
}
