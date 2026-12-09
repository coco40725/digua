import { translate, translatePlural } from './i18n/translate';
import { formatHopKey, mapSystemClasses } from './entry-walk';
import type { SystemClass, SystemEntrypoint, SystemMap, SystemUse } from './report-model';
import type { ImpactPath, PathHop } from './review-units';

export interface RouteEnd {
  target: string;
  name: string;
  writes: boolean;
  isTable: boolean;
  trail: PathHop[];
}

export type RouteEndKind = 'write' | 'read' | 'service';

export interface CatalogRoute {
  key: string;
  label: string;
  summary: string;
  writes: boolean;
  endKind?: RouteEndKind;
  paths: ImpactPath[];
}

const CLASS_PREFIX = 'class:';
const TABLE_PREFIX = 'table:';
const EXTERNAL_PREFIX = 'external:';
const VISIT_CAP = 4000;
const SHOWN_NAMES = 2;

function toHop(use: SystemUse, classes: ReadonlyMap<string, SystemClass>): PathHop {
  if (!use.target.startsWith(CLASS_PREFIX)) {
    return { target: use.target, name: use.target.slice(use.target.indexOf(':') + 1), kind: use.kind };
  }

  const cls = classes.get(use.target.slice(CLASS_PREFIX.length));

  return { target: use.target, member: use.target_member, name: use.target_member ?? cls?.name ?? use.target, kind: use.kind };
}

function listNextUses(hop: PathHop, classes: ReadonlyMap<string, SystemClass>): SystemUse[] {
  if (!hop.target.startsWith(CLASS_PREFIX) || hop.member === undefined) {
    return [];
  }

  return (classes.get(hop.target.slice(CLASS_PREFIX.length))?.uses ?? []).filter((use) => use.member === hop.member);
}

function isEnd(hop: PathHop): boolean {
  return hop.target.startsWith(TABLE_PREFIX) || hop.target.startsWith(EXTERNAL_PREFIX);
}

function addEnd(ends: Map<string, RouteEnd>, hop: PathHop, trail: readonly PathHop[]): void {
  const known = ends.get(hop.target);
  const writes = hop.kind === 'writes' || known?.writes === true;

  ends.set(hop.target, { target: hop.target, name: hop.name, writes, isTable: hop.target.startsWith(TABLE_PREFIX), trail: known?.trail ?? [...trail, hop] });
}

interface Reach {
  ends: Map<string, RouteEnd>;
  requests: Map<string, PathHop[]>;
}

function walkReach(starts: readonly PathHop[][], classes: ReadonlyMap<string, SystemClass>, stopAtRequests: boolean): Reach {
  const reach: Reach = { ends: new Map(), requests: new Map() };
  const visited = new Set(starts.map((start) => formatHopKey(start.at(-1)!)));
  const queue: PathHop[][] = starts.map((start) => [...start]);

  while (queue.length > 0 && visited.size < VISIT_CAP) {
    const trail = queue.shift() ?? [];

    for (const hop of listNextUses(trail.at(-1)!, classes).map((use) => toHop(use, classes))) {
      if (isEnd(hop)) {
        addEnd(reach.ends, hop, trail);
      } else if (stopAtRequests && hop.kind === 'requests') {
        reach.requests.set(formatHopKey(hop), reach.requests.get(formatHopKey(hop)) ?? [...trail, hop]);
      } else if (!visited.has(formatHopKey(hop))) {
        visited.add(formatHopKey(hop));
        queue.push([...trail, hop]);
      }
    }
  }

  return reach;
}

function measureEndRank(end: RouteEnd): number {
  if (end.writes) {
    return 0;
  }

  return end.isTable ? 1 : 2;
}

function sortEnds(ends: Iterable<RouteEnd>): RouteEnd[] {
  return [...ends].sort((left, right) => measureEndRank(left) - measureEndRank(right) || left.name.localeCompare(right.name));
}

function listNames(names: readonly string[]): string {
  const shown = names.slice(0, SHOWN_NAMES).join(translate('canvas.listSeparator'));

  return names.length > SHOWN_NAMES ? translate('canvas.routeEnds.tablesAndMore', { names: shown, count: names.length }) : shown;
}

export function describeRouteEnds(ends: readonly RouteEnd[]): string {
  const written = ends.filter((end) => end.writes && end.isTable).map((end) => end.name);
  const read = ends.filter((end) => !end.writes && end.isTable);
  const services = ends.filter((end) => !end.isTable).map((end) => end.name);
  const parts = [written.length > 0 ? translate('canvas.routeEnds.writes', { names: listNames(written) }) : '', read.length > 0 ? translatePlural('canvas.routeEnds.readsTables', read.length) : '', services.join(translate('canvas.listSeparator'))];
  const text = parts.filter((part) => part !== '').join(translate('canvas.clauseSeparator'));

  return text === '' ? translate('canvas.routeEnds.none') : text;
}

function classifyEnd(end: RouteEnd): RouteEndKind {
  if (!end.isTable) {
    return 'service';
  }

  return end.writes ? 'write' : 'read';
}

function describeEnd(end: RouteEnd): string {
  if (!end.isTable) {
    return end.name;
  }

  return translate(end.writes ? 'canvas.routeEnds.writesOne' : 'canvas.routeEnds.readsOne', { name: end.name });
}

function buildRoutePath(entry: SystemEntrypoint, trail: readonly PathHop[]): ImpactPath {
  const names = trail.map((hop) => hop.name);
  const symbolIds = trail.map(formatHopKey);

  return { key: `route:${entry.id}|${symbolIds.join('>')}`, changeKey: '', symbolIds, names, label: `${names.at(-2) ?? ''} → ${names.at(-1) ?? ''}`, hops: [...trail] };
}

function listStarts(entry: SystemEntrypoint): PathHop[][] {
  const members = entry.renders !== undefined && entry.renders.length > 0 ? entry.renders : [{ class: entry.class, member: entry.member }];

  return members.map((member) => [{ target: `${CLASS_PREFIX}${member.class}`, member: member.member, name: entry.label, kind: 'entry' }]);
}

function listApiRoutes(entry: SystemEntrypoint, classes: ReadonlyMap<string, SystemClass>, apiLabels: ReadonlyMap<string, string>): CatalogRoute[] {
  const page = walkReach(listStarts(entry), classes, true);
  const apiRequests = [...page.requests].filter(([key]) => apiLabels.has(key));

  return apiRequests.map(([key, requestTrail]) => {
    const label = apiLabels.get(key) ?? key;
    const trail = [...requestTrail.slice(0, -1), { ...requestTrail.at(-1)!, name: label }];
    const ends = sortEnds(walkReach([trail], classes, false).ends.values());
    const paths = ends.length > 0 ? ends.map((end) => buildRoutePath(entry, end.trail)) : [buildRoutePath(entry, trail)];

    return { key: `${entry.id}|${key}`, label, summary: describeRouteEnds(ends), writes: ends.some((end) => end.writes), paths };
  }).sort((left, right) => Number(right.writes) - Number(left.writes) || left.label.localeCompare(right.label));
}

function listEndRoutes(entry: SystemEntrypoint, classes: ReadonlyMap<string, SystemClass>): CatalogRoute[] {
  const ends = sortEnds(walkReach(listStarts(entry), classes, false).ends.values());

  return ends.map((end) => ({ key: `${entry.id}|${end.target}`, label: describeEnd(end), summary: '', writes: end.writes, endKind: classifyEnd(end), paths: [buildRoutePath(entry, end.trail)] }));
}

export function listCatalogRoutes(map: SystemMap, entry: SystemEntrypoint, apiLabels: ReadonlyMap<string, string>): CatalogRoute[] {
  const classes = mapSystemClasses(map);

  return entry.kind === 'page' ? listApiRoutes(entry, classes, apiLabels) : listEndRoutes(entry, classes);
}
