import type { AffectedCards } from './affected-cards';
import type { ImpactReport } from './report-model';

export function describeArchitecture(report: ImpactReport, affected: AffectedCards): string {
  const projects = report.system_map?.projects ?? [];
  const touched = projects.filter((project) => project.modules.some((module) => module.classes.some((cls) => affected.reached.has(cls.key))));
  const services = new Set((report.external_calls ?? []).map((call) => call.service));
  const tables = report.schema?.length ?? report.tables?.length ?? 0;

  return `${projects.length} 個專案、${tables} 張表、${services.size} 個外部服務；這次 MR 影響到其中 ${touched.length} 個專案`;
}

export function describeSchema(report: ImpactReport): string {
  const tables = report.schema ?? [];
  const touched = new Set((report.tables ?? []).map((table) => table.table));

  return `${tables.length} 張表，這次 MR 碰到 ${tables.filter((table) => touched.has(table.name)).length} 張`;
}
