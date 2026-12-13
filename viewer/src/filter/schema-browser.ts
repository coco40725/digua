import { listTableClassUses } from '../view-data/class-uses';
import type { SchemaTable } from '../view-data/details';
import { isSameTableName } from '../view-data/schema-tables';
import { isWriteOperation } from '../view-data/table-impacts';
import type { ViewData } from '../view-data/view-data';

type SchemaForeignKey = SchemaTable['foreign_keys'][number];

export type SchemaFilter = 'all' | 'used' | 'connected' | 'isolated' | 'touched';

interface SchemaIncomingFk {
  table: string;
  columns: readonly string[];
  references: readonly string[];
}

export interface SchemaTableCaller {
  classKey: string;
  name: string;
  reads: boolean;
  writes: boolean;
}

export interface SchemaTableSummary {
  table: SchemaTable;
  name: string;
  columnCount: number;
  outgoingFks: readonly SchemaForeignKey[];
  incomingFks: readonly SchemaIncomingFk[];
  relationCount: number;
  callers: readonly SchemaTableCaller[];
  readerCount: number;
  writerCount: number;
  touched: boolean;
  writtenColumns: ReadonlySet<string>;
  readColumns: ReadonlySet<string>;
  matchedColumns: readonly string[];
}

function mapIncomingForeignKeys(tables: readonly SchemaTable[]): Map<string, SchemaIncomingFk[]> {
  const incoming = new Map<string, SchemaIncomingFk[]>();

  for (const table of tables) {
    for (const key of table.foreign_keys) {
      const target = tables.find((candidate) => isSameTableName(candidate.name, key.table))?.name ?? key.table;
      const list = incoming.get(target) ?? [];

      list.push({ table: table.name, columns: key.columns, references: key.references });
      incoming.set(target, list);
    }
  }

  return incoming;
}

function addCallerUse(callersByTable: Map<string, Map<string, SchemaTableCaller>>, tableName: string, entry: { classKey: string; name: string; isWrite: boolean }): void {
  const byClass = callersByTable.get(tableName) ?? new Map<string, SchemaTableCaller>();
  const known = byClass.get(entry.classKey) ?? { classKey: entry.classKey, name: entry.name, reads: false, writes: false };

  byClass.set(entry.classKey, {
    ...known,
    reads: known.reads || !entry.isWrite,
    writes: known.writes || entry.isWrite,
  });
  callersByTable.set(tableName, byClass);
}

function mapTableCallers(report: ViewData, tables: readonly SchemaTable[]): Map<string, SchemaTableCaller[]> {
  const callersByTable = new Map<string, Map<string, SchemaTableCaller>>();
  const findCanonical = (raw: string) => tables.find((table) => isSameTableName(table.name, raw))?.name ?? raw;

  for (const use of listTableClassUses(report)) {
    addCallerUse(callersByTable, findCanonical(use.table), { classKey: use.classKey, name: use.className, isWrite: use.isWrite });
  }

  return new Map([...callersByTable].map(([table, byClass]) => [
    table,
    [...byClass.values()].sort((left, right) => Number(right.writes) - Number(left.writes) || left.name.localeCompare(right.name)),
  ]));
}

function mapColumnTouches(report: ViewData, tables: readonly SchemaTable[]): Map<string, { written: Set<string>; read: Set<string> }> {
  const touches = new Map<string, { written: Set<string>; read: Set<string> }>();
  const findCanonical = (raw: string) => tables.find((table) => isSameTableName(table.name, raw))?.name ?? raw;

  for (const access of report.column_access ?? []) {
    const canonical = findCanonical(access.table);
    const entry = touches.get(canonical) ?? { written: new Set<string>(), read: new Set<string>() };
    const bucket = isWriteOperation(access.operation) ? entry.written : entry.read;

    access.columns.forEach((column) => bucket.add(column));
    touches.set(canonical, entry);
  }

  return touches;
}

function countDistinctRelations(outgoing: readonly SchemaForeignKey[], incoming: readonly SchemaIncomingFk[]): number {
  return new Set([...outgoing.map((key) => key.table.toLowerCase()), ...incoming.map((key) => key.table.toLowerCase())]).size;
}

function compareSummaries(left: SchemaTableSummary, right: SchemaTableSummary): number {
  return Number(right.touched) - Number(left.touched)
    || right.relationCount - left.relationCount
    || right.callers.length - left.callers.length
    || left.name.localeCompare(right.name);
}

export function buildSchemaSummaries(report: ViewData): SchemaTableSummary[] {
  const tables = report.schema ?? [];
  const incomingByTable = mapIncomingForeignKeys(tables);
  const callersByTable = mapTableCallers(report, tables);
  const touchesByTable = mapColumnTouches(report, tables);
  const touchedNames = (report.tables ?? []).map((entry) => entry.table);

  return tables.map((table): SchemaTableSummary => {
    const incomingFks = incomingByTable.get(table.name) ?? [];
    const callers = callersByTable.get(table.name) ?? [];
    const touches = touchesByTable.get(table.name);

    return {
      table,
      name: table.name,
      columnCount: table.columns.length,
      outgoingFks: table.foreign_keys,
      incomingFks,
      relationCount: countDistinctRelations(table.foreign_keys, incomingFks),
      callers,
      readerCount: callers.filter((caller) => caller.reads).length,
      writerCount: callers.filter((caller) => caller.writes).length,
      touched: touchedNames.some((name) => isSameTableName(table.name, name)),
      writtenColumns: touches?.written ?? new Set(),
      readColumns: touches?.read ?? new Set(),
      matchedColumns: [],
    };
  }).sort(compareSummaries);
}

function isSchemaFilterMatch(summary: SchemaTableSummary, filter: SchemaFilter): boolean {
  if (filter === 'used') return summary.callers.length > 0;
  if (filter === 'connected') return summary.relationCount > 0;
  if (filter === 'isolated') return summary.relationCount === 0;
  if (filter === 'touched') return summary.touched;

  return true;
}

export function filterSchemaSummaries(summaries: readonly SchemaTableSummary[], filter: SchemaFilter, query: string): SchemaTableSummary[] {
  const needle = query.trim().toLowerCase();

  return summaries.flatMap((summary) => {
    if (!isSchemaFilterMatch(summary, filter)) {
      return [];
    }

    if (needle === '') {
      return [summary];
    }

    const nameMatches = summary.name.toLowerCase().includes(needle);
    const matchedColumns = summary.table.columns.filter((column) => column.name.toLowerCase().includes(needle)).map((column) => column.name);

    return nameMatches || matchedColumns.length > 0 ? [{ ...summary, matchedColumns: nameMatches ? [] : matchedColumns }] : [];
  });
}
