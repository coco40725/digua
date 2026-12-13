import type { SchemaTableSummary } from './schema-browser';

export interface SchemaSubgroup {
  key: string;
  label: string;
  isOther?: boolean;
  tables: readonly SchemaTableSummary[];
}

export interface SchemaHierarchyGroup {
  key: string;
  label: string;
  isOther?: boolean;
  total: number;
  subgroups: readonly SchemaSubgroup[];
  tables: readonly SchemaTableSummary[];
}

const SUBGROUP_THRESHOLD = 12;
const MIN_PREFIX_GROUP = 2;

function readTableNamespace(entry: SchemaTableSummary): string | undefined {
  const dot = entry.name.indexOf('.');

  return dot > 0 ? entry.name.slice(0, dot) : undefined;
}

function readSourceBucket(entry: SchemaTableSummary): string | undefined {
  const path = entry.table.source_path;

  if (!path) return undefined;

  const file = path.split(/[\\/]/).at(-1) ?? '';
  const stem = file.replace(/\.[^.]+$/, '');

  return stem === '' ? undefined : stem;
}

function stripNamespace(tableName: string): string {
  const dot = tableName.indexOf('.');

  return dot > 0 ? tableName.slice(dot + 1) : tableName;
}

function readTablePrefix(tableName: string): string | undefined {
  const bare = stripNamespace(tableName);
  const underscore = bare.indexOf('_');

  if (underscore >= 2) {
    return bare.slice(0, underscore).toLowerCase();
  }

  const pascal = /^[A-Z][a-z0-9]+(?=[A-Z])/.exec(bare)?.[0];

  return pascal !== undefined && pascal.length >= 2 ? pascal.toLowerCase() : undefined;
}

function collectPrefixBuckets(entries: readonly SchemaTableSummary[]): { byPrefix: Map<string, SchemaTableSummary[]>; singletons: SchemaTableSummary[] } {
  const byPrefix = new Map<string, SchemaTableSummary[]>();
  const singletons: SchemaTableSummary[] = [];

  for (const entry of entries) {
    const prefix = readTablePrefix(entry.name);

    if (prefix === undefined) {
      singletons.push(entry);
    } else {
      const bucket = byPrefix.get(prefix) ?? [];

      bucket.push(entry);
      byPrefix.set(prefix, bucket);
    }
  }

  return { byPrefix, singletons };
}

function groupByPrefix(entries: readonly SchemaTableSummary[], parentKey: string): SchemaSubgroup[] {
  const { byPrefix, singletons } = collectPrefixBuckets(entries);
  const groups: SchemaSubgroup[] = [];

  for (const [prefix, bucket] of byPrefix) {
    if (bucket.length >= MIN_PREFIX_GROUP) {
      groups.push({ key: `${parentKey}:prefix:${prefix}`, label: prefix, tables: bucket });
    } else {
      singletons.push(...bucket);
    }
  }

  groups.sort((left, right) => right.tables.length - left.tables.length || left.label.localeCompare(right.label));

  if (singletons.length > 0) {
    groups.push({ key: `${parentKey}:other`, label: '', isOther: true, tables: singletons });
  }

  return groups;
}

function resolvePrimaryBucket(entries: readonly SchemaTableSummary[]): Map<string, SchemaTableSummary[]> | undefined {
  const namespaces = new Set(entries.map(readTableNamespace).filter((name): name is string => name !== undefined));

  if (namespaces.size >= 2) {
    return collectBuckets(entries, (entry) => readTableNamespace(entry) ?? '');
  }

  const sources = new Set(entries.map(readSourceBucket).filter((name): name is string => name !== undefined));

  return sources.size >= 2 ? collectBuckets(entries, (entry) => readSourceBucket(entry) ?? '') : undefined;
}

function collectBuckets(entries: readonly SchemaTableSummary[], readKey: (entry: SchemaTableSummary) => string): Map<string, SchemaTableSummary[]> {
  const buckets = new Map<string, SchemaTableSummary[]>();

  for (const entry of entries) {
    const key = readKey(entry);
    const list = buckets.get(key) ?? [];

    list.push(entry);
    buckets.set(key, list);
  }

  return buckets;
}

function buildBucketGroup(label: string, entries: readonly SchemaTableSummary[]): SchemaHierarchyGroup {
  const isOther = label === '';
  const key = isOther ? 'bucket:other' : `bucket:${label}`;

  if (entries.length > SUBGROUP_THRESHOLD) {
    const subgroups = groupByPrefix(entries, key);

    if (subgroups.length > 1) {
      return { key, label, isOther, total: entries.length, subgroups, tables: [] };
    }
  }

  return { key, label, isOther, total: entries.length, subgroups: [], tables: entries };
}

export function buildSchemaHierarchy(entries: readonly SchemaTableSummary[]): SchemaHierarchyGroup[] {
  if (entries.length === 0) return [];

  const primary = resolvePrimaryBucket(entries);

  if (primary !== undefined) {
    return [...primary.entries()]
      .map(([label, bucket]) => buildBucketGroup(label, bucket))
      .sort((left, right) => Number(left.isOther === true) - Number(right.isOther === true) || right.total - left.total || left.label.localeCompare(right.label));
  }

  if (entries.length > SUBGROUP_THRESHOLD) {
    const prefixed = groupByPrefix(entries, 'root');

    if (prefixed.length > 1) {
      return prefixed.map((sub) => ({ key: sub.key, label: sub.label, isOther: sub.isOther, total: sub.tables.length, subgroups: [], tables: sub.tables }));
    }
  }

  return [{ key: 'root:all', label: '', isOther: true, total: entries.length, subgroups: [], tables: entries }];
}
