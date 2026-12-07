import { resolveCard } from './card-keys';
import type { ImpactReport } from './report-model';

export interface FileClass {
  classKey: string;
  moduleKey: string;
}

export function mapFileClasses(report: ImpactReport): Map<string, FileClass[]> {
  const found = new Map<string, FileClass[]>();

  for (const project of report.system_map?.projects ?? []) {
    for (const module of project.modules) {
      module.classes.forEach((cls) => found.set(cls.path, [...(found.get(cls.path) ?? []), { classKey: cls.key, moduleKey: `module:${project.name}/${module.name}` }]));
    }
  }

  return found;
}

export function mapFileCardKeys(report: ImpactReport): Map<string, Set<string>> {
  const found = new Map<string, Set<string>>();
  const addKey = (path: string, key: string) => found.set(path, new Set([...(found.get(path) ?? []), key]));

  report.graph.nodes.forEach((node) => node.location && addKey(node.location.path, resolveCard(node.id, node).key));
  mapFileClasses(report).forEach((classes, path) => classes.forEach((cls) => addKey(path, cls.classKey)));

  return found;
}
