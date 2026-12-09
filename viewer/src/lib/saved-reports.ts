import type { ProjectEntry } from './start-page';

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
  summary: ReportSummary | null;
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
  summary?: SummaryFields | null;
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

  return fields.map((report) => ({ label: report.label, title: report.title, architectureOnly: report.architecture_only, savedAt: report.saved_at, summary: toSummary(report.summary) }));
}

export function formatSavedAt(savedAt: number, now: number): string {
  const elapsed = Math.max(0, now - savedAt);

  if (elapsed < MINUTE) {
    return '剛剛';
  }

  if (elapsed < HOUR) {
    return `${Math.floor(elapsed / MINUTE)} 分鐘前`;
  }

  if (elapsed < DAY) {
    return `${Math.floor(elapsed / HOUR)} 小時前`;
  }

  if (elapsed < WEEK) {
    return elapsed < 2 * DAY ? '昨天' : `${Math.floor(elapsed / DAY)} 天前`;
  }

  const date = new Date(savedAt * 1000);

  return `${date.getMonth() + 1}/${date.getDate()}`;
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
    { kind: 'added', label: `新增 ${summary.added}` },
    { kind: 'modified', label: `修改 ${summary.modified}` },
    { kind: 'removed', label: `刪除 ${summary.removed}` },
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
    { key: 'frontend', label: '前端', count: summary.frontendProjects, unit: '個專案', linked: false },
    { key: 'backend', label: '後端', count: summary.backendProjects, unit: '個專案', note: `${summary.entrypoints} 個入口`, linked: hasFrontend && hasBackend },
    { key: 'database', label: '資料庫', count: summary.tables, unit: '張表', linked: hasBackend && summary.tables > 0 },
    { key: 'external', label: '外部服務', count: summary.services, unit: '個', linked: hasBackend && summary.services > 0 },
  ];
}

export function findLatestArchitecture(reports: readonly SavedReport[]): SavedReport | undefined {
  return reports.find((report) => report.architectureOnly && report.summary !== null);
}
