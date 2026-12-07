import { describe, expect, it } from 'vitest';
import { CARD_WIDTH } from './card-model';
import { placeCards, type LayoutRequest } from './impact-layout';

const backendChain = ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'table'];

function makeRequest(overrides: Partial<LayoutRequest>): LayoutRequest {
  return {
    chains: [backendChain],
    classify: (key) => (key === 'table' ? 'database' : 'backend'),
    measureHeight: () => 120,
    stackedKeys: [],
    showStacked: false,
    findAnchor: () => undefined,
    ...overrides,
  };
}

describe('placeCards 的寬度', () => {
  it('一條鏈的欄數超過畫面放得下的欄數時，換到下一排', () => {
    const layout = placeCards(makeRequest({ columnBudget: 4 }));
    const backend = backendChain.slice(0, 6).map((key) => layout.positions.get(key) ?? { x: 0, y: 0 });
    const columns = new Set(backend.map((point) => point.x));

    expect(columns.size).toBeLessThanOrEqual(3);
    expect(new Set(backend.map((point) => point.y)).size).toBe(2);
    expect(backend[3]?.y).toBeGreaterThan(backend[2]?.y ?? 0);
  });

  it('放得下就不換排', () => {
    const layout = placeCards(makeRequest({ columnBudget: 12 }));

    expect(new Set(backendChain.map((key) => layout.positions.get(key)?.y)).size).toBe(1);
  });

  it('沒走到的區域縮成窄窄一條，不佔一整欄', () => {
    const layout = placeCards(makeRequest({}));
    const frontend = layout.regions.find((box) => box.region === 'frontend');

    expect(frontend?.empty).toBe(true);
    expect(frontend?.width).toBeLessThan(CARD_WIDTH / 2);
  });

  it('外部服務那條帶的寬度以內容為準，不跟著後端拉寬', () => {
    const layout = placeCards(makeRequest({ stackedKeys: ['external:mail'], showStacked: true, findAnchor: () => 'B2' }));
    const backend = layout.regions.find((box) => box.region === 'backend');
    const external = layout.regions.find((box) => box.region === 'external');

    expect(external?.width).toBeLessThan(backend?.width ?? 0);
    expect(external?.width).toBeGreaterThanOrEqual(CARD_WIDTH);
  });
});
