import { translatePlural } from '../i18n/translate';
import type { CycleBreak, DependencyEdge, SystemUseKind } from './architecture';
import { findShortestLoop, mapLoopEdgeOrder } from './cycle-loop';
import { listBreakSites, listClassPairSites, type DependencySiteItem } from './dependency-edge-sites';
import type { ViewData } from './view-data';

export type { DependencySiteItem };

export interface DependencyDetailLevel {
  edges: readonly DependencyEdge[];
  cycles: readonly (readonly string[])[];
  cycleBreaks: readonly (CycleBreak | undefined)[];
}

export interface DependencyCycleEdgeDetail {
  fromId: string;
  toId: string;
  fromName: string;
  toName: string;
  count: number;
  onLoop: boolean;
  sites: readonly DependencySiteItem[];
  unlistedSiteCount: number;
}

export interface DependencySelectionDetail {
  mode: 'edge' | 'cycle';
  title: string;
  fromId?: string;
  toId?: string;
  fromName?: string;
  toName?: string;
  count: number;
  kinds: Partial<Record<SystemUseKind, number>>;
  inCycle: boolean;
  violation: boolean;
  cycleIndex?: number;
  cycleMembers: readonly { id: string; name: string }[];
  cycleLoop: readonly { id: string; name: string }[];
  cycleEdges: readonly DependencyCycleEdgeDetail[];
  sites: readonly DependencySiteItem[];
  unlistedSiteCount: number;
}

const EDGE_PREFIX = 'edge:';
const CYCLE_PREFIX = 'cycle:';
const CYCLE_FOCUS_SEP = '@';
const ARROW_SEPARATOR = '->';
const MAX_CLASS_SITES = 50;
const MAX_CYCLE_LEG_SITES = 30;

function mapNamesById(report: ViewData): Map<string, string> {
  const dependencies = report.architecture?.dependencies;

  return new Map([...(dependencies?.units ?? []), ...(dependencies?.externals ?? [])].map((entry) => [entry.id, entry.name]));
}

interface EdgeSiteContext {
  report: ViewData;
  level: DependencyDetailLevel | undefined;
  cycleIndex: number | undefined;
  maxSites: number;
}

function resolveEdgeSites(context: EdgeSiteContext, fromId: string, toId: string): { sites: DependencySiteItem[]; unlisted: number } {
  const recorded = context.cycleIndex === undefined ? undefined : context.level?.cycleBreaks[context.cycleIndex]?.edges.find((candidate) => candidate.from === fromId && candidate.to === toId);

  if (recorded !== undefined && (recorded.sites?.length ?? 0) > 0) {
    return listBreakSites(context.report, [recorded]);
  }

  return listClassPairSites(context.report, fromId, toId, context.maxSites);
}

interface CycleEdgesContext {
  report: ViewData;
  level: DependencyDetailLevel;
  cycleIndex: number;
  names: ReadonlyMap<string, string>;
  focusUnitId?: string;
}

function buildCycleEdgesData(
  context: CycleEdgesContext,
  members: readonly string[],
): { cycleLoop: { id: string; name: string }[]; cycleEdges: DependencyCycleEdgeDetail[] } {
  const memberSet = new Set(members);
  const rawEdges = context.level.edges.filter((edge) => memberSet.has(edge.from) && memberSet.has(edge.to));
  const loopIds = findShortestLoop(rawEdges, members, context.focusUnitId);
  const loopOrder = mapLoopEdgeOrder(loopIds);
  const siteContext: EdgeSiteContext = { report: context.report, level: context.level, cycleIndex: context.cycleIndex, maxSites: MAX_CYCLE_LEG_SITES };

  const cycleEdges = [...rawEdges]
    .sort((left, right) => {
      const leftRank = loopOrder.get(`${left.from}->${left.to}`) ?? Number.MAX_SAFE_INTEGER;
      const rightRank = loopOrder.get(`${right.from}->${right.to}`) ?? Number.MAX_SAFE_INTEGER;

      return leftRank - rightRank || right.count - left.count || left.from.localeCompare(right.from) || left.to.localeCompare(right.to);
    })
    .map((edge) => {
      const resolved = resolveEdgeSites(siteContext, edge.from, edge.to);

      return {
        fromId: edge.from,
        toId: edge.to,
        fromName: context.names.get(edge.from) ?? edge.from,
        toName: context.names.get(edge.to) ?? edge.to,
        count: edge.count,
        onLoop: loopOrder.has(`${edge.from}->${edge.to}`),
        sites: resolved.sites,
        unlistedSiteCount: resolved.unlisted,
      };
    });

  return {
    cycleLoop: loopIds.map((id) => ({ id, name: context.names.get(id) ?? id })),
    cycleEdges,
  };
}

function buildCycleDetail(report: ViewData, level: DependencyDetailLevel, cycleIndex: number, focusUnitId?: string): DependencySelectionDetail | undefined {
  const members = level.cycles[cycleIndex];

  if (members === undefined) return undefined;

  const names = mapNamesById(report);
  const { cycleLoop, cycleEdges } = buildCycleEdgesData({ report, level, cycleIndex, names, focusUnitId }, members);

  return {
    mode: 'cycle',
    title: translatePlural('canvas.dependency.cycleFrame', members.length, { number: cycleIndex + 1 }),
    count: cycleEdges.length,
    kinds: {},
    inCycle: true,
    violation: false,
    cycleIndex,
    cycleMembers: members.map((id) => ({ id, name: names.get(id) ?? id })),
    cycleLoop,
    cycleEdges,
    sites: [],
    unlistedSiteCount: 0,
  };
}

function findEdgeCycleIndex(level: DependencyDetailLevel, fromId: string, toId: string): number | undefined {
  const found = level.cycles.findIndex((members) => members.includes(fromId) && members.includes(toId));

  return found >= 0 ? found : undefined;
}

function buildEdgeDetail(report: ViewData, level: DependencyDetailLevel | undefined, fromId: string, toId: string): DependencySelectionDetail {
  const names = mapNamesById(report);
  const fromName = names.get(fromId) ?? fromId;
  const toName = names.get(toId) ?? toId;
  const edge = level?.edges.find((candidate) => candidate.from === fromId && candidate.to === toId);
  const cycleIndex = level === undefined ? undefined : findEdgeCycleIndex(level, fromId, toId);
  const resolved = resolveEdgeSites({ report, level, cycleIndex, maxSites: MAX_CLASS_SITES }, fromId, toId);
  const cycleMembersRaw = cycleIndex === undefined ? [] : (level?.cycles[cycleIndex] ?? []);
  const members = cycleMembersRaw.map((id) => ({ id, name: names.get(id) ?? id }));
  const cycleData = cycleIndex === undefined || level === undefined ? { cycleLoop: [], cycleEdges: [] } : buildCycleEdgesData({ report, level, cycleIndex, names, focusUnitId: fromId }, cycleMembersRaw);

  return {
    mode: 'edge',
    title: `${fromName} → ${toName}`,
    fromId,
    toId,
    fromName,
    toName,
    count: edge?.count ?? resolved.sites.reduce((sum, site) => sum + site.count, 0),
    kinds: edge?.kinds ?? {},
    inCycle: edge?.in_cycle === true || cycleIndex !== undefined,
    violation: edge?.violation === true,
    cycleIndex,
    cycleMembers: members,
    cycleLoop: cycleData.cycleLoop,
    cycleEdges: cycleData.cycleEdges,
    sites: resolved.sites,
    unlistedSiteCount: resolved.unlisted,
  };
}

export function formatEdgeSelectionId(fromId: string, toId: string): string {
  return `${EDGE_PREFIX}${fromId}${ARROW_SEPARATOR}${toId}`;
}

export function formatCycleSelectionId(cycleIndex: number, focusUnitId?: string): string {
  return focusUnitId === undefined ? `${CYCLE_PREFIX}${cycleIndex}` : `${CYCLE_PREFIX}${cycleIndex}${CYCLE_FOCUS_SEP}${focusUnitId}`;
}

export function buildDependencyDetails(report: ViewData, level: DependencyDetailLevel | undefined, selectionId: string): DependencySelectionDetail | undefined {
  if (selectionId.startsWith(CYCLE_PREFIX)) {
    const body = selectionId.slice(CYCLE_PREFIX.length);
    const focusAt = body.indexOf(CYCLE_FOCUS_SEP);
    const indexText = focusAt < 0 ? body : body.slice(0, focusAt);
    const focusUnitId = focusAt < 0 ? undefined : body.slice(focusAt + CYCLE_FOCUS_SEP.length);
    const index = Number.parseInt(indexText, 10);

    return Number.isNaN(index) || level === undefined ? undefined : buildCycleDetail(report, level, index, focusUnitId);
  }

  if (!selectionId.startsWith(EDGE_PREFIX)) {
    return undefined;
  }

  const body = selectionId.slice(EDGE_PREFIX.length);
  const separator = body.indexOf(ARROW_SEPARATOR);

  if (separator < 0) return undefined;

  return buildEdgeDetail(report, level, body.slice(0, separator), body.slice(separator + ARROW_SEPARATOR.length));
}

export function selectDetailLevel(report: ViewData, scope: string | null | undefined): DependencyDetailLevel | undefined {
  const level = (report.architecture?.dependencies?.levels ?? []).find((candidate) => (candidate.scope ?? null) === (scope ?? null));

  return level === undefined ? undefined : { edges: level.edges, cycles: level.cycles ?? [], cycleBreaks: level.cycle_breaks ?? [] };
}
