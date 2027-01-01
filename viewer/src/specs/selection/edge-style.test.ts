import { describe, expect, it } from 'vitest';
import type { EdgeModel } from '../../view-data/card-model';
import { describeDependencyEdgeVisual, describeEdgeStyle, findEdgeLine, findLegendLine } from '../../layout/edge-style';
import { listLegendGroups } from '../../filter/legend-entries';
import { THEME_COLORS } from '../../layout/theme-tokens';

const edge = (kind: string, overrides: Partial<EdgeModel> = {}): EdgeModel => ({
  id: `a>b:${kind}`, source: 'a', target: 'b', sourceHandle: 'out', targetHandle: 'in', kind, focused: false, dimmed: false, indirect: false, ...overrides,
});

const CORE_MARKS = ['line-calls', 'line-references', 'line-writes'] as const;

describe('功能：選取和上下游', () => {
  describe('規則：往上游和往下游的線顏色不同，寫入永遠是紅色', () => {
    it('上游一種顏色，下游另一種', () => {
      expect(describeEdgeStyle(edge('calls', { focused: true, trace: 'up' })).stroke).toBe(THEME_COLORS.upstream);
      expect(describeEdgeStyle(edge('calls', { focused: true, trace: 'down' })).stroke).toBe(THEME_COLORS.accent);
    });

    it('寫入資料表的線不管往哪邊追都是紅色', () => {
      expect(describeEdgeStyle(edge('writes')).stroke).toBe(THEME_COLORS.write);
      expect(describeEdgeStyle(edge('writes', { focused: true, trace: 'up' })).stroke).toBe(THEME_COLORS.write);
      expect(describeEdgeStyle(edge('writes', { focused: true, trace: 'down' })).stroke).toBe(THEME_COLORS.write);
      expect(describeEdgeStyle(edge('calls')).stroke).toBe(THEME_COLORS.line);
      expect(describeEdgeStyle(edge('reads')).stroke).toBe(THEME_COLORS.line);
    });

    it('亮起來的線變粗，虛線還是虛線', () => {
      const references = describeEdgeStyle(edge('references'));
      const tracedReferences = describeEdgeStyle(edge('references', { focused: true, trace: 'down' }));

      expect(Number(tracedReferences.strokeWidth)).toBeGreaterThan(Number(references.strokeWidth));
      expect(tracedReferences.strokeDasharray).toBe(references.strokeDasharray);
    });

    it('相依地圖也用同樣的顏色，違反邊界規則的線維持粉紅色', () => {
      expect(describeDependencyEdgeVisual('plain')).toEqual({ color: THEME_COLORS.line, width: 1.5, animated: false });
      expect(describeDependencyEdgeVisual('plain', 'up')).toEqual({ color: THEME_COLORS.upstream, width: 2.5, dash: undefined, animated: true });
      expect(describeDependencyEdgeVisual('external', 'down')).toEqual({ color: THEME_COLORS.accent, width: 2.5, dash: '5 4', animated: true });
      expect(describeDependencyEdgeVisual('violation', 'up')).toEqual({ color: THEME_COLORS.problem, width: 3.5, dash: undefined, animated: true });
    });
  });

  describe('規則：線分成呼叫、實作、寫入三種樣子，圖例上都找得到', () => {
    it('實作用虛線，寫入比較粗', () => {
      expect(findEdgeLine('calls')).toEqual(findEdgeLine('requests'));
      expect(findEdgeLine('calls')).toEqual(findEdgeLine('reads'));
      expect(findEdgeLine('calls')).toEqual(findEdgeLine('renders'));
      expect(findEdgeLine('implements')).toEqual(findEdgeLine('references'));
      expect(findEdgeLine('implements')).toEqual(findEdgeLine('maps'));
      expect(findEdgeLine('writes').width).toBeGreaterThan(findEdgeLine('calls').width);
      expect(findEdgeLine('implements').dash).toBeDefined();
      expect(findEdgeLine('calls').dash).toBeUndefined();
    });

    it('MR 審核和局部圖的圖例都列出這三種', () => {
      for (const view of ['review', 'architecture'] as const) {
        const marks = listLegendGroups(view).flatMap((group) => group.entries.map((entry) => entry.mark));

        expect(marks).toEqual(expect.arrayContaining([...CORE_MARKS]));
      }

      expect(findLegendLine('line-references')).toEqual({ color: THEME_COLORS.line, width: 1.5, dash: '5 4', animated: false });
      expect(findLegendLine('line-writes')).toEqual({ color: THEME_COLORS.write, width: 2.5, animated: false });
    });

    it('每種圖的圖例都列出上游和下游的線', () => {
      for (const view of ['review', 'architecture', 'dependencies', 'dependency-explorer'] as const) {
        const marks = listLegendGroups(view).flatMap((group) => group.entries.map((entry) => entry.mark));

        expect(marks).toEqual(expect.arrayContaining(['line-downstream', 'line-upstream']));
      }

      expect(findLegendLine('line-downstream')).toEqual({ color: THEME_COLORS.accent, width: 2.5, animated: true });
      expect(findLegendLine('line-upstream')).toEqual({ color: THEME_COLORS.upstream, width: 2.5, animated: true });
      expect(findLegendLine('dependency-violation')).toEqual({ color: THEME_COLORS.problem, width: 2.5, animated: false });
    });
  });
});
