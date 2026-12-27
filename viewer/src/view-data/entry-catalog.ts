import type { CatalogSectionKind } from './architecture';
import type { ArchitecturePath, CatalogEntryData, CatalogRouteData } from './raw/architecture';
import type { RawImpactPath } from './raw/impact-path';
import { readRawViewData } from './raw/relations';
import type { ViewData } from './view-data';
import { formatHopKey } from './hop-keys';
import { translate, translatePlural } from '../i18n/translate';
import type { ImpactPath } from './review-units';
import { describeEnd, describeRouteEnds, type CatalogRoute } from './route-ends';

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
const SECTION_LABELS: Record<CatalogSectionKind, string> = { page: PAGE_SECTION, api: API_SECTION, job: JOB_SECTION };
const SECTION_ORDER = [PAGE_SECTION, API_SECTION, JOB_SECTION];

function describeEntry(entry: CatalogEntryData, routes: readonly CatalogRoute[]): string {
  if (entry.kind === 'page') {
    return translatePlural('shell.entryCatalog.apiCount', routes.length);
  }

  const count = (kind: string) => routes.filter((route) => route.endKind === kind).length;
  const parts = [count('write') > 0 ? translatePlural('shell.entryCatalog.writesTables', count('write')) : '', count('read') > 0 ? translatePlural('shell.entryCatalog.readsTables', count('read')) : '', count('service') > 0 ? translatePlural('shell.entryCatalog.services', count('service')) : ''];

  return parts.filter((part) => part !== '').join(translate('shell.entryCatalog.separator')) || translate('shell.entryCatalog.noTables');
}

function toRoutePath(path: ArchitecturePath, writesEnd: boolean): RawImpactPath {
  const names = path.hops.map((hop) => hop.name);

  return { key: path.key, changeKey: '', symbolIds: path.hops.map(formatHopKey), names, label: `${names.at(-2) ?? ''} → ${names.at(-1) ?? ''}`, hops: path.hops, writesEnd };
}

function toCatalogRoute(entry: CatalogEntryData, route: CatalogRouteData): CatalogRoute {
  const ends = route.ends ?? [];
  const [end] = ends;
  const isPage = entry.kind === 'page';

  return {
    key: route.key,
    label: isPage || end === undefined ? route.label : describeEnd(end),
    summary: isPage ? describeRouteEnds(ends) : '',
    writes: route.writes,
    endKind: route.end_kind,
    paths: route.paths.map((path, index) => toRoutePath(path, ends[index]?.writes === true)),
  };
}

function toCatalogEntry(entry: CatalogEntryData): CatalogEntry {
  const routes = entry.routes.map((route) => toCatalogRoute(entry, route));

  return {
    key: entry.key, kind: entry.kind, label: entry.label, section: entry.section === undefined ? undefined : SECTION_LABELS[entry.section],
    isTest: entry.is_test, paths: routes.flatMap((route) => route.paths), routes, summary: describeEntry(entry, routes),
  };
}

export function buildEntryCatalog(report: ViewData): CatalogEntry[] {
  return (readRawViewData(report).architecture?.catalog ?? []).map(toCatalogEntry);
}

export function groupCatalogSections(entries: readonly CatalogEntry[]): CatalogSection[] {
  return SECTION_ORDER
    .map((label) => ({ label, entries: entries.filter((entry) => entry.section === label) }))
    .filter((section) => section.entries.length > 0);
}
