import { translate } from './i18n/translate';
import type { NodeLayer } from './report-model';
import type { ReviewChangeKind } from './review-changes';

export const LAYER_ORDER: NodeLayer[] = ['page', 'frontend', 'request', 'backend-entry', 'backend', 'table'];

export const LAYER_LABELS: Record<NodeLayer, string> = {
  page: translate('common.layer.page'),
  frontend: translate('common.layer.frontend'),
  request: translate('common.layer.request'),
  'backend-entry': translate('common.layer.backendEntry'),
  backend: translate('common.layer.backend'),
  table: translate('common.layer.table'),
};

export const CHANGE_LABELS: Record<ReviewChangeKind, string> = {
  added: translate('common.change.added'),
  removed: translate('common.change.removed'),
  body: translate('common.change.modified'),
  signature: translate('common.change.modified'),
};

export const ENTRYPOINT_LABELS: Record<string, string> = {
  page: translate('common.entrypoint.page'),
  http: 'HTTP',
  graphql: 'GraphQL',
  grpc: 'gRPC',
  job: translate('common.entrypoint.job'),
  main: 'Main',
};

export const EDGE_LABELS: Record<string, string> = {
  calls: translate('common.edge.calls'),
  implements: translate('common.edge.implements'),
  overrides: translate('common.edge.overrides'),
  renders: translate('common.edge.renders'),
  requests: translate('common.edge.requests'),
  reads: translate('common.edge.reads'),
  writes: translate('common.edge.writes'),
};
