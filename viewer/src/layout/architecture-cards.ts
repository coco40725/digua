import { translate, translatePlural } from '../i18n/translate';
import { classifyMember } from '../view-data/card-icons';
import { measureCardHeight, type CardModel, type CardRow } from '../view-data/card-model';
import { formatRestKey, type FolderNode } from '../view-data/folder-tree';
import { extractFolder, formatSignature } from '../view-data/member-text';
import type { SystemClass, SystemProject } from '../view-data/architecture';

export interface ArchitectureCardContext {
  expandedCards: ReadonlySet<string>;
  lineage: ReadonlyMap<string, string>;
}

const VISIBLE_MEMBERS = 4;
export function describeFolderCount(project: SystemProject, count: number): string {
  return translatePlural(project.region === 'frontend' ? 'canvas.folder.files' : 'canvas.folder.classes', count);
}

function describeRestTitle(project: SystemProject, count: number): string {
  return translatePlural(project.region === 'frontend' ? 'canvas.folder.restFiles' : 'canvas.folder.restClasses', count);
}

function describeFolderTag(project: SystemProject): string {
  return translate(project.region === 'frontend' ? 'canvas.tag.folder' : 'canvas.tag.namespace');
}

export function buildFolderCard(project: SystemProject, folder: FolderNode): CardModel {
  return {
    id: folder.key, kind: 'module', title: folder.label, titleHint: folder.path, tag: describeFolderTag(project),
    detail: describeFolderCount(project, folder.fileCount), region: project.region, members: [], footer: [], changed: false, dimmed: false,
    dashed: false, expandable: true, expanded: false, moreLabel: translate('canvas.more.expand'), x: 0, y: 0, height: measureCardHeight(1),
  };
}

export function buildRestCard(project: SystemProject, folder: FolderNode, count: number): CardModel {
  return {
    id: formatRestKey(folder.key), kind: 'module', title: describeRestTitle(project, count), titleHint: folder.path || project.name,
    tag: describeFolderTag(project), detail: translate('canvas.folder.restDetail'), region: project.region, members: [], footer: [], changed: false,
    dimmed: false, dashed: false, expandable: true, expanded: false, moreLabel: translate('canvas.more.expand'), x: 0, y: 0, height: measureCardHeight(1),
  };
}

function buildMemberRows(project: SystemProject, cls: SystemClass): CardRow[] {
  return cls.members.map((member) => {
    const signature = cls.member_signatures?.[member];
    const icon = classifyMember({ name: member, region: project.region, signature });

    return { id: `${cls.key}#${member}`, label: member, note: '', tone: 'plain', dimmed: false, icon, signature: formatSignature(signature) };
  });
}

function classifyClassKind(project: SystemProject, cls: SystemClass): 'file' | 'interface' | 'class' {
  if (project.region === 'frontend') {
    return 'file';
  }

  return /^I[A-Z]/.test(cls.name) ? 'interface' : 'class';
}

const TAGS_BY_KIND = { interface: translate('canvas.tag.interface'), file: translate('canvas.tag.file'), class: translate('canvas.tag.class') };

function describeMore(hidden: number, expanded: boolean): string | undefined {
  if (hidden <= 0) {
    return undefined;
  }

  return expanded ? translate('canvas.more.collapse') : translate('canvas.more.others', { count: hidden });
}

export function buildClassCard(project: SystemProject, cls: SystemClass, context: ArchitectureCardContext): CardModel {
  const allRows = buildMemberRows(project, cls);
  const expanded = context.expandedCards.has(`class:${cls.key}`);
  const members = expanded ? allRows : allRows.slice(0, VISIBLE_MEMBERS);
  const hidden = allRows.length - VISIBLE_MEMBERS;
  const moreLabel = describeMore(hidden, expanded);
  const kind = classifyClassKind(project, cls);

  return {
    id: `class:${cls.key}`, kind, title: cls.name, tag: TAGS_BY_KIND[kind],
    detail: cls.path.split('/').at(-1) ?? cls.path, location: extractFolder(cls.path), lineage: context.lineage.get(cls.key), region: project.region, members, footer: [],
    changed: false, dimmed: false, dashed: false,
    expandable: hidden > 0, expanded, moreLabel, x: 0, y: 0, height: measureCardHeight(members.length + (moreLabel ? 1 : 0)),
  };
}
