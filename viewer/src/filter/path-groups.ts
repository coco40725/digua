import type { ChangeTone } from '../view-data/card-model';
import { translate } from '../i18n/translate';
import type { TouchedPathKind } from '../view-data/view-data';
import type { ImpactPath, ReviewUnit } from '../view-data/review-units';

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

export const SHOWN_PATH_LIMIT = 5;

const ROUTE_GROUP_LABELS: Record<TouchedPathKind, string> = { api: translate('shell.pathGroups.api'), screen: translate('shell.pathGroups.screen'), entry: translate('shell.pathGroups.entry') };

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

export function groupPaths(unit: ReviewUnit): PathGroup[] {
  const groups = new Map<TouchedPathKind, PathGroup>();

  unit.paths.forEach((path, index) => {
    const routeKind = path.routeKind ?? 'api';
    const group = groups.get(routeKind) ?? { key: `${unit.key}|${routeKind}`, label: ROUTE_GROUP_LABELS[routeKind], entries: [], clusters: [] };
    const entry = { path, number: index + 1, label: path.label };

    group.entries.push(entry);
    group.clusters.push({ key: path.key, label: entry.label, path: '', entries: [entry], tones: [] });
    groups.set(routeKind, group);
  });

  return [...groups.values()];
}

export interface ShownEntries {
  shown: PathEntry[];
  hiddenCount: number;
}

export function listShownEntries(entries: readonly PathEntry[], isEnabled: (key: string) => boolean, expanded: boolean): ShownEntries {
  if (expanded) {
    return { shown: [...entries], hiddenCount: 0 };
  }

  const shown = entries.filter((entry, index) => index < SHOWN_PATH_LIMIT || isEnabled(entry.path.key));

  return { shown, hiddenCount: entries.length - shown.length };
}
