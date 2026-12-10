import { translate } from '../i18n/translate';
import { mapClassLineage } from '../view-data/class-lineage';
import type { ArchitectureCardContext } from './architecture-cards';
import { buildArchitectureEdges } from './architecture-edges';
import type { CardModel, EdgeModel } from '../view-data/card-model';
import { buildProjectGroup, type FolderRequest, type GroupDraft } from './architecture-folders';
import type { LayoutGroup } from '../view-data/layout-groups';
import { REGION_LABELS, type Region } from '../view-data/regions';
import type { ViewData } from '../view-data/view-data';
import { buildDatabaseCards, buildExternalCards } from './system-cards';
import { listMapProjects } from '../view-data/map-projects';

export interface ArchitectureRequest {
  report: ViewData;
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
  const projects = listMapProjects(request.report).filter((project) => project.region === region).map((project) => buildProjectGroup(project, folders));

  return { group: { id: `group:${region}`, region, label: REGION_LABELS[region], level: 0, children: projects.map((project) => project.group) }, cards: projects.flatMap((project) => project.cards) };
}

const COLLAPSED_CARD = /^(module|rest):/;

function isLayoutEdge(edge: EdgeModel): boolean {
  return !COLLAPSED_CARD.test(edge.source) && !COLLAPSED_CARD.test(edge.target);
}

function buildLeafGroup(id: string, region: Region, label: string, cards: readonly CardModel[]): GroupDraft {
  return { group: { id, region, label, level: 0, children: cards.map((card) => card.id) }, cards: [...cards] };
}

export function buildArchitectureStructure(request: ArchitectureRequest): ArchitectureStructure {
  const context: ArchitectureCardContext = { expandedCards: request.expandedCards, lineage: mapClassLineage(request.report) };
  const folders: FolderRequest = { expandedModules: request.expandedModules, context, anchors: new Map() };
  const frontendServices = new Set(request.report.architecture?.frontend_services ?? []);
  const services = buildExternalCards(request.report);
  const externals = services.filter((card) => card.region === 'external');
  const drafts = [
    buildRegionGroup('frontend', request, folders),
    buildLeafGroup('group:external-frontend', 'external', translate('canvas.region.externalFromFrontend'), externals.filter((card) => frontendServices.has(card.id))),
    buildRegionGroup('backend', request, folders),
    buildLeafGroup('group:database', 'database', REGION_LABELS.database, [...buildDatabaseCards(request.report), ...services.filter((card) => card.region === 'database')]),
    buildLeafGroup('group:external-backend', 'external', translate('canvas.region.externalFromBackend'), externals.filter((card) => !frontendServices.has(card.id))),
  ].filter((draft) => draft.group.children.length > 0);
  const edges = buildArchitectureEdges({ report: request.report, anchors: folders.anchors, focus: 'all', frontendServices }).filter(isLayoutEdge);

  return { groups: drafts.map((draft) => draft.group), cards: drafts.flatMap((draft) => draft.cards), edges, frontendServices, anchors: folders.anchors };
}

export function buildArchitectureOverlay(structure: ArchitectureStructure, request: ArchitectureRequest, focus: string | undefined): EdgeModel[] {
  const rowIds = new Set(structure.cards.flatMap((card) => card.members.map((row) => row.id)));

  return buildArchitectureEdges({ report: request.report, anchors: structure.anchors, focus, frontendServices: structure.frontendServices, rowIds });
}
