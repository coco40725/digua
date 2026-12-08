import type { GraphEdge, TableImpact } from './report-model';

const TABLE_PREFIX = 'table:';

export function listEdgeTables(edges: readonly GraphEdge[]): TableImpact[] {
  const writtenTargets = new Set(edges.filter((edge) => edge.kind === 'writes').map((edge) => edge.to));

  return edges
    .filter((edge) => edge.to.startsWith(TABLE_PREFIX))
    .map((edge) => {
      const isWrite = edge.kind === 'writes' || (edge.kind === 'maps' && writtenTargets.has(edge.from));

      return { table: edge.to.slice(TABLE_PREFIX.length), operations: [isWrite ? 'UPDATE' : 'SELECT'] };
    });
}
