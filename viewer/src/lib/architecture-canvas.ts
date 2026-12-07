import type { AffectedCards } from './affected-cards';
import { mapChangedMembers, type ArchitectureCardContext } from './architecture-cards';
import { buildArchitectureEdges } from './architecture-edges';
import type { CardModel, EdgeModel } from './card-model';
import { buildProjectGroup, type FolderRequest, type GroupDraft } from './architecture-folders';
import type { LayoutGroup } from './layout-groups';
import { REGION_LABELS, type Region } from './regions';
import type { ImpactReport } from './report-model';
import type { ReviewChange } from './review-changes';
import type { ImpactPath } from './review-units';
import { buildExternalCards, buildDatabaseCard } from './system-cards';

export interface ArchitectureRequest {
  report: ImpactReport;
  changes: readonly ReviewChange[];
  affected: AffectedCards;
  expandedModules: ReadonlySet<string>;
  expandedCards: ReadonlySet<string>;
}

export interface ArchitectureStructure {
  groups: LayoutGroup[];
  cards: CardModel[];
  edges: EdgeModel[];
  frontendServices: Set<string>;
  anchors: ReadonlyMap<string, string>;
}

function buildRegionGroup(region: Region, request: ArchitectureRequest, folders: FolderRequest): GroupDraft {
  const projects = (request.report.system_map?.projects ?? []).filter((project) => project.region === region).map((project) => buildProjectGroup(project, folders));

  return { group: { id: `group:${region}`, region, label: REGION_LABELS[region], level: 0, children: projects.map((project) => project.group) }, cards: projects.flatMap((project) => project.cards) };
}

function listFrontendServices(report: ImpactReport): Set<string> {
  const listRegionClasses = (region: Region) => (report.system_map?.projects ?? []).filter((project) => project.region === region).flatMap((project) => project.modules.flatMap((module) => module.classes));
  const collectExternalTargets = (region: Region) => new Set(listRegionClasses(region).flatMap((cls) => (cls.uses ?? []).map((use) => use.target)).filter((target) => target.startsWith('external:')));
  const calledByBackend = collectExternalTargets('backend');

  return new Set([...collectExternalTargets('frontend')].filter((target) => !calledByBackend.has(target)));
}

const COLLAPSED_CARD = /^(module|rest):/;

function isLayoutEdge(edge: EdgeModel): boolean {
  return !COLLAPSED_CARD.test(edge.source) && !COLLAPSED_CARD.test(edge.target);
}

function buildLeafGroup(id: string, region: Region, label: string, cards: readonly CardModel[]): GroupDraft {
  return { group: { id, region, label, level: 0, children: cards.map((card) => card.id) }, cards: [...cards] };
}

export function buildArchitectureStructure(request: ArchitectureRequest): ArchitectureStructure {
  const context: ArchitectureCardContext = { affected: request.affected, changedMembers: mapChangedMembers(request.report, request.changes), expandedCards: request.expandedCards };
  const folders: FolderRequest = { affected: request.affected, expandedModules: request.expandedModules, context, anchors: new Map() };
  const frontendServices = listFrontendServices(request.report);
  const externals = buildExternalCards(request.report, request.affected);
  const drafts = [
    buildRegionGroup('frontend', request, folders),
    buildLeafGroup('group:external-frontend', 'external', '外部服務（前端呼叫）', externals.filter((card) => frontendServices.has(card.id))),
    buildRegionGroup('backend', request, folders),
    buildLeafGroup('group:database', 'database', REGION_LABELS.database, [buildDatabaseCard(request.report)]),
    buildLeafGroup('group:external-backend', 'external', '外部服務（後端呼叫）', externals.filter((card) => !frontendServices.has(card.id))),
  ].filter((draft) => draft.group.children.length > 0);
  const edges = buildArchitectureEdges({ report: request.report, anchors: folders.anchors, focus: 'all', frontendServices, paths: [] }).filter(isLayoutEdge);

  return { groups: drafts.map((draft) => draft.group), cards: drafts.flatMap((draft) => draft.cards), edges, frontendServices, anchors: folders.anchors };
}

export function buildArchitectureOverlay(structure: ArchitectureStructure, request: ArchitectureRequest, focus: string | undefined, paths: readonly ImpactPath[]): EdgeModel[] {
  const rowIds = new Set(structure.cards.flatMap((card) => card.members.map((row) => row.id)));

  return buildArchitectureEdges({ report: request.report, anchors: structure.anchors, focus, frontendServices: structure.frontendServices, affectedClasses: request.affected.reached, paths, rowIds });
}
