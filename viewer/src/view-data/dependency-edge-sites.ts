import type { BreakEdge, DependencyUnit, ExternalGroup, SystemUseKind } from './architecture';
import { listClassUsesBetween } from './class-uses';
import { findNode, listSymbolEdgesBetween } from './lookups';
import type { ViewData } from './view-data';

export interface DependencySiteItem {
  key: string;
  fromGroup: string;
  fromLabel: string;
  toLabel: string;
  fromSymbolId?: string;
  fromClassKey?: string;
  toClassKey?: string;
  path?: string;
  line?: number;
  endLine?: number;
  kind: SystemUseKind;
  count: number;
}

const SYSTEM_USE_KINDS: ReadonlySet<string> = new Set(['calls', 'requests', 'references', 'implements', 'overrides', 'reads', 'writes', 'maps']);

function toSystemUseKind(kind: string): SystemUseKind {
  if (kind === 'renders') return 'calls';

  return SYSTEM_USE_KINDS.has(kind) ? (kind as SystemUseKind) : 'references';
}

function formatSymbolLabel(raw: string): string {
  const withoutArgs = raw.includes('(') ? raw.slice(0, raw.indexOf('(')) : raw;
  const memberPart = withoutArgs.includes(':') ? (withoutArgs.split(':').at(-1) ?? withoutArgs) : withoutArgs;
  const cleaned = memberPart.replace(/``\d+/g, '').replace('.#ctor', '..ctor');
  const segments = cleaned.split('.').filter(Boolean);

  return segments.length >= 2 ? `${segments.at(-2)}.${segments.at(-1)}` : cleaned;
}

function readGroupLabel(label: string): string {
  const dot = label.indexOf('.');

  return dot > 0 ? label.slice(0, dot) : label;
}

function mapChildrenByParent(units: readonly DependencyUnit[]): Map<string, DependencyUnit[]> {
  const childrenByParent = new Map<string, DependencyUnit[]>();

  for (const unit of units) {
    if (unit.parent === undefined) continue;

    const list = childrenByParent.get(unit.parent) ?? [];

    list.push(unit);
    childrenByParent.set(unit.parent, list);
  }

  return childrenByParent;
}

function collectDescendantClasses(units: readonly DependencyUnit[], externals: readonly ExternalGroup[], rootId: string): Set<string> {
  const external = externals.find((group) => group.id === rootId);

  if (external !== undefined) {
    return new Set([rootId, ...external.members]);
  }

  const childrenByParent = mapChildrenByParent(units);
  const classes = new Set<string>([rootId]);
  const queue = [rootId];

  for (let index = 0; index < queue.length; index += 1) {
    for (const child of childrenByParent.get(queue[index] ?? '') ?? []) {
      classes.add(child.id);
      queue.push(child.id);
    }
  }

  return classes;
}

function describeMemberLabel(report: ViewData, symbolId: string): string {
  const node = findNode(report, symbolId);

  return formatSymbolLabel(node === undefined ? symbolId : node.name);
}

export function listBreakSites(report: ViewData, cuts: readonly BreakEdge[]): { sites: DependencySiteItem[]; unlisted: number } {
  const sites: DependencySiteItem[] = [];
  let unlisted = 0;

  for (const cut of cuts) {
    const rawSites = cut.sites ?? [];

    unlisted += Math.max(0, cut.count - rawSites.length);

    for (const [index, site] of rawSites.entries()) {
      const fromLabel = describeMemberLabel(report, site.from);

      sites.push({
        key: `${cut.from}->${cut.to}:${site.path}:${site.line}:${index}`,
        fromGroup: readGroupLabel(fromLabel),
        fromLabel,
        toLabel: describeMemberLabel(report, site.to),
        fromSymbolId: findNode(report, site.from)?.id,
        fromClassKey: findNode(report, site.from)?.card,
        toClassKey: findNode(report, site.to)?.card,
        path: site.path,
        line: site.line,
        kind: site.kind,
        count: 1,
      });
    }
  }

  return { sites, unlisted };
}

function collectSymbolSites(
  report: ViewData,
  fromSet: ReadonlySet<string>,
  toSet: ReadonlySet<string>,
): { sitesByKey: Map<string, DependencySiteItem>; coveredClassPairs: Set<string> } {
  const sitesByKey = new Map<string, DependencySiteItem>();
  const coveredClassPairs = new Set<string>();

  for (const pair of listSymbolEdgesBetween(report, fromSet, toSet)) {
    const kind = toSystemUseKind(pair.kind);
    const key = `sym:${pair.from.id}->${pair.to.id}:${kind}`;
    const fromLabel = formatSymbolLabel(pair.from.name);

    coveredClassPairs.add(`${pair.from.card}->${pair.to.card}:${kind}`);

    if (!sitesByKey.has(key)) {
      sitesByKey.set(key, {
        key,
        fromGroup: readGroupLabel(fromLabel),
        fromLabel,
        toLabel: formatSymbolLabel(pair.to.name),
        fromSymbolId: pair.from.id,
        fromClassKey: pair.from.card,
        toClassKey: pair.to.card,
        path: pair.from.location?.path,
        line: pair.from.location?.start_line,
        endLine: pair.from.location?.end_line,
        kind,
        count: 1,
      });
    }
  }

  return { sitesByKey, coveredClassPairs };
}

function addClassSites(
  report: ViewData,
  sets: { fromSet: ReadonlySet<string>; toSet: ReadonlySet<string> },
  collector: { sitesByKey: Map<string, DependencySiteItem>; coveredClassPairs: ReadonlySet<string> },
): void {
  for (const pair of listClassUsesBetween(report, sets.fromSet, sets.toSet)) {
    const pairKey = `${pair.fromClassKey}->${pair.toTarget}:${pair.kind}`;

    if (collector.coveredClassPairs.has(pairKey)) continue;

    const known = collector.sitesByKey.get(pairKey);

    if (known !== undefined) {
      known.count += 1;
    } else {
      collector.sitesByKey.set(pairKey, {
        key: pairKey,
        fromGroup: pair.fromClassName,
        fromLabel: pair.fromClassName,
        toLabel: pair.toClassName,
        fromClassKey: pair.fromClassKey,
        toClassKey: pair.toClassKey,
        path: pair.fromPath,
        kind: pair.kind,
        count: 1,
      });
    }
  }
}

export function listClassPairSites(report: ViewData, fromId: string, toId: string, maxSites: number): { sites: DependencySiteItem[]; unlisted: number } {
  const dependencies = report.architecture?.dependencies;

  if (dependencies === undefined) return { sites: [], unlisted: 0 };

  const fromSet = collectDescendantClasses(dependencies.units, dependencies.externals, fromId);
  const toSet = collectDescendantClasses(dependencies.units, dependencies.externals, toId);
  const collector = collectSymbolSites(report, fromSet, toSet);

  addClassSites(report, { fromSet, toSet }, collector);

  const sites = [...collector.sitesByKey.values()].sort((left, right) => right.count - left.count || left.fromLabel.localeCompare(right.fromLabel));

  return { sites: sites.slice(0, maxSites), unlisted: Math.max(0, sites.length - maxSites) };
}
