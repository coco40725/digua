import { classifyMember } from './card-icons';
import { measureCardHeight, type CardModel, type CardRow, type ChangeTone } from './card-model';
import { formatRestKey, type FolderNode } from './folder-tree';
import { extractFolder, formatSignature } from './member-text';
import type { SystemClass, SystemProject } from './report-model';

export interface ArchitectureCardContext {
  expandedCards: ReadonlySet<string>;
  changeTones?: ReadonlyMap<string, ChangeTone>;
}

const VISIBLE_MEMBERS = 4;
export function describeFolderCount(project: SystemProject, count: number): string {
  return `${count} 個${project.region === 'frontend' ? '檔案' : '類別'}`;
}

export function buildFolderCard(project: SystemProject, folder: FolderNode): CardModel {
  return {
    id: folder.key, kind: 'module', title: folder.label, titleHint: folder.path, tag: project.region === 'frontend' ? '資料夾' : '命名空間',
    detail: describeFolderCount(project, folder.fileCount), region: project.region, members: [], footer: [], changed: false, dimmed: false,
    dashed: false, expandable: true, expanded: false, moreLabel: '展開 ▸', x: 0, y: 0, height: measureCardHeight(1),
  };
}

export function buildRestCard(project: SystemProject, folder: FolderNode, count: number): CardModel {
  return {
    id: formatRestKey(folder.key), kind: 'module', title: `其他 ${describeFolderCount(project, count)}`, titleHint: folder.path || project.name,
    tag: project.region === 'frontend' ? '資料夾' : '命名空間', detail: '點了才攤開', region: project.region, members: [], footer: [], changed: false,
    dimmed: false, dashed: false, expandable: true, expanded: false, moreLabel: '展開 ▸', x: 0, y: 0, height: measureCardHeight(1),
  };
}

function buildMemberRows(project: SystemProject, cls: SystemClass, context: ArchitectureCardContext): CardRow[] {
  return cls.members.map((member) => {
    const signature = cls.member_signatures?.[member];
    const icon = classifyMember({ name: member, region: project.region, signature });
    const rowId = `${cls.key}#${member}`;

    return { id: rowId, label: member, note: '', tone: context.changeTones?.get(rowId) ?? 'plain', dimmed: false, icon, signature: formatSignature(signature) };
  });
}

function findCardTone(memberRows: readonly CardRow[]): ChangeTone | undefined {
  const tones = new Set(memberRows.flatMap((row) => (row.tone === 'added' || row.tone === 'modified' || row.tone === 'removed' ? [row.tone] : [])));
  const [only] = tones;

  return tones.size > 1 ? 'modified' : only;
}

function describeClassTag(project: SystemProject, cls: SystemClass): string {
  if (project.region === 'frontend') {
    return '檔案';
  }

  return /^I[A-Z]/.test(cls.name) ? '介面' : '類別';
}

const KINDS_BY_TAG: Record<string, CardModel['kind']> = { 介面: 'interface', 檔案: 'file', 類別: 'class' };

function describeMore(hidden: number, expanded: boolean): string | undefined {
  if (hidden <= 0) {
    return undefined;
  }

  return expanded ? '－ 收起' : `＋ 其他 ${hidden} 個`;
}

export function buildClassCard(project: SystemProject, cls: SystemClass, context: ArchitectureCardContext): CardModel {
  const allRows = buildMemberRows(project, cls, context);
  const expanded = context.expandedCards.has(`class:${cls.key}`);
  const defaultRows = allRows.filter((row, index) => index < VISIBLE_MEMBERS || row.tone !== 'plain');
  const members = expanded ? allRows : defaultRows;
  const hidden = allRows.length - defaultRows.length;
  const changeTone = findCardTone(allRows);
  const moreLabel = describeMore(hidden, expanded);
  const tag = describeClassTag(project, cls);

  return {
    id: `class:${cls.key}`, kind: KINDS_BY_TAG[tag] ?? 'class', title: cls.name, tag,
    detail: cls.path.split('/').at(-1) ?? cls.path, location: extractFolder(cls.path), region: project.region, members, footer: [],
    changed: changeTone !== undefined, changeTone, dimmed: false, dashed: false,
    expandable: hidden > 0, expanded, moreLabel, x: 0, y: 0, height: measureCardHeight(members.length + (moreLabel ? 1 : 0)),
  };
}
