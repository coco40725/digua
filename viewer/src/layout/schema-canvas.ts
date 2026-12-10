import { translate } from '../i18n/translate';
import { formatHandle, measureCardHeight, type CanvasModel, type CardModel, type CardRow, type EdgeModel, type RowTone } from '../view-data/card-model';
import { placeColumns } from './column-stack';
import type { SchemaSourceKind, SchemaTable } from '../view-data/details';
import type { ViewData } from '../view-data/view-data';
import { isWriteOperation } from '../view-data/table-impacts';
import { findTableEntry } from '../view-data/schema-tables';

export interface ColumnUse {
  written: Set<string>;
  read: Set<string>;
  operations: Set<string>;
}

const SOURCE_LABELS: Record<SchemaSourceKind, string> = { dump: 'schema dump', migration: 'migration', 'ef-core': 'EF Core', 'entity-attribute': '[Table]', 'sql-only': 'SQL only' };

export function collectColumnUses(report: ViewData): Map<string, ColumnUse> {
  const uses = new Map<string, ColumnUse>();
  const findUse = (table: string) => uses.get(table) ?? { written: new Set<string>(), read: new Set<string>(), operations: new Set<string>() };

  for (const table of report.tables ?? []) {
    const use = findUse(table.table);

    table.operations.forEach((operation) => use.operations.add(operation));
    uses.set(table.table, use);
  }

  for (const access of report.column_access ?? []) {
    const use = findUse(access.table);

    access.columns.forEach((column) => (isWriteOperation(access.operation) ? use.written : use.read).add(column));
    use.operations.add(access.operation);
    uses.set(access.table, use);
  }

  return uses;
}

function describeColumn(table: SchemaTable, column: SchemaTable['columns'][number]): string {
  const reference = table.foreign_keys.find((key) => key.columns.includes(column.name));

  return [column.type, column.primary_key ? translate('canvas.schema.primaryKey') : '', reference ? `→ ${reference.table}` : ''].filter(Boolean).join(' · ');
}

function toColumnTone(use: ColumnUse | undefined, column: string): RowTone {
  if (use?.written.has(column)) {
    return 'write';
  }

  return use?.read.has(column) ? 'read' : 'plain';
}

function buildColumnRows(table: SchemaTable, use: ColumnUse | undefined): CardRow[] {
  return table.columns.map((column) => ({
    id: `col:${table.name}.${column.name}`,
    label: column.name,
    note: describeColumn(table, column),
    tone: toColumnTone(use, column.name),
    dimmed: false,
  }));
}

export function buildTableCard(table: SchemaTable, use: ColumnUse | undefined, dimmed: boolean): CardModel {
  const members = buildColumnRows(table, use);
  const footer = table.indexes.map((index) => translate(index.unique ? 'canvas.schema.uniqueIndex' : 'canvas.schema.index', { name: index.name, columns: index.columns.join(', ') }));

  return {
    id: `table:${table.name}`, kind: 'table', title: table.name, tag: translate('canvas.tag.table'), detail: translate('canvas.schema.source', { source: SOURCE_LABELS[table.source] }),
    region: 'database', members, footer, changed: (use?.written.size ?? 0) > 0 || [...(use?.operations ?? [])].some(isWriteOperation),
    dimmed, dashed: false, expandable: false, expanded: false, x: 0, y: 0, height: measureCardHeight(members.length, footer.length),
  };
}

function measureDepths(tables: readonly SchemaTable[]): Map<string, number> {
  const byName = new Map(tables.map((table) => [table.name, table]));
  const depths = new Map<string, number>();
  const measure = (name: string, seen: ReadonlySet<string>): number => {
    const known = depths.get(name);
    const parents = (byName.get(name)?.foreign_keys ?? []).map((key) => key.table).filter((parent) => byName.has(parent) && !seen.has(parent));
    const depth = known ?? (parents.length === 0 ? 0 : 1 + Math.max(...parents.map((parent) => measure(parent, new Set([...seen, name])))));

    depths.set(name, depth);

    return depth;
  };

  tables.forEach((table) => measure(table.name, new Set()));

  return depths;
}

function pushParentsRight(tables: readonly SchemaTable[], depths: Map<string, number>): void {
  const byDepth = [...tables].sort((left, right) => (depths.get(right.name) ?? 0) - (depths.get(left.name) ?? 0));

  for (const table of byDepth) {
    const childDepths = tables.filter((child) => child.foreign_keys.some((key) => key.table === table.name)).map((child) => depths.get(child.name) ?? 0);

    if (childDepths.length > 0) {
      depths.set(table.name, Math.min(...childDepths) - 1);
    }
  }
}

function sortColumnByNeighbors(column: readonly SchemaTable[], previousOrder: ReadonlyMap<string, number>): SchemaTable[] {
  const measureWeight = (table: SchemaTable) => {
    const parents = table.foreign_keys.map((key) => previousOrder.get(key.table)).filter((order): order is number => order !== undefined);

    return parents.length === 0 ? Number.MAX_SAFE_INTEGER : parents.reduce((sum, order) => sum + order, 0) / parents.length;
  };

  return [...column].sort((left, right) => measureWeight(left) - measureWeight(right) || left.name.localeCompare(right.name));
}

function groupColumns(tables: readonly SchemaTable[]): SchemaTable[][] {
  const depths = measureDepths(tables);

  pushParentsRight(tables, depths);

  const columnCount = Math.max(0, ...depths.values()) + 1;
  const columns: SchemaTable[][] = [];
  const order = new Map<string, number>();

  for (let depth = 0; depth < columnCount; depth += 1) {
    const column = sortColumnByNeighbors(tables.filter((table) => depths.get(table.name) === depth), order);

    column.forEach((table, index) => order.set(table.name, index));
    columns.push(column);
  }

  return columns;
}

function findNeighborNames(tables: readonly SchemaTable[], focus: string): Set<string> {
  const focused = tables.find((table) => table.name === focus);
  const parents = focused?.foreign_keys.map((key) => key.table) ?? [];
  const children = tables.filter((table) => table.foreign_keys.some((key) => key.table === focus)).map((table) => table.name);

  return new Set([focus, ...parents, ...children]);
}

function buildForeignKeyEdges(tables: readonly SchemaTable[]): EdgeModel[] {
  const shown = new Set(tables.map((table) => table.name));

  return tables.flatMap((table) => table.foreign_keys.filter((key) => shown.has(key.table)).map((key) => ({
    id: `${table.name}:${key.columns.join(',')}>${key.table}`,
    source: `table:${key.table}`,
    target: `table:${table.name}`,
    sourceHandle: formatHandle('out', `col:${key.table}.${key.references[0] ?? ''}`),
    targetHandle: formatHandle('in', `col:${table.name}.${key.columns[0] ?? ''}`),
    kind: 'foreign-key', focused: false, dimmed: false, indirect: false, shape: 'step' as const,
  })));
}

export function buildSchemaCanvas(report: ViewData, focusTable?: string): CanvasModel {
  const allTables = report.schema ?? [];
  const tables = focusTable === undefined ? allTables : allTables.filter((table) => findNeighborNames(allTables, focusTable).has(table.name));
  const uses = collectColumnUses(report);
  const columns = groupColumns(tables).map((column) => column.map((table) => buildTableCard(table, findTableEntry(uses, table.name), focusTable === undefined ? !findTableEntry(uses, table.name) : table.name !== focusTable)));
  const placements = placeColumns(columns, 'database');

  return { cards: placements.flatMap((placement) => placement.cards), edges: buildForeignKeyEdges(tables), regions: [] };
}
