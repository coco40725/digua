import { translate, translatePlural } from '../i18n/translate';
import { parseRerunJob, type RerunJob } from './freshness';
import { stripRemote, type ProjectEntry } from './start-page';

export interface ReportSummary {
  frontendProjects: number;
  backendProjects: number;
  tables: number;
  services: number;
  entrypoints: number;
  added: number;
  modified: number;
  removed: number;
}

export interface SavedReport {
  label: string;
  title: string;
  architectureOnly: boolean;
  savedAt: number;
  headBranch: string | null;
  headSha: string;
  committedAt: number | null;
  summary: ReportSummary | null;
  outdated: boolean;
  rerun: RerunJob | null;
}

export interface ChangeBadge {
  kind: 'added' | 'modified' | 'removed';
  label: string;
}

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

interface SummaryFields {
  frontend_projects: number;
  backend_projects: number;
  tables: number;
  services: number;
  entrypoints: number;
  added: number;
  modified: number;
  removed: number;
}

interface SavedReportFields {
  label: string;
  title: string;
  architecture_only: boolean;
  saved_at: number;
  head_branch?: string | null;
  head_sha?: string;
  committed_at?: number | null;
  summary?: SummaryFields | null;
  outdated?: boolean;
  rerun?: unknown;
}

function toSummary(fields: SummaryFields | null | undefined): ReportSummary | null {
  if (!fields) {
    return null;
  }

  return {
    frontendProjects: fields.frontend_projects,
    backendProjects: fields.backend_projects,
    tables: fields.tables,
    services: fields.services,
    entrypoints: fields.entrypoints,
    added: fields.added,
    modified: fields.modified,
    removed: fields.removed,
  };
}

export function parseSavedReports(text: string): SavedReport[] {
  const fields = JSON.parse(text) as SavedReportFields[];

  return fields.map((report) => ({
    label: report.label,
    title: report.title,
    architectureOnly: report.architecture_only,
    savedAt: report.saved_at,
    headBranch: typeof report.head_branch === 'string' ? stripRemote(report.head_branch) : null,
    headSha: report.head_sha ?? '',
    committedAt: report.committed_at ?? null,
    summary: toSummary(report.summary),
    outdated: report.outdated === true,
    rerun: parseRerunJob(report.rerun),
  }));
}

export function formatSavedAt(savedAt: number, now: number): string {
  const elapsed = Math.max(0, now - savedAt);

  if (elapsed < MINUTE) {
    return translate('start.savedAt.justNow');
  }

  if (elapsed < HOUR) {
    return translatePlural('start.savedAt.minutesAgo', Math.floor(elapsed / MINUTE));
  }

  if (elapsed < DAY) {
    return translatePlural('start.savedAt.hoursAgo', Math.floor(elapsed / HOUR));
  }

  if (elapsed < WEEK) {
    return elapsed < 2 * DAY ? translate('start.savedAt.yesterday') : translatePlural('start.savedAt.daysAgo', Math.floor(elapsed / DAY));
  }

  const date = new Date(savedAt * 1000);

  return `${date.getMonth() + 1}/${date.getDate()}`;
}

const SHORT_SHA_LENGTH = 7;

function formatCommitDate(committedAt: number): string {
  const date = new Date(committedAt * 1000);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${date.getFullYear()}-${month}-${day}`;
}

export function describeReportVersion(report: SavedReport): string {
  const revision = [report.headBranch, report.headSha.slice(0, SHORT_SHA_LENGTH)].filter((part) => part !== null && part !== '').join(' ');
  const parts = [revision, report.committedAt === null ? '' : formatCommitDate(report.committedAt)];

  return parts.filter((part) => part !== '').join(' · ');
}

export function filterProjects(projects: readonly ProjectEntry[], query: string): ProjectEntry[] {
  const needle = query.trim().toLowerCase();

  if (needle === '') {
    return [...projects];
  }

  return projects.filter((project) => project.name.toLowerCase().includes(needle) || project.path.toLowerCase().includes(needle));
}

export function listChangeBadges(summary: ReportSummary): ChangeBadge[] {
  const badges: ChangeBadge[] = [
    { kind: 'added', label: translate('start.changeBadge.added', { count: summary.added }) },
    { kind: 'modified', label: translate('start.changeBadge.modified', { count: summary.modified }) },
    { kind: 'removed', label: translate('start.changeBadge.removed', { count: summary.removed }) },
  ];
  const counts = { added: summary.added, modified: summary.modified, removed: summary.removed };

  return badges.filter((badge) => counts[badge.kind] > 0);
}

export interface OverviewRegion {
  key: 'frontend' | 'backend' | 'database' | 'external';
  label: string;
  count: number;
  unit: string;
  note?: string;
  linked: boolean;
}

export function listOverviewRegions(summary: ReportSummary): OverviewRegion[] {
  const hasFrontend = summary.frontendProjects > 0;
  const hasBackend = summary.backendProjects > 0;

  return [
    { key: 'frontend', label: translate('start.region.frontend'), count: summary.frontendProjects, unit: translatePlural('start.region.projectUnit', summary.frontendProjects), linked: false },
    {
      key: 'backend',
      label: translate('start.region.backend'),
      count: summary.backendProjects,
      unit: translatePlural('start.region.projectUnit', summary.backendProjects),
      note: translatePlural('start.region.entrypoints', summary.entrypoints),
      linked: hasFrontend && hasBackend,
    },
    { key: 'database', label: translate('start.region.database'), count: summary.tables, unit: translatePlural('start.region.tableUnit', summary.tables), linked: hasBackend && summary.tables > 0 },
    { key: 'external', label: translate('start.region.external'), count: summary.services, unit: translatePlural('start.region.serviceUnit', summary.services), linked: hasBackend && summary.services > 0 },
  ];
}

export function findLatestArchitecture(reports: readonly SavedReport[]): SavedReport | undefined {
  return reports.find((report) => report.architectureOnly && report.summary !== null);
}
