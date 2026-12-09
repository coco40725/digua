import { formatHopKey, mapSystemClasses, walkEntrypoint } from './entry-walk';
import { groupEntriesByEnd, type PathEnd, type PathGroup } from './path-groups';
import type { ImpactReport, SystemEntrypoint } from './report-model';
import type { ImpactPath } from './review-units';
import { isTestLocation } from './test-locations';

export interface CatalogEntry {
  key: string;
  kind: string;
  label: string;
  section: string | undefined;
  isTest: boolean;
  paths: ImpactPath[];
  hiddenCount: number;
  groups: PathGroup[];
}

export interface CatalogSection {
  label: string;
  entries: CatalogEntry[];
}

const SECTION_LABELS: Partial<Record<string, string>> = { page: '頁面', http: 'API', grpc: 'API' };
const SECTION_ORDER = ['頁面', 'API'];
const GRAPHQL_ROOT = /^(?:Query|Mutation|Subscription)\./;

function findSection(entry: SystemEntrypoint): string | undefined {
  if (entry.kind === 'graphql') {
    return GRAPHQL_ROOT.test(entry.label) ? 'API' : undefined;
  }

  return SECTION_LABELS[entry.kind];
}
const FRONTEND_ONLY = '只在前端';

interface WalkedContext {
  entryLabels: ReadonlyMap<string, string>;
  classPaths: ReadonlyMap<string, string>;
}

function describeWalkedGroup(entry: SystemEntrypoint, path: ImpactPath, entryLabels: ReadonlyMap<string, string>): string {
  const hops = path.hops ?? [];

  if (entry.kind === 'page') {
    const request = hops.find((hop) => hop.kind === 'requests');

    return request === undefined ? FRONTEND_ONLY : (entryLabels.get(formatHopKey(request)) ?? request.name);
  }

  const leaf = hops.at(-1)?.target ?? '';

  if (leaf.startsWith('table:')) {
    return '資料表';
  }

  return leaf.startsWith('external:') ? '外部服務' : '方法';
}

function readWalkedEnd(path: ImpactPath, classPaths: ReadonlyMap<string, string>): PathEnd {
  const target = path.hops?.at(-1)?.target ?? path.changeKey;

  return { file: classPaths.get(target.replace(/^class:/, '')) ?? target.replace(/^(table|external):/, ''), symbol: target };
}

function groupWalkedPaths(entry: SystemEntrypoint, paths: readonly ImpactPath[], context: WalkedContext): PathGroup[] {
  const groups = new Map<string, PathGroup>();

  paths.forEach((path, index) => {
    const label = describeWalkedGroup(entry, path, context.entryLabels);
    const group = groups.get(label) ?? { key: `${entry.id}|${label}`, label, entries: [], clusters: [] };

    group.entries.push({ path, number: index + 1, label: path.label });
    groups.set(label, group);
  });

  return [...groups.values()].map((group) => ({ ...group, clusters: groupEntriesByEnd(group.key, group.entries, (path) => readWalkedEnd(path, context.classPaths)) }));
}

function buildCatalogEntry(entry: SystemEntrypoint, report: ImpactReport, context: WalkedContext): CatalogEntry {
  const walked = report.system_map ? walkEntrypoint(report.system_map, entry) : { paths: [], total: 0 };
  const classPath = mapSystemClasses(report.system_map).get(entry.class)?.path;

  return {
    key: `${entry.kind}:${entry.label}`, kind: entry.kind, label: entry.label, section: findSection(entry),
    isTest: entry.kind === 'page' && isTestLocation(classPath), paths: walked.paths, hiddenCount: walked.total - walked.paths.length,
    groups: groupWalkedPaths(entry, walked.paths, context),
  };
}

function compareEntries(left: CatalogEntry, right: CatalogEntry): number {
  return Number(left.isTest) - Number(right.isTest) || left.label.localeCompare(right.label);
}

export function buildEntryCatalog(report: ImpactReport): CatalogEntry[] {
  const declared = report.system_map?.entrypoints ?? [];
  const entryLabels = new Map(declared.map((entry) => [`class:${entry.class}#${entry.member}`, entry.label]));
  const classPaths = new Map([...mapSystemClasses(report.system_map)].map(([key, cls]) => [key, cls.path]));

  return declared.map((entry) => buildCatalogEntry(entry, report, { entryLabels, classPaths })).sort(compareEntries);
}

export function groupCatalogSections(entries: readonly CatalogEntry[]): CatalogSection[] {
  return SECTION_ORDER
    .map((label) => ({ label, entries: entries.filter((entry) => entry.section === label) }))
    .filter((section) => section.entries.length > 0);
}
