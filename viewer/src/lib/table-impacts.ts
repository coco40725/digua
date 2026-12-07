import type { TableImpact } from './report-model';

const WRITE_OPERATIONS = new Set(['INSERT', 'UPDATE', 'DELETE', 'MERGE', 'TRUNCATE']);
const OPERATION_ORDER = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'MERGE', 'TRUNCATE'];

export function isWriteOperation(operation: string): boolean {
  return WRITE_OPERATIONS.has(operation);
}

export function isWrittenTable(table: TableImpact): boolean {
  return table.operations.some(isWriteOperation);
}

export function sortOperations(operations: Iterable<string>): string[] {
  const measureRank = (operation: string) => {
    const index = OPERATION_ORDER.indexOf(operation);

    return index < 0 ? OPERATION_ORDER.length : index;
  };

  return [...new Set(operations)].sort((left, right) => measureRank(left) - measureRank(right) || left.localeCompare(right));
}

export function mergeTables(tables: readonly TableImpact[]): TableImpact[] {
  const operationsByTable = new Map<string, string[]>();

  for (const table of tables) {
    operationsByTable.set(table.table, [...(operationsByTable.get(table.table) ?? []), ...table.operations]);
  }

  return [...operationsByTable.entries()]
    .map(([table, operations]) => ({ table, operations: sortOperations(operations) }))
    .sort((left, right) => Number(isWrittenTable(right)) - Number(isWrittenTable(left)) || left.table.localeCompare(right.table));
}
