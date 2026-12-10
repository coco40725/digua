import { describe, expect, it } from 'vitest';
import type { EdgeModel } from '../view-data/card-model';
import { describeEdgeStyle, findEdgeLine } from './edge-style';
import { listLegendGroups } from '../filter/legend-entries';
import { THEME_COLORS } from './theme-tokens';

const edge = (kind: string, overrides: Partial<EdgeModel> = {}): EdgeModel => ({
  id: `a>b:${kind}`, source: 'a', target: 'b', sourceHandle: 'out', targetHandle: 'in', kind, focused: false, dimmed: false, indirect: false, ...overrides,
});

const RELATION_KINDS = ['calls', 'references', 'requests', 'renders', 'implements', 'reads', 'writes', 'maps'];

describe('describeEdgeStyle', () => {
  it('每種關係的線條樣式都不一樣，看得出是哪一種', () => {
    const looks = RELATION_KINDS.map((kind) => JSON.stringify(findEdgeLine(kind)));

    expect(new Set(looks).size).toBe(RELATION_KINDS.length);
  });

  it('平常的線不靠顏色分種類，寫入也是一般的線色', () => {
    expect(describeEdgeStyle(edge('writes')).stroke).toBe(THEME_COLORS.line);
    expect(describeEdgeStyle(edge('reads')).stroke).toBe(THEME_COLORS.line);
  });

  it('追蹤中的線照方向上色，寫入也一樣', () => {
    expect(describeEdgeStyle(edge('writes', { focused: true, trace: 'up' })).stroke).toBe(THEME_COLORS.upstream);
    expect(describeEdgeStyle(edge('writes', { focused: true, trace: 'down' })).stroke).toBe(THEME_COLORS.accent);
  });

  it('追蹤中的線加粗，但保留自己的虛線樣式', () => {
    const reads = describeEdgeStyle(edge('reads'));
    const tracedReads = describeEdgeStyle(edge('reads', { focused: true, trace: 'down' }));

    expect(Number(tracedReads.strokeWidth)).toBeGreaterThan(Number(reads.strokeWidth));
    expect(tracedReads.strokeDasharray).toBe(reads.strokeDasharray);
  });
});

describe('圖例', () => {
  it('MR 頁的圖例列出每一種關係', () => {
    const marks = listLegendGroups('review').flatMap((group) => group.entries.map((entry) => entry.mark));

    expect(marks).toEqual(expect.arrayContaining(RELATION_KINDS.map((kind) => `line-${kind}`)));
  });
});
