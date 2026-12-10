import type { ViewRegion } from '../view-data/view-data';
import { translate } from './i18n/translate';

export type Region = ViewRegion;

export const REGION_ORDER: readonly Region[] = ['frontend', 'backend', 'database', 'external'];

export const REGION_LABELS: Record<Region, string> = {
  frontend: translate('canvas.region.frontend'),
  backend: translate('canvas.region.backend'),
  database: translate('canvas.region.database'),
  external: translate('canvas.region.external'),
};
