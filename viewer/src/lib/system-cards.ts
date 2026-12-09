import { translate, translatePlural } from './i18n/translate';
import { measureCardHeight, type CardModel, type CardRow, type RowTone } from './card-model';
import type { DatabaseKind, ExternalCall, ImpactReport } from './report-model';
import { classifyExternalRegion, describeServiceDetail, EXTERNAL_TAGS } from './external-services';
import { isWriteOperation, sortOperations } from './table-impacts';

const DATABASE_KIND_LABELS: Record<DatabaseKind, string> = { mysql: 'MySQL', postgresql: 'PostgreSQL', 'sql-server': 'SQL Server', sqlite: 'SQLite', oracle: 'Oracle' };
const UNKNOWN_DATABASE_KIND = translate('canvas.system.unknownKind');


function toTableTone(operations: readonly string[]): RowTone {
  if (operations.some(isWriteOperation)) {
    return 'write';
  }

  return operations.length > 0 ? 'read' : 'outside';
}

const UNKNOWN_KIND = 'unknown';
const DATABASE_CARD_PREFIX = 'database:';
const TABLE_PREFIX = 'table:';
const KIND_ORDER = Object.keys(DATABASE_KIND_LABELS);

function listUsedTables(report: ImpactReport): string[] {
  const classes = (report.system_map?.projects ?? []).flatMap((project) => project.modules.flatMap((module) => module.classes));

  return classes.flatMap((cls) => (cls.uses ?? []).flatMap((use) => (use.target.startsWith(TABLE_PREFIX) ? [use.target.slice(TABLE_PREFIX.length)] : [])));
}

function listTableNames(report: ImpactReport): string[] {
  const schemaNames = report.schema?.map((table) => table.name) ?? [];
  const otherNames = [...(report.tables ?? []).map((table) => table.table), ...listUsedTables(report)].filter((name) => !schemaNames.includes(name)).sort();

  return [...new Set([...schemaNames, ...otherNames])];
}

function mapTableOperations(report: ImpactReport): Map<string, string[]> {
  const operationsByTable = new Map<string, Set<string>>();
  const accesses = [...(report.tables ?? []).flatMap((table) => table.operations.map((operation) => ({ table: table.table, operation }))), ...(report.column_access ?? [])];

  for (const access of accesses) {
    operationsByTable.set(access.table, (operationsByTable.get(access.table) ?? new Set()).add(access.operation));
  }

  return new Map([...operationsByTable].map(([table, operations]) => [table, sortOperations(operations)]));
}

function buildTableRows(report: ImpactReport): CardRow[] {
  const operationsByTable = mapTableOperations(report);

  return listTableNames(report).map((name) => {
    const operations = operationsByTable.get(name) ?? [];

    return { id: `${TABLE_PREFIX}${name}`, label: name, note: operations.join('／'), tone: toTableTone(operations), dimmed: false };
  });
}

function findTableKind(report: ImpactReport, table: string): string {
  return report.table_databases?.[table] ?? UNKNOWN_KIND;
}

function measureKindRank(report: ImpactReport, kind: string): number {
  const providerRank = (report.database_kinds ?? []).indexOf(kind as DatabaseKind);

  if (providerRank >= 0) {
    return providerRank;
  }

  return kind === UNKNOWN_KIND ? Number.MAX_SAFE_INTEGER : KIND_ORDER.length + KIND_ORDER.indexOf(kind);
}


export function describeTableTag(report: ImpactReport, table: string): string {
  const kind = report.table_databases?.[table];

  return kind === undefined ? translate('canvas.tag.table') : translate('canvas.tag.tableOfKind', { kind: DATABASE_KIND_LABELS[kind] });
}

export function findDatabaseCardId(report: ImpactReport, table: string): string {
  return `${DATABASE_CARD_PREFIX}${findTableKind(report, table)}`;
}

function buildDatabaseCard(kind: string, members: CardRow[]): CardModel {
  return {
    id: `${DATABASE_CARD_PREFIX}${kind}`, kind: 'database', title: DATABASE_KIND_LABELS[kind as DatabaseKind] ?? UNKNOWN_DATABASE_KIND, tag: translate('canvas.tag.database'), detail: translatePlural('canvas.system.databaseDetail', members.length),
    region: 'database', members, footer: [], changed: members.some((row) => row.tone === 'write'), dimmed: false, dashed: false,
    expandable: false, expanded: false, x: 0, y: 0, height: measureCardHeight(members.length),
  };
}

export function buildDatabaseCards(report: ImpactReport): CardModel[] {
  const tableRows = buildTableRows(report);
  const rowsByKind = new Map<string, CardRow[]>();

  for (const row of tableRows) {
    const kind = findTableKind(report, row.label);

    rowsByKind.set(kind, [...(rowsByKind.get(kind) ?? []), row]);
  }

  const kinds = [...rowsByKind.keys()].sort((first, second) => measureKindRank(report, first) - measureKindRank(report, second));

  return kinds.map((kind) => buildDatabaseCard(kind, rowsByKind.get(kind) ?? []));
}

export function buildExternalCards(report: ImpactReport): CardModel[] {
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
