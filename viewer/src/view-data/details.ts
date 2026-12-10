export type SchemaSourceKind = 'dump' | 'migration' | 'ef-core' | 'entity-attribute' | 'sql-only';

export interface SchemaColumn {
  name: string;
  type: string;
  nullable: boolean;
  primary_key?: boolean;
}

export interface SchemaIndex {
  name: string;
  columns: string[];
  unique: boolean;
}

export interface SchemaForeignKey {
  columns: string[];
  table: string;
  references: string[];
}

export interface SchemaTable {
  name: string;
  source: SchemaSourceKind;
  source_path: string;
  columns: SchemaColumn[];
  indexes: SchemaIndex[];
  foreign_keys: SchemaForeignKey[];
}

export interface ColumnAccess {
  from: string;
  table: string;
  operation: string;
  columns: string[];
  sql: string;
}

export type ExternalKind = 'http' | 'grpc' | 'storage' | 'cache' | 'queue' | 'search';

export interface ExternalCall {
  from: string;
  service: string;
  kind: ExternalKind;
  target: string;
  heuristic: boolean;
}

export interface DocParam {
  name: string;
  type: string;
  description: string;
}

export interface SymbolDoc {
  summary?: string;
  signature?: string;
  params?: DocParam[];
  returns?: { type: string; description: string };
}

export type DatabaseKind = 'mysql' | 'postgresql' | 'sql-server' | 'sqlite' | 'oracle';
