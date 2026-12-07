import type { AffectedCards } from './affected-cards';
import { classifyMember } from './card-icons';
import { formatMemberName, resolveCard } from './card-keys';
import { measureCardHeight, type CardModel, type CardRow, type ChangeTone, type RowTone } from './card-model';
import { CHANGE_LABELS } from './labels';
import { extractFolder, formatSignature } from './member-text';
import type { GraphNode, ImpactReport, SystemClass, SystemModule, SystemProject } from './report-model';
import type { ReviewChange } from './review-changes';

export interface ArchitectureCardContext {
  affected: AffectedCards;
  changedMembers: Map<string, Map<string, ChangeTone>>;
  expandedCards: ReadonlySet<string>;
}

const VISIBLE_MEMBERS = 4;
const CHANGE_TONES = { added: 'added', removed: 'removed', body: 'modified', signature: 'modified' } as const;
const TONE_LABELS: Record<ChangeTone, string> = { added: CHANGE_LABELS.added, modified: CHANGE_LABELS.body, removed: CHANGE_LABELS.removed };

export function mapChangedMembers(report: ImpactReport, changes: readonly ReviewChange[]): Map<string, Map<string, ChangeTone>> {
  const nodes = new Map<string, GraphNode>(report.graph.nodes.map((node) => [node.id, node]));
  const changedMembers = new Map<string, Map<string, ChangeTone>>();

  for (const change of changes) {
    const symbolId = change.symbolIds[0] ?? change.key;
    const classKey = resolveCard(symbolId, nodes.get(symbolId)).key;
    const members = changedMembers.get(classKey) ?? new Map<string, ChangeTone>();

    members.set(formatMemberName(symbolId, nodes.get(symbolId)), CHANGE_TONES[change.kind]);
    changedMembers.set(classKey, members);
  }

  return changedMembers;
}

function describeClassState(cls: SystemClass, context: ArchitectureCardContext): { note: string; tone: RowTone; hint?: string } {
  if (context.affected.changed.has(cls.key)) {
    return { note: '有改動', tone: 'changed' };
  }

  return context.affected.reached.has(cls.key) ? { note: '間接影響', tone: 'plain', hint: '這個類別沒改，但會直接或間接呼叫到這次改動的方法' } : { note: '', tone: 'plain' };
}

export function buildModuleCard(project: SystemProject, module: SystemModule, context: ArchitectureCardContext): CardModel {
  const members: CardRow[] = module.classes.map((cls) => ({ id: `class:${cls.key}`, label: cls.name, ...describeClassState(cls, context), dimmed: false }));
  const changed = module.classes.filter((cls) => context.affected.changed.has(cls.key)).length;
  const reached = module.classes.filter((cls) => context.affected.reached.has(cls.key)).length;

  return {
    id: `module:${project.name}/${module.name}`, kind: 'module', title: module.name, tag: project.region === 'frontend' ? '資料夾' : '命名空間',
    detail: reached > 0 ? `${changed} 個改動 · ${reached} 個間接影響` : `${module.classes.length} 個類別`,
    region: project.region, members, footer: [], changed: changed > 0, dimmed: false,
    dashed: false, expandable: true, expanded: false, moreLabel: '展開成類別卡 ▸', x: 0, y: 0, height: measureCardHeight(members.length + 1),
  };
}

function buildMemberRows(project: SystemProject, cls: SystemClass, context: ArchitectureCardContext): CardRow[] {
  const changed = context.changedMembers.get(cls.key) ?? new Map<string, ChangeTone>();
  const ordered = [...cls.members].sort((left, right) => Number(changed.has(right)) - Number(changed.has(left)));

  return ordered.map((member) => {
    const tone = changed.get(member);
    const signature = cls.member_signatures?.[member];
    const icon = classifyMember({ name: member, region: project.region, signature });

    return { id: `${cls.key}#${member}`, label: member, note: tone ? TONE_LABELS[tone] : '', tone: tone ?? 'plain', dimmed: false, icon, signature: formatSignature(signature) };
  });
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
  const visibleCount = Math.max(VISIBLE_MEMBERS, allRows.filter((row) => row.tone !== 'plain').length);
  const members = expanded ? allRows : allRows.slice(0, visibleCount);
  const hidden = allRows.length - visibleCount;
  const moreLabel = describeMore(hidden, expanded);
  const tag = describeClassTag(project, cls);
  const indirect = context.affected.reached.has(cls.key) && !context.affected.changed.has(cls.key);

  return {
    id: `class:${cls.key}`, kind: KINDS_BY_TAG[tag] ?? 'class', title: cls.name, tag, indirect,
    tagHint: indirect ? '這個類別沒改，但會直接或間接呼叫到這次改動的方法' : undefined,
    detail: cls.path.split('/').at(-1) ?? cls.path, location: extractFolder(cls.path), region: project.region, members, footer: [],
    changed: context.affected.changed.has(cls.key), dimmed: false, dashed: false,
    expandable: hidden > 0, expanded, moreLabel, x: 0, y: 0, height: measureCardHeight(members.length + (moreLabel ? 1 : 0)),
  };
}
