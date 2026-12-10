import { listReviewNodes } from './lookups';
import type { ViewData } from './view-data';

export interface FileClass {
  classKey: string;
}

export function mapFileClasses(report: ViewData): Map<string, FileClass[]> {
  const found = new Map<string, FileClass[]>();

  for (const project of report.architecture?.map.projects ?? []) {
    for (const module of project.modules) {
      module.classes.forEach((cls) => found.set(cls.path, [...(found.get(cls.path) ?? []), { classKey: cls.key }]));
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
