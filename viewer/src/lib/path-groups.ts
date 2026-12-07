import type { GraphNode, ImpactReport } from './report-model';
import type { ImpactPath, ReviewUnit } from './review-units';

export interface PathEntry {
  path: ImpactPath;
  number: number;
  label: string;
}

export interface PathGroup {
  key: string;
  label: string;
  entries: PathEntry[];
}

const FRONTEND_ONLY = '只在前端';

function describeGroup(unit: ReviewUnit, path: ImpactPath, nodes: ReadonlyMap<string, GraphNode>): string {
  if (unit.kind === 'api') {
    return path.names.at(-1)?.split('.')[0] ?? path.label;
  }

  const entry = path.symbolIds.find((symbolId, index) => index > 0 && nodes.get(symbolId)?.layer === 'backend-entry');

  return entry === undefined ? FRONTEND_ONLY : (nodes.get(entry)?.entrypoint?.route ?? entry);
}

function describeEntry(path: ImpactPath): string {
  return path.names.at(-1) ?? path.label;
}

export function groupPaths(unit: ReviewUnit, report: ImpactReport): PathGroup[] {
  const nodes = new Map<string, GraphNode>(report.graph.nodes.map((node) => [node.id, node]));
  const groups = new Map<string, PathGroup>();

  unit.paths.forEach((path, index) => {
    const label = describeGroup(unit, path, nodes);
    const group = groups.get(label) ?? { key: `${unit.key}|${label}`, label, entries: [] };

    group.entries.push({ path, number: index + 1, label: describeEntry(path) });
    groups.set(label, group);
  });

  return [...groups.values()];
}
