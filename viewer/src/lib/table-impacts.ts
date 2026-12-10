import type { TableImpact } from '../view-data/view-data';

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
