import type { AffectedCards } from './affected-cards';
import { buildClassCard, buildModuleCard, mapChangedMembers, type ArchitectureCardContext } from './architecture-cards';
import { buildArchitectureEdges } from './architecture-edges';
import type { CardModel, EdgeModel } from './card-model';
import type { LayoutGroup } from './layout-groups';
import { REGION_LABELS, type Region } from './regions';
import type { ImpactReport, SystemClass, SystemProject } from './report-model';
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
}

function describeGroupCaption(project: SystemProject, classes: readonly SystemClass[], affected: AffectedCards): string {
  const unit = project.region === 'frontend' ? '檔案' : '類別';
  const changed = classes.filter((cls) => affected.changed.has(cls.key)).length;

  return changed > 0 ? `${classes.length} 個${unit} · ${changed} 個有改動` : `${classes.length} 個${unit}`;
}

interface GroupDraft {
  group: LayoutGroup;
  cards: CardModel[];
}

function buildProjectGroup(project: SystemProject, request: ArchitectureRequest, context: ArchitectureCardContext): GroupDraft {
  const drafts = project.modules.map((module): GroupDraft | CardModel => {
    const key = `module:${project.name}/${module.name}`;

    if (!request.expandedModules.has(key)) {
      return buildModuleCard(project, module, context);
    }

    const cards = module.classes.map((cls) => buildClassCard(project, cls, context));

    return { group: { id: `group:${key}`, region: project.region, label: module.name, caption: describeGroupCaption(project, module.classes, request.affected), level: 2, toggleKey: key, children: cards.map((card) => card.id) }, cards };
  });
  const children = drafts.map((draft) => ('group' in draft ? draft.group : draft.id));
  const cards = drafts.flatMap((draft) => ('group' in draft ? draft.cards : [draft]));

  const caption = describeGroupCaption(project, project.modules.flatMap((module) => module.classes), request.affected);

  return { group: { id: `group:project:${project.name}`, region: project.region, label: project.name, caption, level: 1, children }, cards };
}

function buildRegionGroup(region: Region, request: ArchitectureRequest, context: ArchitectureCardContext): GroupDraft {
  const projects = (request.report.system_map?.projects ?? []).filter((project) => project.region === region).map((project) => buildProjectGroup(project, request, context));

  return { group: { id: `group:${region}`, region, label: REGION_LABELS[region], level: 0, children: projects.map((project) => project.group) }, cards: projects.flatMap((project) => project.cards) };
}

function listFrontendServices(report: ImpactReport): Set<string> {
  const listRegionClasses = (region: Region) => (report.system_map?.projects ?? []).filter((project) => project.region === region).flatMap((project) => project.modules.flatMap((module) => module.classes));
  const collectExternalTargets = (region: Region) => new Set(listRegionClasses(region).flatMap((cls) => (cls.uses ?? []).map((use) => use.target)).filter((target) => target.startsWith('external:')));
  const calledByBackend = collectExternalTargets('backend');

  return new Set([...collectExternalTargets('frontend')].filter((target) => !calledByBackend.has(target)));
}

function buildLeafGroup(id: string, region: Region, label: string, cards: readonly CardModel[]): GroupDraft {
  return { group: { id, region, label, level: 0, children: cards.map((card) => card.id) }, cards: [...cards] };
}

export function buildArchitectureStructure(request: ArchitectureRequest): ArchitectureStructure {
  const context: ArchitectureCardContext = { affected: request.affected, changedMembers: mapChangedMembers(request.report, request.changes), expandedCards: request.expandedCards };
  const frontendServices = listFrontendServices(request.report);
  const externals = buildExternalCards(request.report, request.affected);
  const drafts = [
    buildRegionGroup('frontend', request, context),
    buildLeafGroup('group:external-frontend', 'external', '外部服務（前端呼叫）', externals.filter((card) => frontendServices.has(card.id))),
    buildRegionGroup('backend', request, context),
    buildLeafGroup('group:database', 'database', REGION_LABELS.database, [buildDatabaseCard(request.report)]),
    buildLeafGroup('group:external-backend', 'external', '外部服務（後端呼叫）', externals.filter((card) => !frontendServices.has(card.id))),
  ].filter((draft) => draft.group.children.length > 0);
  const edges = buildArchitectureEdges({ report: request.report, expandedModules: request.expandedModules, focus: 'all', frontendServices, paths: [] });

  return { groups: drafts.map((draft) => draft.group), cards: drafts.flatMap((draft) => draft.cards), edges, frontendServices };
}

export function buildArchitectureOverlay(structure: ArchitectureStructure, request: ArchitectureRequest, focus: string | undefined, paths: readonly ImpactPath[]): EdgeModel[] {
  const rowIds = new Set(structure.cards.flatMap((card) => card.members.map((row) => row.id)));

  return buildArchitectureEdges({ report: request.report, expandedModules: request.expandedModules, focus, frontendServices: structure.frontendServices, affectedClasses: request.affected.reached, paths, rowIds });
}
