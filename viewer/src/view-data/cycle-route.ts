import type { DependencyEdge, DependencyUnit, SystemClass } from './architecture';
import { findShortestLoop } from './cycle-loop';
import { buildDependencyDetails, formatCycleSelectionId, type DependencyCycleEdgeDetail, type DependencyDetailLevel, type DependencySiteItem } from './dependency-edge-details';
import type { ViewData } from './view-data';

export interface CycleFile {
  label: string;
  path: string;
  line?: number;
}

interface CycleMember {
  id: string;
  label: string;
}

export interface CycleRoute {
  scopePath: string;
  members: CycleMember[];
  loops: CycleFile[][][];
}

interface RouteContext {
  unitsById: ReadonlyMap<string, DependencyUnit>;
  classesByKey: ReadonlyMap<string, SystemClass>;
  sharedPaths: ReadonlySet<string>;
  scopePath: string;
  scopeFolder: string;
}

const FOLDER_MARK = '/';

function mapClasses(report: ViewData): Map<string, SystemClass> {
  const classes = (report.architecture?.map.projects ?? []).flatMap((project) => project.modules).flatMap((module) => module.classes);

  return new Map(classes.map((cls) => [cls.key, cls]));
}

function findSharedPaths(memberIds: readonly string[], classesByKey: ReadonlyMap<string, SystemClass>): Set<string> {
  const paths = memberIds.map((memberId) => classesByKey.get(memberId)?.path).filter((path) => path !== undefined);

  return new Set(paths.filter((path, index) => paths.indexOf(path) !== index));
}

function readScopePath(scopeId: string | null): string {
  return scopeId === null ? '' : scopeId.slice(scopeId.indexOf(':') + 1);
}

function formatFileLabel(path: string, context: RouteContext): string {
  const marker = `/${context.scopePath}/`;
  const found = `/${path}`.indexOf(marker);

  if (context.scopePath === '' || found < 0) return path;

  return `${context.scopeFolder}/${`/${path}`.slice(found + marker.length)}`;
}

function formatClassLabel(cls: SystemClass, context: RouteContext): string {
  const label = formatFileLabel(cls.path, context);

  return context.sharedPaths.has(cls.path) ? `${label} (${cls.name})` : label;
}

function describeMember(unitId: string, context: RouteContext): CycleMember {
  const unit = context.unitsById.get(unitId);
  const cls = context.classesByKey.get(unitId);

  if (unit?.kind === 'class' && cls !== undefined) {
    return { id: unitId, label: formatClassLabel(cls, context) };
  }

  const name = unit?.name ?? unitId;

  return { id: unitId, label: context.scopeFolder === '' ? `${name}${FOLDER_MARK}` : `${context.scopeFolder}/${name}${FOLDER_MARK}` };
}

function describeFile(classKey: string | undefined, fallbackPath: string | undefined, context: RouteContext): CycleFile | undefined {
  const cls = classKey === undefined ? undefined : context.classesByKey.get(classKey);

  if (cls !== undefined) return { label: formatClassLabel(cls, context), path: cls.path };

  return fallbackPath === undefined ? undefined : { label: formatFileLabel(fallbackPath, context), path: fallbackPath };
}

function selectSite(sites: readonly DependencySiteItem[], previousClassKey: string | undefined): DependencySiteItem | undefined {
  const located = sites.filter((site) => site.fromClassKey !== undefined && site.toClassKey !== undefined);

  return located.find((site) => site.fromClassKey === previousClassKey) ?? located[0];
}

function addHop(lines: CycleFile[][], from: CycleFile, to: CycleFile): void {
  const lastLine = lines.at(-1);

  if (lastLine !== undefined && lastLine.at(-1)?.path === from.path) {
    lastLine[lastLine.length - 1] = from;
    lastLine.push(to);

    return;
  }

  lines.push([from, to]);
}

function traceLines(loopIds: readonly string[], edgesByPair: ReadonlyMap<string, DependencyCycleEdgeDetail>, context: RouteContext): CycleFile[][] {
  const lines: CycleFile[][] = [];
  let previousClassKey: string | undefined;

  for (let index = 0; index + 1 < loopIds.length; index += 1) {
    const edge = edgesByPair.get(`${loopIds[index]}->${loopIds[index + 1]}`);
    const site = selectSite(edge?.sites ?? [], previousClassKey);
    const from = describeFile(site?.fromClassKey, site?.path, context);
    const to = describeFile(site?.toClassKey, undefined, context);

    if (site === undefined || from === undefined || to === undefined) continue;

    addHop(lines, { ...from, line: site.line }, to);
    previousClassKey = site.toClassKey;
  }

  return lines;
}

function listRotations(loopIds: readonly string[]): string[][] {
  const ring = loopIds.slice(0, -1);

  return ring.map((_, start) => {
    const rotated = [...ring.slice(start), ...ring.slice(0, start)];

    return [...rotated, rotated[0] ?? ''];
  });
}

function traceShortestLines(loopIds: readonly string[], edges: readonly DependencyCycleEdgeDetail[], context: RouteContext): CycleFile[][] {
  const edgesByPair = new Map(edges.map((edge) => [`${edge.fromId}->${edge.toId}`, edge]));
  const candidates = listRotations(loopIds).map((rotation) => traceLines(rotation, edgesByPair, context)).filter((lines) => lines.length > 0);

  return candidates.sort((left, right) => left.length - right.length)[0] ?? [];
}

function listCoveringLoops(edges: readonly DependencyEdge[], memberIds: readonly string[]): string[][] {
  const memberSet = new Set(memberIds);
  const cycleEdges = edges.filter((edge) => memberSet.has(edge.from) && memberSet.has(edge.to));
  const covered = new Set<string>();
  const loops: string[][] = [];

  for (const memberId of memberIds) {
    const loop = covered.has(memberId) ? [] : findShortestLoop(cycleEdges, memberIds, memberId);

    if (loop.length === 0) continue;

    loops.push(loop);
    loop.forEach((unitId) => covered.add(unitId));
  }

  return loops;
}

export function buildCycleRoute(report: ViewData, level: DependencyDetailLevel | undefined, scopeId: string | null, cycleIndex: number): CycleRoute | undefined {
  const detail = buildDependencyDetails(report, level, formatCycleSelectionId(cycleIndex));

  if (level === undefined || detail === undefined) return undefined;

  const scopePath = readScopePath(scopeId);
  const classesByKey = mapClasses(report);
  const context: RouteContext = {
    unitsById: new Map((report.architecture?.dependencies?.units ?? []).map((unit) => [unit.id, unit])),
    classesByKey,
    sharedPaths: findSharedPaths(detail.cycleMembers.map((member) => member.id), classesByKey),
    scopePath,
    scopeFolder: scopePath.split('/').at(-1) ?? '',
  };
  const members = detail.cycleMembers.map((member) => describeMember(member.id, context));

  return {
    scopePath,
    members,
    loops: listCoveringLoops(level.edges, members.map((member) => member.id)).map((loop) => traceShortestLines(loop, detail.cycleEdges, context)).filter((lines) => lines.length > 0),
  };
}
