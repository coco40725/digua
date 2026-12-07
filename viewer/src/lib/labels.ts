import type { NodeLayer } from './report-model';
import type { ReviewChangeKind } from './review-changes';

export const LAYER_ORDER: NodeLayer[] = ['page', 'frontend', 'request', 'backend-entry', 'backend', 'table'];

export const LAYER_LABELS: Record<NodeLayer, string> = {
  page: '頁面',
  frontend: '前端',
  request: 'GraphQL 文件',
  'backend-entry': '後端入口',
  backend: '後端',
  table: '資料表',
};

export const CHANGE_LABELS: Record<ReviewChangeKind, string> = {
  added: '新增',
  removed: '刪除',
  body: '修改',
  signature: '修改',
};

export const ENTRYPOINT_LABELS: Record<string, string> = {
  page: '頁面',
  http: 'HTTP',
  graphql: 'GraphQL',
  grpc: 'gRPC',
  job: '背景工作',
  main: 'Main',
};

export const EDGE_LABELS: Record<string, string> = {
  calls: '呼叫',
  implements: '實作',
  overrides: '覆寫',
  renders: '畫出',
  requests: '送出請求',
  reads: '讀取',
  writes: '寫入',
};
