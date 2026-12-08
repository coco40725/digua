import { describe, expect, it } from 'vitest';
import { listEdgeTables } from './edge-tables';
import type { GraphEdge } from './report-model';

const DB_SET = 'cs:Shop:P:Shop.Data.ShopDbContext.Orders';
const edge = (from: string, to: string, kind: GraphEdge['kind']): GraphEdge => ({ from, to, kind });

describe('listEdgeTables', () => {
  it('直接寫 SQL 的讀寫照邊的種類', () => {
    expect(listEdgeTables([edge('cs:Repo.Save', 'table:orders', 'writes'), edge('cs:Repo.Load', 'table:items', 'reads')])).toEqual([
      { table: 'orders', operations: ['UPDATE'] },
      { table: 'items', operations: ['SELECT'] },
    ]);
  });

  it('經過 DbSet 的表，有人寫那個 DbSet 就算寫入', () => {
    expect(listEdgeTables([edge('cs:Repo.Save', DB_SET, 'writes'), edge(DB_SET, 'table:orders', 'maps')])).toEqual([{ table: 'orders', operations: ['UPDATE'] }]);
  });

  it('經過 DbSet 的表，只有人讀就是讀取', () => {
    expect(listEdgeTables([edge('cs:Repo.Load', DB_SET, 'reads'), edge(DB_SET, 'table:orders', 'maps')])).toEqual([{ table: 'orders', operations: ['SELECT'] }]);
  });
});
