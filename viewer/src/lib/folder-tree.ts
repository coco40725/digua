import type { SystemClass } from '../view-data/architecture';
import type { ViewData } from '../view-data/view-data';
import { listMapProjects, type FolderNode } from './map-projects';

export type { FolderNode } from './map-projects';

const chainCache = new WeakMap<ViewData, Map<string, string[]>>();
const projectCache = new WeakMap<ViewData, Map<string, string>>();

function collectChains(folder: FolderNode, chain: readonly string[], found: Map<string, string[]>): void {
  folder.classes.forEach((cls) => found.has(cls.key) || found.set(cls.key, [...chain]));
  folder.folders.forEach((child) => collectChains(child, [...chain, child.key], found));
}

export function mapFolderChains(report: ViewData): Map<string, string[]> {
  const cached = chainCache.get(report);

  if (cached !== undefined) {
    return cached;
  }

  const found = new Map<string, string[]>();

  listMapProjects(report).forEach((project) => collectChains(project.root, [], found));
  chainCache.set(report, found);

  return found;
}

export function formatRestKey(folderKey: string): string {
  return `rest:${folderKey}`;
}

export function listFolderClasses(folder: FolderNode): SystemClass[] {
  return [...folder.classes, ...folder.folders.flatMap(listFolderClasses)];
}

export function mapClassProjects(report: ViewData): Map<string, string> {
  const cached = projectCache.get(report) ?? new Map(listMapProjects(report).flatMap((project) =>
    project.modules.flatMap((module) => module.classes.map((cls) => [cls.key, project.name] as const))));

  projectCache.set(report, cached);

  return cached;
}

function listNestedKeys(folder: FolderNode): string[] {
  return folder.folders.flatMap((child) => [child.key, ...listNestedKeys(child)]);
}

export function listFolderKeys(report: ViewData): string[] {
  return listMapProjects(report).flatMap((project) => listNestedKeys(project.root));
}
