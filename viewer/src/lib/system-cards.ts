import { measureCardHeight, type CardModel, type CardRow, type RowTone } from './card-model';
import type { DatabaseKind, ExternalCall, ImpactReport } from './report-model';
import { isWriteOperation } from './table-impacts';

const DATABASE_KIND_LABELS: Record<DatabaseKind, string> = { mysql: 'MySQL', postgresql: 'PostgreSQL', 'sql-server': 'SQL Server', sqlite: 'SQLite', oracle: 'Oracle' };
const UNKNOWN_DATABASE_KIND = '種類不明';

const EXTERNAL_TAGS: Record<ExternalCall['kind'], string> = { http: 'HTTP 服務', grpc: 'gRPC 服務', storage: '雲端儲存', cache: '快取', queue: '訊息佇列', search: '搜尋' };

function toTableTone(operations: readonly string[]): RowTone {
  if (operations.some(isWriteOperation)) {
    return 'write';
  }

  return operations.length > 0 ? 'read' : 'outside';
}

function buildTableRows(report: ImpactReport): CardRow[] {
  const touched = new Map((report.tables ?? []).map((table) => [table.table, table.operations]));
  const names = report.schema?.map((table) => table.name) ?? [...touched.keys()];

  return names.map((name) => {
    const operations = touched.get(name) ?? [];

    return { id: `table:${name}`, label: name, note: operations.join('／'), tone: toTableTone(operations), dimmed: false };
  });
}

export function buildDatabaseCard(report: ImpactReport): CardModel {
  const members = buildTableRows(report);
  const kinds = (report.database_kinds ?? []).map((kind) => DATABASE_KIND_LABELS[kind]);

  return {
    id: 'database', kind: 'database', title: kinds.join('、') || UNKNOWN_DATABASE_KIND, tag: '資料庫', detail: `${members.length} 張表，點開看結構`,
    region: 'database', members, footer: [], changed: members.some((row) => row.tone === 'write'), dimmed: false, dashed: false,
    expandable: false, expanded: false, x: 0, y: 0, height: measureCardHeight(members.length),
  };
}

export function buildExternalCards(report: ImpactReport): CardModel[] {
  const services = new Map<string, ExternalCall[]>();

  for (const call of report.external_calls ?? []) {
    services.set(call.service, [...(services.get(call.service) ?? []), call]);
  }

  return [...services.entries()].map(([service, calls]) => ({
    id: `external:${service}`, kind: 'external', title: service, tag: EXTERNAL_TAGS[calls[0]?.kind ?? 'http'], detail: calls[0]?.target ?? '',
    region: 'external', members: [], footer: [], changed: false, dimmed: false,
    dashed: calls.every((call) => call.heuristic), expandable: false, expanded: false, x: 0, y: 0, height: measureCardHeight(0),
  }));
}
