import { describe, expect, it } from 'vitest';
import type { ImpactReport } from './report-model';
import { EXTERNAL_KIND_LABELS } from './symbol-details';
import { buildExternalCards } from './system-cards';

describe('外部服務的種類', () => {
  it('Elasticsearch／OpenSearch 是「搜尋」：卡片標籤和細節面板都認得', () => {
    const report = { external_calls: [{ from: 'cs:Shop.Search#Find', service: 'opensearch', kind: 'search', target: 'Search orders', heuristic: false }] } as unknown as ImpactReport;
    const [card] = buildExternalCards(report, { changed: new Set(), reached: new Set(), reachedSymbols: new Set() });

    expect(card?.tag).toBe('搜尋');
    expect(card?.kind).toBe('external');
    expect(EXTERNAL_KIND_LABELS.search).toBe('搜尋');
  });
});
