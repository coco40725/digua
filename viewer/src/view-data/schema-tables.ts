import type { SchemaTable } from './details';

const stripSchema = (table: string) => table.slice(table.lastIndexOf('.') + 1);

export function isSameTableName(left: string, right: string): boolean {
  const isOneUnqualified = !left.includes('.') || !right.includes('.');

  return left.toLowerCase() === right.toLowerCase() || (isOneUnqualified && stripSchema(left).toLowerCase() === stripSchema(right).toLowerCase());
}

export function findSchemaTable(tables: readonly SchemaTable[] | undefined, name: string): SchemaTable | undefined {
  const exact = tables?.find((table) => table.name === name);
  const matching = exact ? [] : (tables ?? []).filter((table) => isSameTableName(table.name, name));

  return exact ?? (matching.length === 1 ? matching[0] : undefined);
}

export function findTableEntry<T>(entries: ReadonlyMap<string, T>, name: string): T | undefined {
  const matching = [...entries].filter(([key]) => isSameTableName(key, name));

  return entries.get(name) ?? (matching.length === 1 ? matching[0]?.[1] : undefined);
}
