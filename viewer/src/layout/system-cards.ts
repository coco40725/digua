import type { DatabaseTable } from '../view-data/architecture';
import type { DatabaseKind, ExternalCall } from '../view-data/details';
import type { ViewData } from '../view-data/view-data';
import { translate, translatePlural } from '../i18n/translate';
import { measureCardHeight, type CardModel, type CardRow, type RowTone } from '../view-data/card-model';
import { classifyExternalRegion, describeServiceDetail, EXTERNAL_TAGS } from '../view-data/external-services';
import { isWriteOperation } from '../view-data/table-impacts';
import { DATABASE_CARD_PREFIX, DATABASE_KIND_LABELS } from '../view-data/table-databases';

const UNKNOWN_DATABASE_KIND = translate('canvas.system.unknownKind');
const TABLE_PREFIX = 'table:';

function toTableTone(operations: readonly string[]): RowTone {
  if (operations.some(isWriteOperation)) {
    return 'write';
  }

  return operations.length > 0 ? 'read' : 'outside';
}

function buildTableRow(table: DatabaseTable): CardRow {
  return { id: `${TABLE_PREFIX}${table.name}`, label: table.name, note: table.operations.join('／'), tone: toTableTone(table.operations), dimmed: false };
}

function buildDatabaseCard(kind: string, members: CardRow[]): CardModel {
  return {
    id: `${DATABASE_CARD_PREFIX}${kind}`, kind: 'database', title: DATABASE_KIND_LABELS[kind as DatabaseKind] ?? UNKNOWN_DATABASE_KIND, tag: translate('canvas.tag.database'), detail: translatePlural('canvas.system.databaseDetail', members.length),
    region: 'database', members, footer: [], changed: members.some((row) => row.tone === 'write'), dimmed: false, dashed: false,
    expandable: false, expanded: false, x: 0, y: 0, height: measureCardHeight(members.length),
  };
}

export function buildDatabaseCards(report: ViewData): CardModel[] {
  return (report.architecture?.databases ?? []).map((group) => buildDatabaseCard(group.kind, group.tables.map(buildTableRow)));
}

export function buildExternalCards(report: ViewData): CardModel[] {
  const services = new Map<string, ExternalCall[]>();

  for (const call of report.external_calls ?? []) {
    services.set(call.service, [...(services.get(call.service) ?? []), call]);
  }

  return [...services.entries()].map(([service, calls]) => ({
    id: `external:${service}`, kind: 'external', title: service, tag: EXTERNAL_TAGS[calls[0]?.kind ?? 'http'], detail: describeServiceDetail(calls),
    region: classifyExternalRegion(calls[0]?.kind), members: [], footer: [], changed: false, dimmed: false,
    dashed: calls.every((call) => call.heuristic), expandable: false, expanded: false, x: 0, y: 0, height: measureCardHeight(0),
  }));
}
