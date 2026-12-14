import type { DependencyEdge, DependencyUnit } from './architecture';
import { findShortestLoop } from './cycle-loop';
import { buildDependencyDetails, formatCycleSelectionId, type DependencyCycleEdgeDetail, type DependencyDetailLevel, type DependencySiteItem } from './dependency-edge-details';
import type { ViewData } from './view-data';

export interface CycleFile {
  label: string;
  path: string;
  line?: number;
}

export interface CycleMember {
  id: string;
  label: string;
  isFile: boolean;
}

export interface CycleMove {
  file: string;
  folder: string;
  direction: 'into' | 'out';
}

export interface CycleCut {
  references: number;
  from?: CycleFile;
  to?: CycleFile;
  moves: CycleMove[];
}

export interface CycleRoute {
  scopePath: string;
  scopeFolder: string;
  members: CycleMember[];
  loops: CycleFile[][][];
  cut?: CycleCut;
}

interface RouteContext {
  unitsById: ReadonlyMap<string, DependencyUnit>;
  pathsByClass: ReadonlyMap<string, string>;
  scopePath: string;
  scopeFolder: string;
}

const FOLDER_MARK = '/';

function mapClassPaths(report: ViewData): Map<string, string> {
  const classes = (report.architecture?.map.projects ?? []).flatMap((project) => project.modules).flatMap((module) => module.classes);

  return new Map(classes.map((cls) => [cls.key, cls.path]));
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

function describeMember(unitId: string, context: RouteContext): CycleMember {
  const unit = context.unitsById.get(unitId);
  const filePath = context.pathsByClass.get(unitId);

  if (unit?.kind === 'class' && filePath !== undefined) {
    return { id: unitId, label: formatFileLabel(filePath, context), isFile: true };
  }

  const name = unit?.name ?? unitId;

  return { id: unitId, label: context.scopeFolder === '' ? `${name}${FOLDER_MARK}` : `${context.scopeFolder}/${name}${FOLDER_MARK}`, isFile: false };
}

function describeFile(classKey: string | undefined, fallbackPath: string | undefined, context: RouteContext): CycleFile | undefined {
  const path = (classKey === undefined ? undefined : context.pathsByClass.get(classKey)) ?? fallbackPath;

  return path === undefined ? undefined : { label: formatFileLabel(path, context), path };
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

function listMoves(fromMember: CycleMember | undefined, toMember: CycleMember | undefined, files: { from: CycleFile; to: CycleFile }): CycleMove[] {
  if (fromMember === undefined || toMember === undefined) return [];

  if (fromMember.isFile && !toMember.isFile) {
    return [{ file: files.from.label, folder: toMember.label, direction: 'into' }, { file: files.to.label, folder: toMember.label, direction: 'out' }];
  }

  if (!fromMember.isFile && toMember.isFile) {
    return [{ file: files.to.label, folder: fromMember.label, direction: 'into' }, { file: files.from.label, folder: fromMember.label, direction: 'out' }];
  }

  return [];
}

function describeCut(level: DependencyDetailLevel, cycleIndex: number, edges: readonly DependencyCycleEdgeDetail[], context: RouteContext & { members: readonly CycleMember[] }): CycleCut | undefined {
  const cycleBreak = level.cycleBreaks[cycleIndex];
  const cutEdge = cycleBreak?.edges[0];

  if (cycleBreak === undefined || cutEdge === undefined) return undefined;

  const sites = edges.find((edge) => edge.fromId === cutEdge.from && edge.toId === cutEdge.to)?.sites ?? [];
  const pairs = new Set(sites.map((site) => `${site.fromClassKey}->${site.toClassKey}`));
  const firstSite = sites[0];
  const from = describeFile(firstSite?.fromClassKey, firstSite?.path, context);
  const to = describeFile(firstSite?.toClassKey, undefined, context);

  if (cycleBreak.edges.length !== 1 || pairs.size !== 1 || from === undefined || to === undefined) return { references: cycleBreak.references, moves: [] };

  const findMember = (unitId: string) => context.members.find((member) => member.id === unitId);

  return { references: cycleBreak.references, from: { ...from, line: firstSite?.line }, to, moves: listMoves(findMember(cutEdge.from), findMember(cutEdge.to), { from, to }) };
}

export function buildCycleRoute(report: ViewData, level: DependencyDetailLevel | undefined, scopeId: string | null, cycleIndex: number): CycleRoute | undefined {
  const detail = buildDependencyDetails(report, level, formatCycleSelectionId(cycleIndex));

  if (level === undefined || detail === undefined) return undefined;

  const scopePath = readScopePath(scopeId);
  const context: RouteContext = {
    unitsById: new Map((report.architecture?.dependencies?.units ?? []).map((unit) => [unit.id, unit])),
    pathsByClass: mapClassPaths(report),
    scopePath,
    scopeFolder: scopePath.split('/').at(-1) ?? '',
  };
  const members = detail.cycleMembers.map((member) => describeMember(member.id, context));

  return {
    scopePath,
    scopeFolder: context.scopeFolder,
    members,
    loops: listCoveringLoops(level.edges, members.map((member) => member.id)).map((loop) => traceShortestLines(loop, detail.cycleEdges, context)).filter((lines) => lines.length > 0),
    cut: describeCut(level, cycleIndex, detail.cycleEdges, { ...context, members }),
  };
}
