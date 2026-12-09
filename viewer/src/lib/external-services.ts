import { translate } from './i18n/translate';
import type { ExternalCall, ExternalKind, ImpactReport } from './report-model';
import type { Region } from './regions';

export const EXTERNAL_PREFIX = 'external:';

export const EXTERNAL_TAGS: Record<ExternalKind, string> = {
  http: translate('canvas.externalTag.http'),
  grpc: translate('canvas.externalTag.grpc'),
  storage: translate('canvas.externalTag.storage'),
  cache: translate('canvas.externalTag.cache'),
  queue: translate('canvas.externalTag.queue'),
  search: translate('canvas.externalTag.search'),
};

const INDEX_WRITE_CALL = /^(Bulk|Create|Delete|Index|Put|Refresh|Reindex|Update)/;

export function classifyExternalRegion(kind: ExternalKind | undefined): Region {
  return kind === 'search' ? 'database' : 'external';
}

export function listServiceCalls(report: ImpactReport, service: string): ExternalCall[] {
  return (report.external_calls ?? []).filter((call) => call.service === service);
}

export function mapServiceRegions(report: ImpactReport): Map<string, Region> {
  return new Map((report.external_calls ?? []).map((call) => [`${EXTERNAL_PREFIX}${call.service}`, classifyExternalRegion(call.kind)]));
}

function describeIndexAccess(calls: readonly ExternalCall[]): string {
  const writes = calls.some((call) => INDEX_WRITE_CALL.test(call.target));
  const reads = calls.some((call) => !INDEX_WRITE_CALL.test(call.target));

  return [reads ? translate('common.edge.reads') : '', writes ? translate('common.edge.writes') : ''].filter((label) => label !== '').join(translate('canvas.listSeparator'));
}

export function describeServiceDetail(calls: readonly ExternalCall[]): string {
  return calls[0]?.kind === 'search' ? describeIndexAccess(calls) : (calls[0]?.target ?? '');
}
