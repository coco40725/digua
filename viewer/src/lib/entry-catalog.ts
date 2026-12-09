import { mapSystemClasses } from './entry-walk';
import type { ImpactReport, SystemEntrypoint } from './report-model';
import type { ImpactPath } from './review-units';
import { listCatalogRoutes, type CatalogRoute } from './route-ends';
import { isTestLocation } from './test-locations';

export interface CatalogEntry {
  key: string;
  kind: string;
  label: string;
  section: string | undefined;
  isTest: boolean;
  paths: ImpactPath[];
  routes: CatalogRoute[];
  summary: string;
}

export interface CatalogSection {
  label: string;
  entries: CatalogEntry[];
}

const SECTION_LABELS: Partial<Record<string, string>> = { page: '頁面', http: 'API', grpc: 'API', job: '排程', main: '排程' };
const SECTION_ORDER = ['頁面', 'API', '排程'];
const GRAPHQL_ROOT = /^(?:Query|Mutation|Subscription)\./;

function findSection(entry: SystemEntrypoint): string | undefined {
  if (entry.kind === 'graphql') {
    return GRAPHQL_ROOT.test(entry.label) ? 'API' : undefined;
  }

  return SECTION_LABELS[entry.kind];
}

interface WalkedContext {
  apiLabels: ReadonlyMap<string, string>;
  classPaths: ReadonlyMap<string, string>;
}

function describeEntry(entry: SystemEntrypoint, routes: readonly CatalogRoute[]): string {
  if (entry.kind === 'page') {
    return `${routes.length} 支 API`;
  }

  const count = (kind: string) => routes.filter((route) => route.endKind === kind).length;
  const parts = [count('write') > 0 ? `寫入 ${count('write')} 張表` : '', count('read') > 0 ? `讀 ${count('read')} 張表` : '', count('service') > 0 ? `${count('service')} 個外部服務` : ''];

  return parts.filter((part) => part !== '').join('，') || '沒碰到資料表';
}

function buildCatalogEntry(entry: SystemEntrypoint, report: ImpactReport, context: WalkedContext): CatalogEntry {
  const routes = report.system_map ? listCatalogRoutes(report.system_map, entry, context.apiLabels) : [];
  const classPath = context.classPaths.get(entry.class);

  return {
    key: `${entry.kind}:${entry.label}`, kind: entry.kind, label: entry.label, section: findSection(entry),
    isTest: entry.kind === 'page' && isTestLocation(classPath), paths: routes.flatMap((route) => route.paths), routes, summary: describeEntry(entry, routes),
  };
}

function compareEntries(left: CatalogEntry, right: CatalogEntry): number {
  return Number(left.isTest) - Number(right.isTest) || left.label.localeCompare(right.label);
}

export function buildEntryCatalog(report: ImpactReport): CatalogEntry[] {
  const declared = report.system_map?.entrypoints ?? [];
  const apiLabels = new Map(declared.filter((entry) => findSection(entry) === 'API').map((entry) => [`class:${entry.class}#${entry.member}`, entry.label]));
  const classPaths = new Map([...mapSystemClasses(report.system_map)].map(([key, cls]) => [key, cls.path]));

  return declared.map((entry) => buildCatalogEntry(entry, report, { apiLabels, classPaths })).sort(compareEntries);
}

export function groupCatalogSections(entries: readonly CatalogEntry[]): CatalogSection[] {
  return SECTION_ORDER
    .map((label) => ({ label, entries: entries.filter((entry) => entry.section === label) }))
    .filter((section) => section.entries.length > 0);
}
