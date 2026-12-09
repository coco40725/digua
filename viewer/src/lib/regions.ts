import { translate } from './i18n/translate';
import type { NodeLayer } from './report-model';

export type Region = 'frontend' | 'backend' | 'database' | 'external';

export const REGION_ORDER: readonly Region[] = ['frontend', 'backend', 'database', 'external'];

export const REGION_LABELS: Record<Region, string> = {
  frontend: translate('canvas.region.frontend'),
  backend: translate('canvas.region.backend'),
  database: translate('canvas.region.database'),
  external: translate('canvas.region.external'),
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
