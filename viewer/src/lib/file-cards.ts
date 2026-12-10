import { listReviewNodes } from '../view-data/lookups';
import { formatRestKey, mapFolderChains } from './folder-tree';
import type { ViewData } from '../view-data/view-data';

export interface FileClass {
  classKey: string;
  folderKeys: string[];
}

function listFolderKeys(chain: readonly string[], projectName: string): string[] {
  return [...chain, formatRestKey(chain.at(-1) ?? `project:${projectName}`)];
}

export function mapFileClasses(report: ViewData): Map<string, FileClass[]> {
  const found = new Map<string, FileClass[]>();
  const chains = mapFolderChains(report);

  for (const project of report.architecture?.map.projects ?? []) {
    for (const module of project.modules) {
      module.classes.forEach((cls) => found.set(cls.path, [...(found.get(cls.path) ?? []), { classKey: cls.key, folderKeys: listFolderKeys(chains.get(cls.key) ?? [], project.name) }]));
    }
  }

  return found;
}

export function mapFileCardKeys(report: ViewData): Map<string, Set<string>> {
  const found = new Map<string, Set<string>>();
  const addKey = (path: string, key: string) => found.set(path, new Set([...(found.get(path) ?? []), key]));

  listReviewNodes(report).forEach((node) => node.location && addKey(node.location.path, node.card));
  mapFileClasses(report).forEach((classes, path) => classes.forEach((cls) => addKey(path, cls.classKey)));

  return found;
}
