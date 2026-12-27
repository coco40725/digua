import { translate, translatePlural } from '../i18n/translate';
import { formatHandle, measureCardHeight, type CanvasModel, type CardModel, type CardRow, type EdgeModel, type RelationEnd, type RowTone } from '../view-data/card-model';
import { placeColumns } from './column-stack';
import { formatTrunkKey } from '../filter/relation-hover';
import { routeRelationLanes, LANE_MARGIN, LANE_SPACING } from './relation-lanes';
import type { SchemaSourceKind, SchemaTable } from '../view-data/details';
import type { ViewData } from '../view-data/view-data';
import { isWriteOperation } from '../view-data/table-impacts';
import { findTableEntry } from '../view-data/schema-tables';

type ForeignKey = SchemaTable['foreign_keys'][number];

interface Relation {
  child: SchemaTable;
  key: ForeignKey;
}

export interface ColumnUse {
  written: Set<string>;
  read: Set<string>;
  operations: Set<string>;
}

const RELATION_COLUMN_GAP = 200;
const COLUMN_PADDING = 24;
const TRUNK_SPACING = 18;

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

function isSameColumnSet(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((column) => right.includes(column));
}

function isUniqueKey(table: SchemaTable, columns: readonly string[]): boolean {
  const primaryKey = table.columns.filter((column) => column.primary_key === true).map((column) => column.name);

  return isSameColumnSet(primaryKey, columns) || table.indexes.some((index) => index.unique && isSameColumnSet(index.columns, columns));
}

function describeRelationEnds(table: SchemaTable, key: ForeignKey): { source: RelationEnd; target: RelationEnd } {
  const isOptional = table.columns.some((column) => key.columns.includes(column.name) && column.nullable);

  return { source: isOptional ? 'zero-or-one' : 'one', target: isUniqueKey(table, key.columns) ? 'zero-or-one' : 'zero-or-many' };
}

function listRelations(tables: readonly SchemaTable[], focus: SchemaTable): Relation[] {
  const outgoing = focus.foreign_keys.map((key) => ({ child: focus, key }));
  const incoming = tables.filter((table) => table.name !== focus.name).flatMap((table) => table.foreign_keys.filter((key) => key.table === focus.name).map((key) => ({ child: table, key })));

  return [...outgoing, ...incoming].filter((relation) => tables.some((table) => table.name === relation.key.table));
}

function formatKeyRowId(table: string, columns: readonly string[]): string {
  return columns.length > 1 ? `key:${table}.${columns.join('+')}` : `col:${table}.${columns[0] ?? ''}`;
}

function formatChildRowId({ child, key }: Relation): string {
  const rowId = formatKeyRowId(child.name, key.columns);

  return key.columns.length > 1 ? `${rowId}>${key.table}.${key.references.join('+')}` : rowId;
}

function buildRelationEdge(relation: Relation): EdgeModel {
  const { child, key } = relation;

  return {
    id: `${child.name}:${key.columns.join(',')}>${key.table}.${key.references.join(',')}`,
    source: `table:${key.table}`,
    target: `table:${child.name}`,
    sourceHandle: formatHandle('out', formatKeyRowId(key.table, key.references)),
    targetHandle: formatHandle('in', formatChildRowId(relation)),
    kind: 'relation', focused: false, dimmed: false, indirect: false, affected: true, shape: 'step', ends: describeRelationEnds(child, key),
  };
}

function splitSharedSources(edges: readonly EdgeModel[]): EdgeModel[] {
  const valuesByHandle = new Map<string, Set<RelationEnd>>();
  const lastByTrunk = new Map<string, string>();

  for (const edge of edges) {
    const end = edge.ends?.source ?? 'one';

    valuesByHandle.set(edge.sourceHandle, new Set([...(valuesByHandle.get(edge.sourceHandle) ?? []), end]));
    lastByTrunk.set(formatTrunkKey(edge), edge.id);
  }

  return edges.map((edge) => {
    const ends = edge.ends ?? { source: 'one', target: 'zero-or-many' };
    const values = [...(valuesByHandle.get(edge.sourceHandle) ?? [])];
    const sourceShift = (values.indexOf(ends.source) - (values.length - 1) / 2) * TRUNK_SPACING;

    return { ...edge, ends: { ...ends, sourceShift, sourceLabelled: lastByTrunk.get(formatTrunkKey(edge)) === edge.id } };
  });
}

function buildCompositeRows(table: SchemaTable, relations: readonly Relation[]): CardRow[] {
  const composites = relations.flatMap((relation): CardRow[] => {
    const { child, key } = relation;
    const base = { tone: 'plain' as const, dimmed: false };
    const outgoing = child.name === table.name && key.columns.length > 1 ? [{ ...base, id: formatChildRowId(relation), label: key.columns.join(' + '), note: translate('canvas.schema.compositeForeignKey', { table: key.table }) }] : [];
    const incoming = key.table === table.name && key.references.length > 1 ? [{ ...base, id: formatKeyRowId(table.name, key.references), label: key.references.join(' + '), note: translate('canvas.schema.compositeKey') }] : [];

    return [...outgoing, ...incoming];
  });

  return [...new Map(composites.map((row) => [row.id, row])).values()];
}

function buildRelationCard(table: SchemaTable, use: ColumnUse | undefined, relations: readonly Relation[]): CardModel {
  const singleKeys = { ...table, foreign_keys: table.foreign_keys.filter((key) => key.columns.length === 1) };
  const card = buildTableCard(singleKeys, use, false);
  const members = [...card.members, ...buildCompositeRows(table, relations)];

  return { ...card, members, height: measureCardHeight(members.length, card.footer.length) };
}

function listRelationColumns(table: SchemaTable, relations: readonly Relation[]): Set<string> {
  const keys = relations.flatMap(({ child, key }) => [...(child.name === table.name ? key.columns : []), ...(key.table === table.name ? key.references : [])]);
  const primaryKey = table.columns.filter((column) => column.primary_key === true).map((column) => column.name);

  return new Set([...primaryKey, ...keys]);
}

function listOwnRowColumns(table: SchemaTable, relations: readonly Relation[]): Set<string> {
  const single = relations.filter(({ key }) => key.columns.length === 1);

  return listRelationColumns(table, single);
}

function buildNeighborCard(table: SchemaTable, use: ColumnUse | undefined, relations: readonly Relation[]): CardModel {
  const card = buildRelationCard(table, use, relations);
  const shown = listOwnRowColumns(table, relations);
  const columnIds = new Set(table.columns.filter((column) => !shown.has(column.name)).map((column) => formatKeyRowId(table.name, [column.name])));
  const members = card.members.filter((row) => !columnIds.has(row.id));
  const related = listRelationColumns(table, relations);
  const hidden = table.columns.filter((column) => !related.has(column.name)).length;
  const footer = hidden === 0 ? [] : [translatePlural('canvas.schema.otherColumns', hidden)];

  return { ...card, members, footer, height: measureCardHeight(members.length, footer.length) };
}

function sortByName(tables: Iterable<SchemaTable>): SchemaTable[] {
  return [...tables].sort((left, right) => left.name.localeCompare(right.name));
}

export function buildSchemaCanvas(report: ViewData, focusTable: string | undefined): CanvasModel {
  const tables = report.schema ?? [];
  const focus = tables.find((table) => table.name === focusTable);

  if (focus === undefined) {
    return { cards: [], edges: [], regions: [] };
  }

  const relations = listRelations(tables, focus);
  const byName = new Map(tables.map((table) => [table.name, table]));
  const parents = sortByName(new Set(relations.filter(({ child }) => child.name === focus.name).map(({ key }) => byName.get(key.table)).filter((table): table is SchemaTable => table !== undefined && table.name !== focus.name)));
  const children = sortByName(new Set(relations.map(({ child }) => child).filter((table) => table.name !== focus.name && !parents.includes(table))));
  const uses = collectColumnUses(report);
  const buildNeighbor = (table: SchemaTable) => buildNeighborCard(table, findTableEntry(uses, table.name), relations);
  const columns = [parents.map(buildNeighbor), [buildRelationCard(focus, findTableEntry(uses, focus.name), relations)], children.map(buildNeighbor)].filter((column) => column.length > 0);
  const laneCount = relations.filter(({ child }) => child.name === focus.name).length;
  const placements = placeColumns(columns, 'database', Math.max(RELATION_COLUMN_GAP, LANE_MARGIN * 2 + laneCount * LANE_SPACING - COLUMN_PADDING * 2));
  const cards = placements.flatMap((placement) => placement.cards);

  return { cards, edges: routeRelationLanes(cards, splitSharedSources(relations.map(buildRelationEdge))), regions: [] };
}
