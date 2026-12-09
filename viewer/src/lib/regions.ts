import type { NodeLayer } from './report-model';

export type Region = 'frontend' | 'backend' | 'database' | 'external';

export const REGION_ORDER: readonly Region[] = ['frontend', 'backend', 'database', 'external'];

export const REGION_LABELS: Record<Region, string> = {
  frontend: '前端',
  backend: '後端',
  database: '資料庫與索引',
  external: '外部服務',
};

const REGIONS_BY_LAYER: Record<NodeLayer, Region> = {
  page: 'frontend',
  frontend: 'frontend',
  request: 'frontend',
  'backend-entry': 'backend',
  backend: 'backend',
  table: 'database',
};

export function classifyRegion(layer: NodeLayer | undefined, symbolId: string): Region {
  if (layer !== undefined) {
    return REGIONS_BY_LAYER[layer];
  }

  if (symbolId.startsWith('table:')) {
    return 'database';
  }

  if (symbolId.startsWith('external:')) {
    return 'external';
  }

  return symbolId.startsWith('ts:') || symbolId.startsWith('route:') ? 'frontend' : 'backend';
}
