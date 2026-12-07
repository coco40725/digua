import type { EdgeModel } from './card-model';
import { listPathHops } from './path-hops';
import type { GraphNode, ImpactReport, SystemClass, SystemUse } from './report-model';
import type { ImpactPath, PathHop } from './review-units';

export interface ArchitectureEdgeRequest {
  report: ImpactReport;
  expandedModules: ReadonlySet<string>;
  focus: string | undefined;
  frontendServices: ReadonlySet<string>;
  affectedClasses?: ReadonlySet<string>;
  paths: readonly ImpactPath[];
  rowIds?: ReadonlySet<string>;
}

interface ClassHome {
  project: string;
  module: string;
}

interface EdgeEnd {
  card: string;
  handle: string;
  anchor: string;
}

interface AnchorContext {
  homes: ReadonlyMap<string, ClassHome>;
  request: ArchitectureEdgeRequest;
}

function mapClassHomes(report: ImpactReport): Map<string, ClassHome> {
  return new Map((report.system_map?.projects ?? []).flatMap((project) =>
    project.modules.flatMap((module) => module.classes.map((cls) => [cls.key, { project: project.name, module: module.name }] as const))));
}

function findAnchorCard(classKey: string, context: AnchorContext): string | undefined {
  const home = context.homes.get(classKey);

  if (home === undefined) {
    return undefined;
  }

  const moduleKey = `module:${home.project}/${home.module}`;

  return context.request.expandedModules.has(moduleKey) ? `class:${classKey}` : moduleKey;
}

function placeEnd(card: string, side: 'in' | 'out', rowId: string | undefined, context: AnchorContext): EdgeEnd {
  const onRow = rowId !== undefined && card === `class:${rowId.slice(0, rowId.indexOf('#'))}` && context.request.rowIds?.has(rowId) === true;

  return { card, handle: onRow ? `${side}:${rowId}` : side, anchor: side };
}

function formatMemberRow(classKey: string, member: string | undefined): string | undefined {
  return member === undefined ? undefined : `${classKey}#${member}`;
}

function resolveEnd(use: SystemUse, context: AnchorContext): EdgeEnd | undefined {
  const target = use.target;

  if (target.startsWith('table:')) {
    return { card: 'database', handle: `in:${target}`, anchor: `in:${target}` };
  }

  if (target.startsWith('external:')) {
    const handle = context.request.frontendServices.has(target) ? 'in-right' : 'in';

    return { card: target, handle, anchor: handle };
  }

  const classKey = target.replace(/^class:/, '');
  const card = findAnchorCard(classKey, context);

  return card === undefined ? undefined : placeEnd(card, 'in', formatMemberRow(classKey, use.target_member), context);
}

function createEdge(start: EdgeEnd, end: EdgeEnd, kind: string, affected: boolean): EdgeModel {
  const routeKey = `${start.card}>${end.card}|${end.anchor}`;
  const onCards = start.handle === start.anchor && end.handle === end.anchor;
  const id = onCards ? routeKey : `${start.card}|${start.handle}>${end.card}|${end.handle}`;

  return { id, routeKey, source: start.card, target: end.card, sourceHandle: start.handle, targetHandle: end.handle, kind, focused: false, dimmed: false, indirect: false, affected };
}

function buildHopEdge(previous: PathHop, hop: PathHop, context: AnchorContext): EdgeModel[] {
  const sourceKey = previous.target.replace(/^class:/, '');
  const source = previous.target.startsWith('class:') ? findAnchorCard(sourceKey, context) : undefined;
  const end = resolveEnd({ target: hop.target, kind: 'calls', target_member: hop.member }, context);

  if (source === undefined || end === undefined || source === end.card) {
    return [];
  }

  const kind = hop.kind === 'calls' && hop.target.startsWith('external:') ? 'external' : hop.kind;

  return [createEdge(placeEnd(source, 'out', formatMemberRow(sourceKey, previous.member), context), end, kind, true)];
}

function buildPathEdges(context: AnchorContext): EdgeModel[] {
  const nodes = new Map<string, GraphNode>(context.request.report.graph.nodes.map((node) => [node.id, node]));
  const edgeKinds = new Map<string, string>(context.request.report.graph.edges.map((edge) => [`${edge.from}>${edge.to}`, edge.kind]));

  return context.request.paths.flatMap((path) => {
    const hops = listPathHops(path, nodes, edgeKinds);

    return hops.slice(1).flatMap((hop, index) => {
      const previous = hops[index];

      return previous === undefined ? [] : buildHopEdge(previous, hop, context);
    });
  });
}

function isFocusedClass(classKey: string, focus: string | undefined, context: AnchorContext): boolean {
  const home = context.homes.get(classKey);

  return focus !== undefined && home !== undefined && [`class:${classKey}`, `module:${home.project}/${home.module}`, `project:${home.project}`].includes(focus);
}

function isFocusedMember(cls: SystemClass, use: SystemUse, focus: string): boolean {
  const targetKey = use.target.replace(/^class:/, '');

  return [formatMemberRow(cls.key, use.member), use.target.startsWith('class:') ? formatMemberRow(targetKey, use.target_member) : undefined].includes(focus);
}

function isMemberFocus(focus: string): boolean {
  return focus.includes('#') && !/^(external|table|module|project|class|col):/.test(focus);
}

function isFocusedUse(cls: SystemClass, use: SystemUse, end: EdgeEnd, context: AnchorContext): boolean {
  const focus = context.request.focus;

  if (focus === undefined) {
    return false;
  }

  if (isMemberFocus(focus)) {
    return isFocusedMember(cls, use, focus);
  }

  return focus === 'all' || isFocusedClass(cls.key, focus, context) || focus === use.target || focus === end.card;
}

function buildUseEdge(cls: SystemClass, use: SystemUse, context: AnchorContext): EdgeModel[] {
  const source = findAnchorCard(cls.key, context);
  const end = resolveEnd(use, context);

  if (source === undefined || end === undefined || source === end.card || !isFocusedUse(cls, use, end, context)) {
    return [];
  }

  const kind = use.kind === 'calls' && use.target.startsWith('external:') ? 'external' : use.kind;

  return [createEdge(placeEnd(source, 'out', formatMemberRow(cls.key, use.member), context), end, kind, false)];
}

function buildFocusEdges(context: AnchorContext): EdgeModel[] {
  const classes = (context.request.report.system_map?.projects ?? []).flatMap((project) => project.modules.flatMap((module) => module.classes));

  return classes.flatMap((cls) => (cls.uses ?? []).flatMap((use) => buildUseEdge(cls, use, context)));
}

export function buildArchitectureEdges(request: ArchitectureEdgeRequest): EdgeModel[] {
  const context: AnchorContext = { homes: mapClassHomes(request.report), request };
  const edgesById = new Map<string, EdgeModel>();

  for (const edge of [...buildFocusEdges(context), ...buildPathEdges(context)]) {
    const previous = edgesById.get(edge.id);

    edgesById.set(edge.id, { ...(previous ?? edge), affected: edge.affected === true || previous?.affected === true });
  }

  return [...edgesById.values()];
}
