import { translate, translatePlural } from './i18n/translate';
import type { ImpactReport } from './report-model';

export function describeArchitecture(report: ImpactReport): string {
  const projects = report.system_map?.projects ?? [];
  const services = new Set((report.external_calls ?? []).map((call) => call.service));
  const tables = report.schema?.length ?? report.tables?.length ?? 0;

  return translate('canvas.caption.architecture', { projects: projects.length, tables, services: services.size });
}

export function describeSchema(report: ImpactReport): string {
  const tables = report.schema ?? [];
  const touched = new Set((report.tables ?? []).map((table) => table.table));

  return translatePlural('canvas.caption.schema', tables.length, { touched: tables.filter((table) => touched.has(table.name)).length });
}
