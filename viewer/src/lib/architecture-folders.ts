import type { AffectedCards } from './affected-cards';
import { buildClassCard, buildFolderCard, buildRestCard, describeFolderCount, type ArchitectureCardContext } from './architecture-cards';
import type { CardModel } from './card-model';
import { buildFolderTree, formatRestKey, listFolderClasses, type FolderNode } from './folder-tree';
import type { LayoutGroup } from './layout-groups';
import type { SystemClass, SystemProject } from './report-model';

export interface FolderRequest {
  affected: AffectedCards;
  expandedModules: ReadonlySet<string>;
  context: ArchitectureCardContext;
  anchors: Map<string, string>;
}

export interface GroupDraft {
  group: LayoutGroup;
  cards: CardModel[];
}

interface FolderScope {
  project: SystemProject;
  request: FolderRequest;
}

const MIN_HIDDEN_FILES = 2;

function describeGroupCaption(project: SystemProject, classes: readonly SystemClass[], affected: AffectedCards): string {
  const changed = classes.filter((cls) => affected.changed.has(cls.key)).length;
  const count = describeFolderCount(project, classes.length);

  return changed > 0 ? `${count} · ${changed} 個有改動` : count;
}

function listHiddenClasses(folder: FolderNode, request: FolderRequest): SystemClass[] {
  const quiet = folder.classes.filter((cls) => !request.affected.reached.has(cls.key));

  return quiet.length >= MIN_HIDDEN_FILES && !request.expandedModules.has(formatRestKey(folder.key)) ? quiet : [];
}

function buildClassCards(folder: FolderNode, scope: FolderScope): CardModel[] {
  const hidden = listHiddenClasses(folder, scope.request);
  const hiddenKeys = new Set(hidden.map((cls) => cls.key));
  const shown = folder.classes.filter((cls) => !hiddenKeys.has(cls.key));
  const restCard = hidden.length > 0 ? [buildRestCard(scope.project, folder, hidden.length)] : [];

  shown.forEach((cls) => scope.request.anchors.set(cls.key, `class:${cls.key}`));
  hidden.forEach((cls) => scope.request.anchors.set(cls.key, formatRestKey(folder.key)));

  return [...shown.map((cls) => buildClassCard(scope.project, cls, scope.request.context)), ...restCard];
}

function buildCollapsedFolder(folder: FolderNode, scope: FolderScope): CardModel {
  listFolderClasses(folder).forEach((cls) => scope.request.anchors.set(cls.key, folder.key));

  return buildFolderCard(scope.project, folder, scope.request.context);
}

function buildFolderGroup(folder: FolderNode, scope: FolderScope, level: number): GroupDraft {
  const classCards = buildClassCards(folder, scope);
  const drafts = folder.folders.map((child) => (scope.request.expandedModules.has(child.key) ? buildFolderGroup(child, scope, level + 1) : buildCollapsedFolder(child, scope)));
  const children = [...classCards.map((card) => card.id), ...drafts.map((draft) => ('group' in draft ? draft.group : draft.id))];
  const cards = [...classCards, ...drafts.flatMap((draft) => ('group' in draft ? draft.cards : [draft]))];
  const isProject = level === 1;
  const group: LayoutGroup = {
    id: `group:${folder.key}`, region: scope.project.region, label: folder.label, hint: isProject ? scope.project.path : folder.path,
    caption: describeGroupCaption(scope.project, listFolderClasses(folder), scope.request.affected), level, toggleKey: isProject ? undefined : folder.key, children,
  };

  return { group, cards };
}

export function buildProjectGroup(project: SystemProject, request: FolderRequest): GroupDraft {
  return buildFolderGroup(buildFolderTree(project), { project, request }, 1);
}
