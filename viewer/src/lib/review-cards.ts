import { translate } from './i18n/translate';
import { classifyMember } from './card-icons';
import { formatMemberName, resolveCard, type CardIdentity, type CardKind } from './card-keys';
import { measureCardHeight, type CardModel, type CardRow, type ChangeTone, type RowTone } from './card-model';
import { describeServiceDetail, EXTERNAL_TAGS, listServiceCalls } from './external-services';
import { CHANGE_LABELS } from './labels';
import { classifyRegion, type Region } from './regions';
import { extractFolder, formatSignature } from './member-text';
import type { GraphNode, ImpactReport, SystemClass } from './report-model';
import type { ReviewChangeKind } from './review-changes';
import type { ReviewUnit } from './review-units';
import { describeTableTag } from './system-cards';
import { isWriteOperation, isWrittenTable, sortOperations } from './table-impacts';

export interface CardContext {
  report: ImpactReport;
  nodes: ReadonlyMap<string, GraphNode>;
  changeKinds: ReadonlyMap<string, ReviewChangeKind>;
  unit: ReviewUnit;
  shownSymbols: ReadonlySet<string>;
  expandedCards: ReadonlySet<string>;
}

export interface CardDraft {
  identity: CardIdentity;
  region: Region;
  memberIds: string[];
}

const CARD_TAGS: Record<CardKind, string> = {
  page: translate('canvas.tag.page'),
  class: translate('canvas.tag.class'),
  interface: translate('canvas.tag.interface'),
  file: translate('canvas.tag.file'),
  table: translate('canvas.tag.table'),
  external: translate('canvas.tag.external'),
};
const GROUPED_KINDS: ReadonlySet<CardKind> = new Set(['class', 'interface', 'file']);

export function groupCards(symbolIds: Iterable<string>, nodes: ReadonlyMap<string, GraphNode>, serviceRegions: ReadonlyMap<string, Region>): Map<string, CardDraft> {
  const drafts = new Map<string, CardDraft>();

  for (const symbolId of symbolIds) {
    const node = nodes.get(symbolId);
    const identity = resolveCard(symbolId, node);
    const draft = drafts.get(identity.key) ?? { identity, region: serviceRegions.get(symbolId) ?? classifyRegion(node?.layer, symbolId), memberIds: [] };

    if (GROUPED_KINDS.has(identity.kind) && !draft.memberIds.includes(symbolId)) {
      draft.memberIds.push(symbolId);
    }

    drafts.set(identity.key, draft);
  }

  return drafts;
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
      dimmed: false,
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
    note: sortOperations(operations).join(translate('canvas.operationSeparator')),
    tone: operations.some(isWriteOperation) ? 'write' : 'read',
    dimmed: false,
  }));
}

function describeCardDetail(draft: CardDraft, context: CardContext): string {
  if (draft.identity.kind === 'table') {
    const table = context.unit.tables.find((candidate) => `table:${candidate.table}` === draft.identity.key);

    return table ? `${table.operations.join(translate('canvas.operationSeparator'))} ${translate(isWrittenTable(table) ? 'common.edge.writes' : 'common.edge.reads')}` : '';
  }

  if (draft.identity.kind === 'external') {
    return describeServiceDetail(listServiceCalls(context.report, draft.identity.title));
  }

  const location = context.nodes.get(draft.memberIds[0] ?? draft.identity.key)?.location;

  return location?.path.split('/').at(-1) ?? '';
}

function locateCard(draft: CardDraft, context: CardContext): string | undefined {
  return extractFolder(context.nodes.get(draft.memberIds[0] ?? draft.identity.key)?.location?.path);
}

function describeCardTag(draft: CardDraft, context: CardContext): string {
  const call = context.report.external_calls?.find((candidate) => `external:${candidate.service}` === draft.identity.key);

  if (call) {
    return EXTERNAL_TAGS[call.kind];
  }

  return draft.identity.kind === 'table' ? describeTableTag(context.report, draft.identity.title) : CARD_TAGS[draft.identity.kind];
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

  return context.expandedCards.has(draft.identity.key) ? translate('canvas.more.collapse') : translate('canvas.more.others', { count });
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
    dimmed: false,
    dashed: context.report.external_calls?.some((call) => `external:${call.service}` === key && call.heuristic) ?? false,
    expandable: moreLabel !== undefined,
    expanded: context.expandedCards.has(key),
    moreLabel,
    x: 0,
    y: 0,
    height: measureCardHeight(members.length + (moreLabel === undefined ? 0 : 1)),
  };
}
