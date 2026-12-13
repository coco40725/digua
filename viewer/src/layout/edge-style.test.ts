import { describe, expect, it } from 'vitest';
import type { EdgeModel } from '../view-data/card-model';
import { describeDependencyEdgeVisual, describeEdgeStyle, findEdgeLine, findLegendLine } from './edge-style';
import { listLegendGroups } from '../filter/legend-entries';
import { THEME_COLORS } from './theme-tokens';

const edge = (kind: string, overrides: Partial<EdgeModel> = {}): EdgeModel => ({
  id: `a>b:${kind}`, source: 'a', target: 'b', sourceHandle: 'out', targetHandle: 'in', kind, focused: false, dimmed: false, indirect: false, ...overrides,
});

const CORE_MARKS = ['line-calls', 'line-references', 'line-writes'] as const;

describe('describeEdgeStyle', () => {
  it('連線語意收斂成呼叫／讀取、實作／參考、寫入三種視覺樣式', () => {
    expect(findEdgeLine('calls')).toEqual(findEdgeLine('requests'));
    expect(findEdgeLine('calls')).toEqual(findEdgeLine('reads'));
    expect(findEdgeLine('calls')).toEqual(findEdgeLine('renders'));
    expect(findEdgeLine('implements')).toEqual(findEdgeLine('references'));
    expect(findEdgeLine('implements')).toEqual(findEdgeLine('maps'));
    expect(findEdgeLine('writes').width).toBeGreaterThan(findEdgeLine('calls').width);
    expect(findEdgeLine('implements').dash).toBeDefined();
    expect(findEdgeLine('calls').dash).toBeUndefined();
  });

  it('寫入永遠維持珊瑚紅，一般呼叫與讀取平常為中性線色', () => {
    expect(describeEdgeStyle(edge('writes')).stroke).toBe(THEME_COLORS.write);
    expect(describeEdgeStyle(edge('writes', { focused: true, trace: 'up' })).stroke).toBe(THEME_COLORS.write);
    expect(describeEdgeStyle(edge('writes', { focused: true, trace: 'down' })).stroke).toBe(THEME_COLORS.write);
    expect(describeEdgeStyle(edge('calls')).stroke).toBe(THEME_COLORS.line);
    expect(describeEdgeStyle(edge('reads')).stroke).toBe(THEME_COLORS.line);
  });

  it('追蹤中的非寫入線照方向上色', () => {
    expect(describeEdgeStyle(edge('calls', { focused: true, trace: 'up' })).stroke).toBe(THEME_COLORS.upstream);
    expect(describeEdgeStyle(edge('calls', { focused: true, trace: 'down' })).stroke).toBe(THEME_COLORS.accent);
  });

  it('追蹤中的線加粗，但保留自己的虛線樣式', () => {
    const references = describeEdgeStyle(edge('references'));
    const tracedReferences = describeEdgeStyle(edge('references', { focused: true, trace: 'down' }));

    expect(Number(tracedReferences.strokeWidth)).toBeGreaterThan(Number(references.strokeWidth));
    expect(tracedReferences.strokeDasharray).toBe(references.strokeDasharray);
  });

  it('相依地圖亮起時共用上下游顏色與流動動態，違反分層保留問題粉', () => {
    expect(describeDependencyEdgeVisual('plain')).toEqual({ color: THEME_COLORS.line, width: 1.5, animated: false });
    expect(describeDependencyEdgeVisual('plain', 'up')).toEqual({ color: THEME_COLORS.upstream, width: 2.5, dash: undefined, animated: true });
    expect(describeDependencyEdgeVisual('external', 'down')).toEqual({ color: THEME_COLORS.accent, width: 2.5, dash: '5 4', animated: true });
    expect(describeDependencyEdgeVisual('violation', 'up')).toEqual({ color: THEME_COLORS.problem, width: 3.5, dash: undefined, animated: true });
  });
});

describe('圖例', () => {
  it('MR 與架構局部圖的圖例收斂成三種核心線型', () => {
    for (const view of ['review', 'architecture'] as const) {
      const marks = listLegendGroups(view).flatMap((group) => group.entries.map((entry) => entry.mark));

      expect(marks).toEqual(expect.arrayContaining([...CORE_MARKS]));
    }

    expect(findLegendLine('line-references')).toEqual({ color: THEME_COLORS.line, width: 1.5, dash: '5 4', animated: false });
    expect(findLegendLine('line-writes')).toEqual({ color: THEME_COLORS.write, width: 2.5, animated: false });
  });

  it('局部圖、相依地圖與探索視圖共用上下游流動圖例', () => {
    for (const view of ['review', 'architecture', 'dependencies', 'dependency-explorer'] as const) {
      const marks = listLegendGroups(view).flatMap((group) => group.entries.map((entry) => entry.mark));

      expect(marks).toEqual(expect.arrayContaining(['line-downstream', 'line-upstream']));
    }

    expect(findLegendLine('line-downstream')).toEqual({ color: THEME_COLORS.accent, width: 2.5, animated: true });
    expect(findLegendLine('line-upstream')).toEqual({ color: THEME_COLORS.upstream, width: 2.5, animated: true });
    expect(findLegendLine('dependency-violation')).toEqual({ color: THEME_COLORS.problem, width: 2.5, animated: false });
  });
});
