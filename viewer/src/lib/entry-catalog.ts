import { mapSystemClasses } from './entry-walk';
import { translate, translatePlural } from './i18n/translate';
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

const PAGE_SECTION = translate('shell.entryCatalog.sectionPages');
const API_SECTION = translate('shell.entryCatalog.sectionApis');
const JOB_SECTION = translate('shell.entryCatalog.sectionJobs');
const SECTION_LABELS: Partial<Record<string, string>> = { page: PAGE_SECTION, http: API_SECTION, grpc: API_SECTION, job: JOB_SECTION, main: JOB_SECTION };
const SECTION_ORDER = [PAGE_SECTION, API_SECTION, JOB_SECTION];
const GRAPHQL_ROOT = /^(?:Query|Mutation|Subscription)\./;

function findSection(entry: SystemEntrypoint): string | undefined {
  if (entry.kind === 'graphql') {
    return GRAPHQL_ROOT.test(entry.label) ? API_SECTION : undefined;
  }

  return SECTION_LABELS[entry.kind];
}

interface WalkedContext {
  apiLabels: ReadonlyMap<string, string>;
  classPaths: ReadonlyMap<string, string>;
}

function describeEntry(entry: SystemEntrypoint, routes: readonly CatalogRoute[]): string {
  if (entry.kind === 'page') {
    return translatePlural('shell.entryCatalog.apiCount', routes.length);
  }

  const count = (kind: string) => routes.filter((route) => route.endKind === kind).length;
  const parts = [count('write') > 0 ? translatePlural('shell.entryCatalog.writesTables', count('write')) : '', count('read') > 0 ? translatePlural('shell.entryCatalog.readsTables', count('read')) : '', count('service') > 0 ? translatePlural('shell.entryCatalog.services', count('service')) : ''];

  return parts.filter((part) => part !== '').join(translate('shell.entryCatalog.separator')) || translate('shell.entryCatalog.noTables');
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
  const apiLabels = new Map(declared.filter((entry) => findSection(entry) === API_SECTION).map((entry) => [`class:${entry.class}#${entry.member}`, entry.label]));
  const classPaths = new Map([...mapSystemClasses(report.system_map)].map(([key, cls]) => [key, cls.path]));

  return declared.map((entry) => buildCatalogEntry(entry, report, { apiLabels, classPaths })).sort(compareEntries);
}

export function groupCatalogSections(entries: readonly CatalogEntry[]): CatalogSection[] {
  return SECTION_ORDER
    .map((label) => ({ label, entries: entries.filter((entry) => entry.section === label) }))
    .filter((section) => section.entries.length > 0);
}
