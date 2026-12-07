import { classifyMember } from './card-icons';
import { formatMemberName, resolveCard, type CardIdentity, type CardKind } from './card-keys';
import { measureCardHeight, type CardModel, type CardRow, type ChangeTone, type RowTone } from './card-model';
import { CHANGE_LABELS } from './labels';
import { classifyRegion, type Region } from './regions';
import { extractFolder, formatSignature } from './member-text';
import type { ExternalKind, GraphNode, ImpactReport, SystemClass } from './report-model';
import type { ReviewChangeKind } from './review-changes';
import type { ReviewUnit } from './review-units';
import { isWriteOperation, isWrittenTable, sortOperations } from './table-impacts';

export interface CardContext {
  report: ImpactReport;
  nodes: ReadonlyMap<string, GraphNode>;
  changeKinds: ReadonlyMap<string, ReviewChangeKind>;
  unit: ReviewUnit;
  shownSymbols: ReadonlySet<string>;
  focusedIds?: ReadonlySet<string>;
  expandedCards: ReadonlySet<string>;
}

export interface CardDraft {
  identity: CardIdentity;
  region: Region;
  memberIds: string[];
}

const CARD_TAGS: Record<CardKind, string> = { page: '頁面', class: '類別', interface: '介面', file: '檔案', table: '資料表', external: '外部服務' };
const EXTERNAL_TAGS: Record<ExternalKind, string> = { http: 'HTTP 服務', grpc: 'gRPC 服務', storage: '雲端儲存', cache: '快取', queue: '訊息佇列', search: '搜尋' };
const GROUPED_KINDS: ReadonlySet<CardKind> = new Set(['class', 'interface', 'file']);

export function groupCards(symbolIds: Iterable<string>, nodes: ReadonlyMap<string, GraphNode>): Map<string, CardDraft> {
  const drafts = new Map<string, CardDraft>();

  for (const symbolId of symbolIds) {
    const node = nodes.get(symbolId);
    const identity = resolveCard(symbolId, node);
    const draft = drafts.get(identity.key) ?? { identity, region: classifyRegion(node?.layer, symbolId), memberIds: [] };

    if (GROUPED_KINDS.has(identity.kind) && !draft.memberIds.includes(symbolId)) {
      draft.memberIds.push(symbolId);
    }

    drafts.set(identity.key, draft);
  }

  return drafts;
}

function isDimmed(symbolIds: readonly string[], focusedIds: ReadonlySet<string> | undefined): boolean {
  return focusedIds !== undefined && !symbolIds.some((id) => focusedIds.has(id));
}

const CHANGE_TONES: Record<ReviewChangeKind, ChangeTone> = { added: 'added', removed: 'removed', body: 'modified', signature: 'modified' };

function toTone(kind: ReviewChangeKind | undefined): RowTone {
  return kind === undefined ? 'plain' : CHANGE_TONES[kind];
}

function computeChangeTone(members: readonly CardRow[]): ChangeTone | undefined {
  const tones = new Set(members.map((row) => row.tone));

  if (tones.has('modified') || (tones.has('added') && tones.has('removed'))) {
    return 'modified';
  }

  return ['added', 'removed'].find((tone): tone is ChangeTone => tones.has(tone as ChangeTone));
}

function findSystemClass(draft: CardDraft, context: CardContext): SystemClass | undefined {
  return context.report.system_map?.projects
    .flatMap((project) => project.modules.flatMap((module) => module.classes))
    .find((candidate) => candidate.key === draft.identity.key);
}

function buildMemberRows(draft: CardDraft, context: CardContext): CardRow[] {
  const signatures = findSystemClass(draft, context)?.member_signatures ?? {};

  return draft.memberIds.map((symbolId) => {
    const node = context.nodes.get(symbolId);
    const kind = context.changeKinds.get(symbolId);
    const label = formatMemberName(symbolId, node);
    const signature = context.report.docs?.[symbolId]?.signature ?? signatures[label];

    return {
      id: symbolId,
      label,
      note: kind ? CHANGE_LABELS[kind] : (node?.entrypoint?.route ?? ''),
      tone: toTone(kind),
      dimmed: isDimmed([symbolId], context.focusedIds),
      icon: classifyMember({ name: label, region: draft.region, nodeKind: node?.kind, signature }),
      signature: formatSignature(signature),
    };
  });
}

function buildOutsideRows(draft: CardDraft, context: CardContext, shownLabels: ReadonlySet<string>): CardRow[] {
  const cls = findSystemClass(draft, context);

  return (cls?.members ?? [])
    .filter((member) => !shownLabels.has(member))
    .map((member) => {
      const signature = cls?.member_signatures?.[member];

      return {
        id: `${draft.identity.key}#${member}`, label: member, note: '', tone: 'outside', dimmed: false,
        icon: classifyMember({ name: member, region: draft.region, signature }), signature: formatSignature(signature),
      };
    });
}

function buildColumnRows(draft: CardDraft, context: CardContext): CardRow[] {
  const operationsByColumn = new Map<string, string[]>();

  for (const access of context.report.column_access ?? []) {
    if (`table:${access.table}` === draft.identity.key && context.shownSymbols.has(access.from)) {
      access.columns.forEach((column) => operationsByColumn.set(column, [...(operationsByColumn.get(column) ?? []), access.operation]));
    }
  }

  return [...operationsByColumn.entries()].map(([column, operations]) => ({
    id: `col:${draft.identity.title}.${column}`,
    label: column,
    note: sortOperations(operations).join('／'),
    tone: operations.some(isWriteOperation) ? 'write' : 'read',
    dimmed: isDimmed([draft.identity.key], context.focusedIds),
  }));
}

function describeCardDetail(draft: CardDraft, context: CardContext): string {
  if (draft.identity.kind === 'table') {
    const table = context.unit.tables.find((candidate) => `table:${candidate.table}` === draft.identity.key);

    return table ? `${table.operations.join('／')} ${isWrittenTable(table) ? '寫入' : '讀取'}` : '';
  }

  if (draft.identity.kind === 'external') {
    return context.report.external_calls?.find((call) => `external:${call.service}` === draft.identity.key)?.target ?? '';
  }

  const location = context.nodes.get(draft.memberIds[0] ?? draft.identity.key)?.location;

  return location?.path.split('/').at(-1) ?? '';
}

function locateCard(draft: CardDraft, context: CardContext): string | undefined {
  return extractFolder(context.nodes.get(draft.memberIds[0] ?? draft.identity.key)?.location?.path);
}

function describeCardTag(draft: CardDraft, context: CardContext): string {
  const call = context.report.external_calls?.find((candidate) => `external:${candidate.service}` === draft.identity.key);

  return call ? EXTERNAL_TAGS[call.kind] : CARD_TAGS[draft.identity.kind];
}

function buildRows(draft: CardDraft, context: CardContext): CardRow[] {
  if (draft.identity.kind === 'table') {
    return buildColumnRows(draft, context);
  }

  const members = buildMemberRows(draft, context);

  if (!context.expandedCards.has(draft.identity.key)) {
    return members;
  }

  return [...members, ...buildOutsideRows(draft, context, new Set(members.map((row) => row.label)))];
}

function describeMore(draft: CardDraft, context: CardContext): string | undefined {
  if (!GROUPED_KINDS.has(draft.identity.kind)) {
    return undefined;
  }

  const count = buildOutsideRows(draft, context, new Set(buildMemberRows(draft, context).map((row) => row.label))).length;

  if (count === 0) {
    return undefined;
  }

  return context.expandedCards.has(draft.identity.key) ? '－ 收起' : `＋ 其他 ${count} 個`;
}

export function buildCard(draft: CardDraft, context: CardContext): CardModel {
  const members = buildRows(draft, context);
  const key = draft.identity.key;
  const moreLabel = describeMore(draft, context);

  return {
    id: key,
    kind: draft.identity.kind,
    title: draft.identity.title,
    tag: describeCardTag(draft, context),
    detail: describeCardDetail(draft, context),
    location: locateCard(draft, context),
    region: draft.region,
    members,
    footer: [],
    changed: computeChangeTone(members) !== undefined,
    changeTone: computeChangeTone(members),
    dimmed: isDimmed([key, ...draft.memberIds], context.focusedIds),
    dashed: context.report.external_calls?.some((call) => `external:${call.service}` === key && call.heuristic) ?? false,
    expandable: moreLabel !== undefined,
    expanded: context.expandedCards.has(key),
    moreLabel,
    x: 0,
    y: 0,
    height: measureCardHeight(members.length + (moreLabel === undefined ? 0 : 1)),
  };
}
