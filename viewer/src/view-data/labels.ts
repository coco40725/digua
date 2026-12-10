import { translate } from '../i18n/translate';
import type { ReviewChangeKind } from './review-changes';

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
