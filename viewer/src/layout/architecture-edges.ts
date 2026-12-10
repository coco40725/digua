import { describeDispatchEdge } from '../view-data/dispatch-edges';
import type { EdgeModel } from '../view-data/card-model';
import { mapClassProjects, mapFolderChains } from '../view-data/folder-tree';
import type { SystemClass, SystemUse } from '../view-data/architecture';
import { listClassUses } from '../view-data/class-uses';
import type { ViewData } from '../view-data/view-data';
import { findDatabaseCardId } from '../view-data/table-databases';

export interface ArchitectureEdgeRequest {
  report: ViewData;
  anchors: ReadonlyMap<string, string>;
  focus: string | undefined;
  frontendServices: ReadonlySet<string>;
  rowIds?: ReadonlySet<string>;
}

interface EdgeEnd {
  card: string;
  handle: string;
  anchor: string;
}

interface AnchorContext {
  chains: ReadonlyMap<string, string[]>;
  projects: ReadonlyMap<string, string>;
  request: ArchitectureEdgeRequest;
}

function findAnchorCard(classKey: string, context: AnchorContext): string | undefined {
  return context.request.anchors.get(classKey);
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
    return { card: findDatabaseCardId(context.request.report, target.slice('table:'.length)), handle: `in:${target}`, anchor: `in:${target}` };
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

  return { id, routeKey, source: start.card, target: end.card, sourceHandle: start.handle, targetHandle: end.handle, kind, focused: false, dimmed: false, indirect: false, affected, label: describeDispatchEdge(kind) };
}

function isFocusedClass(classKey: string, focus: string | undefined, context: AnchorContext): boolean {
  const chain = context.chains.get(classKey) ?? [];

  return focus !== undefined && [`class:${classKey}`, ...chain, context.request.anchors.get(classKey), `project:${context.projects.get(classKey) ?? ''}`].includes(focus);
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
  const classes = (context.request.report.architecture?.map.projects ?? []).flatMap((project) => project.modules.flatMap((module) => module.classes));

  return classes.flatMap((cls) => listClassUses(cls).flatMap((use) => buildUseEdge(cls, use, context)));
}

export function buildArchitectureEdges(request: ArchitectureEdgeRequest): EdgeModel[] {
  const context: AnchorContext = { chains: mapFolderChains(request.report), projects: mapClassProjects(request.report), request };
  const edgesById = new Map<string, EdgeModel>();

  for (const edge of buildFocusEdges(context)) {
    const previous = edgesById.get(edge.id);

    edgesById.set(edge.id, { ...(previous ?? edge), affected: edge.affected === true || previous?.affected === true });
  }

  return [...edgesById.values()];
}
