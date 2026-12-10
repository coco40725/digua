import { translate } from '../i18n/translate';
import type { DatabaseKind } from './details';
import type { ViewData } from './view-data';

export const DATABASE_KIND_LABELS: Record<DatabaseKind, string> = { mysql: 'MySQL', postgresql: 'PostgreSQL', 'sql-server': 'SQL Server', sqlite: 'SQLite', oracle: 'Oracle' };
export const DATABASE_CARD_PREFIX = 'database:';
const UNKNOWN_KIND = 'unknown';

export function describeTableTag(report: ViewData, table: string): string {
  const kind = report.table_databases?.[table];

  return kind === undefined ? translate('canvas.tag.table') : translate('canvas.tag.tableOfKind', { kind: DATABASE_KIND_LABELS[kind] });
}

export function findDatabaseCardId(report: ViewData, table: string): string {
  return `${DATABASE_CARD_PREFIX}${report.table_databases?.[table] ?? UNKNOWN_KIND}`;
}
