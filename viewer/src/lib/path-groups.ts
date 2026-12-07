import type { ChangeTone } from './card-model';
import type { GraphNode, ImpactReport } from './report-model';
import type { ImpactPath, ReviewUnit } from './review-units';

export interface PathEntry {
  path: ImpactPath;
  number: number;
  label: string;
}

export interface PathEnd {
  file: string;
  symbol: string;
  tone?: ChangeTone;
}

export interface ToneCount {
  tone: ChangeTone;
  count: number;
}

export interface PathCluster {
  key: string;
  label: string;
  path: string;
  entries: PathEntry[];
  tones: ToneCount[];
}

export interface PathGroup {
  key: string;
  label: string;
  entries: PathEntry[];
  clusters: PathCluster[];
}

const TONE_ORDER: ChangeTone[] = ['added', 'modified', 'removed'];
const CHANGE_TONES: Record<string, ChangeTone> = { added: 'added', body: 'modified', removed: 'removed' };

const FRONTEND_ONLY = '只在前端';

function describeGroup(unit: ReviewUnit, path: ImpactPath, nodes: ReadonlyMap<string, GraphNode>): string {
  if (unit.kind === 'api') {
    return path.names.at(-1)?.split('.')[0] ?? path.label;
  }

  const entry = path.symbolIds.find((symbolId, index) => index > 0 && nodes.get(symbolId)?.layer === 'backend-entry');

  return entry === undefined ? FRONTEND_ONLY : (nodes.get(entry)?.entrypoint?.route ?? entry);
}

function countTones(ends: readonly PathEnd[]): ToneCount[] {
  const symbols = new Map(ends.flatMap((end) => (end.tone ? [[end.symbol, end.tone] as const] : [])));

  return TONE_ORDER.map((tone) => ({ tone, count: [...symbols.values()].filter((found) => found === tone).length })).filter((counted) => counted.count > 0);
}

export function groupEntriesByEnd(groupKey: string, entries: readonly PathEntry[], readEnd: (path: ImpactPath) => PathEnd): PathCluster[] {
  const clusters = new Map<string, { entries: PathEntry[]; ends: PathEnd[] }>();

  for (const entry of entries) {
    const end = readEnd(entry.path);
    const cluster = clusters.get(end.file) ?? { entries: [], ends: [] };

    cluster.entries.push(entry);
    cluster.ends.push(end);
    clusters.set(end.file, cluster);
  }

  return [...clusters].map(([file, cluster]) => ({
    key: `${groupKey}|${file}`, label: file.split('/').at(-1) ?? file, path: file, entries: cluster.entries, tones: countTones(cluster.ends),
  }));
}

function readChangeEnd(path: ImpactPath, nodes: ReadonlyMap<string, GraphNode>): PathEnd {
  const symbol = path.symbolIds.at(-1) ?? path.changeKey;
  const node = nodes.get(symbol);

  return { file: node?.location?.path ?? path.changeKey, symbol, tone: node?.change && CHANGE_TONES[node.change] };
}

function describeEntry(path: ImpactPath): string {
  return path.names.at(-1) ?? path.label;
}

export function groupPaths(unit: ReviewUnit, report: ImpactReport): PathGroup[] {
  const nodes = new Map<string, GraphNode>(report.graph.nodes.map((node) => [node.id, node]));
  const groups = new Map<string, PathGroup>();

  unit.paths.forEach((path, index) => {
    const label = describeGroup(unit, path, nodes);
    const group = groups.get(label) ?? { key: `${unit.key}|${label}`, label, entries: [], clusters: [] };

    group.entries.push({ path, number: index + 1, label: describeEntry(path) });
    groups.set(label, group);
  });

  return [...groups.values()].map((group) => ({ ...group, clusters: groupEntriesByEnd(group.key, group.entries, (path) => readChangeEnd(path, nodes)) }));
}
