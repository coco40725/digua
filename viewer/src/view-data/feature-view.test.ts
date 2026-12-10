import { describe, expect, it } from 'vitest';
import {
  findFeatureMember, findNewestFeatureView, isFeatureSeed, listChangedFeatureViews, listFeatureEdges, listFeaturePathEdges, parseFeatureView,
  parseFeatureViewList, type FeatureViewListing, type FeatureViewSummary,
} from './feature-view';

const FEATURE_JSON = JSON.stringify({
  version: 1,
  kind: 'feature',
  base: 'abc',
  head: 'abc',
  coverage: {
    projects: [], unresolved_count: 0, request_target_count: 0, unmatched_request_targets: [], unreached: [],
    feature: { node_limit: 300, cut_at: [], path_limit: 300, omitted_paths: 0, unresolved_seeds: [] },
  },
  nodes: [
    { id: 'api', name: 'ReportController.Get', member: 'Get', card: 'cs:ReportController', layer: 'backend-entry' },
    { id: 'service', name: 'ReportService.Load', member: 'Load', card: 'cs:ReportService', layer: 'backend' },
    { id: 'table:reports', name: 'reports', member: 'reports', card: 'table:reports', layer: 'table' },
  ],
  edges: [
    { id: 'api>service|calls', from: 'api', to: 'service', kind: 'calls' },
    { id: 'service>table:reports|reads', from: 'service', to: 'table:reports', kind: 'reads' },
  ],
  cards: [],
  changes: [],
  tables: [],
  review: { changes: [], units: [] },
  feature: {
    name: 'reporting',
    created_at: '2026-12-10T10:00:00Z',
    seeds: [{ target: 'ReportService.Load', nodes: ['service'] }],
    members: [
      { node: 'api', up: 1, seeds: ['service'] },
      { node: 'service', up: 0, down: 0, seeds: ['service'] },
      { node: 'table:reports', down: 1, seeds: ['service'] },
    ],
    entrypoints: ['api'],
    resources: ['table:reports'],
    paths: [{ direction: 'down', seed: 'service', end: 'table:reports', nodes: ['service', 'table:reports'], edges: ['service>table:reports|reads'] }],
  },
});

const buildSummary = (name: string, createdAt: string): FeatureViewSummary => ({
  name, created_at: createdAt, base: 'abc', head: 'abc', seeds: [], node_count: 1, edge_count: 0, entrypoint_count: 0, resource_count: 0, path_count: 0,
  unreached_seeds: [], unresolved_seeds: [], truncated: false, cut_at: [], omitted_paths: 0,
});

describe('parseFeatureView', () => {
  it('kind 是 feature 的 ViewData 讀得進來，起點、方向和距離查得到', () => {
    const view = parseFeatureView(FEATURE_JSON);

    expect(isFeatureSeed(view, 'service')).toBe(true);
    expect(isFeatureSeed(view, 'api')).toBe(false);
    expect(findFeatureMember(view, 'api')).toEqual({ node: 'api', up: 1, seeds: ['service'] });
  });

  it('不是功能子圖的 ViewData 不收；版本不同照樣請使用者重新分析', () => {
    expect(() => parseFeatureView(FEATURE_JSON.replace('"kind":"feature"', '"kind":"review"'))).toThrow('not a feature view');
    expect(() => parseFeatureView(FEATURE_JSON.replace('"version":1', '"version":2'))).toThrow('digua analyze');
  });

  it('路徑的邊 id 換成 ViewData 裡的邊，整份子圖的邊也拿得到', () => {
    const view = parseFeatureView(FEATURE_JSON);
    const [firstPath] = view.feature.paths;

    expect(firstPath === undefined ? [] : listFeaturePathEdges(view, firstPath).map((edge) => edge.kind)).toEqual(['reads']);
    expect(listFeatureEdges(view)).toHaveLength(2);
  });
});

describe('功能子圖清單', () => {
  it('清單不是陣列就報錯', () => {
    expect(() => parseFeatureViewList('{}')).toThrow('not an array');
  });

  it('最新的一份照產生時間挑，讀不進來的那份不算', () => {
    const listings: FeatureViewListing[] = [
      buildSummary('a', '2026-12-10T10:00:00Z'),
      buildSummary('b', '2026-12-10T11:00:00Z'),
      { name: 'c', error: 'broken' },
    ];

    expect(findNewestFeatureView(listings)?.name).toBe('b');
    expect(findNewestFeatureView([])).toBeUndefined();
  });

  it('新出現或重新產生的子圖算有變，沒動的不算', () => {
    const before = [buildSummary('a', '2026-12-10T10:00:00Z'), buildSummary('b', '2026-12-10T10:00:00Z')];
    const after = [buildSummary('a', '2026-12-10T10:00:00Z'), buildSummary('b', '2026-12-10T12:00:00Z'), buildSummary('c', '2026-12-10T12:00:00Z')];

    expect(listChangedFeatureViews(before, after)).toEqual(['b', 'c']);
  });
});
