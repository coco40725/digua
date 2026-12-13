import { translate, translatePlural } from '../i18n/translate';
import type { ViewData } from './view-data';
import { isSameTableName } from './schema-tables';

export function describeArchitecture(report: ViewData): string {
  const projects = report.architecture?.map.projects ?? [];
  const services = new Set((report.external_calls ?? []).map((call) => call.service));
  const tables = report.schema?.length ?? report.tables?.length ?? 0;

  return translate('canvas.caption.architecture', { projects: projects.length, tables, services: services.size });
}

export function describeSchema(report: ViewData, includeTouched = true): string {
  const tables = report.schema ?? [];
  const touched = includeTouched ? (report.tables ?? []).map((table) => table.table) : [];

  if (touched.length === 0) {
    return translatePlural('canvas.caption.schemaAll', tables.length);
  }

  return translatePlural('canvas.caption.schema', tables.length, { touched: tables.filter((table) => touched.some((name) => isSameTableName(table.name, name))).length });
}
