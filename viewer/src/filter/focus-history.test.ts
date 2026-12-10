import { describe, expect, it } from 'vitest';
import type { AgentFocus } from '../view-data/agent-focus';
import { EMPTY_FOCUS_HISTORY, FOCUS_HISTORY_LIMIT, recordFocusSnapshot, advanceFocusHistory, type AgentRestriction, type FocusSnapshot } from './focus-history';

const restriction: AgentRestriction = { focus: { name: 'order-audit' } as AgentFocus, shown: new Set(['class:cs:A']), expanded: new Set() };
const snapshotOf = (startId: string, withRestriction?: AgentRestriction): FocusSnapshot => ({ starts: new Map([[startId, 'both']]), restriction: withRestriction });

describe('局部圖的上一步、下一步', () => {
  it('跟目前這一步一樣的狀態不記，切回系統架構時不會多一步', () => {
    const once = recordFocusSnapshot(EMPTY_FOCUS_HISTORY, snapshotOf('class:cs:A', restriction));
    const twice = recordFocusSnapshot(once, snapshotOf('class:cs:A', restriction));

    expect(twice).toBe(once);
  });

  it('同樣的起點，換了聚焦就算新的一步', () => {
    const history = recordFocusSnapshot(recordFocusSnapshot(EMPTY_FOCUS_HISTORY, snapshotOf('class:cs:A', restriction)), snapshotOf('class:cs:A'));

    expect(history.entries.map((entry) => entry.restriction?.focus.name)).toEqual(['order-audit', undefined]);
  });

  it('退回上一步後再走新的一步，原本的下一步就丟掉', () => {
    const three = ['class:cs:A', 'class:cs:B', 'class:cs:C'].reduce((history, startId) => recordFocusSnapshot(history, snapshotOf(startId)), EMPTY_FOCUS_HISTORY);
    const branched = recordFocusSnapshot(advanceFocusHistory(three, -1), snapshotOf('class:cs:D'));

    expect(branched.entries.map((entry) => [...entry.starts.keys()][0])).toEqual(['class:cs:A', 'class:cs:B', 'class:cs:D']);
    expect(branched.index).toBe(2);
  });

  it('走到頭就停在原地', () => {
    const history = recordFocusSnapshot(EMPTY_FOCUS_HISTORY, snapshotOf('class:cs:A'));

    expect(advanceFocusHistory(history, -1)).toBe(history);
    expect(advanceFocusHistory(history, 1)).toBe(history);
  });

  it(`最多記 ${FOCUS_HISTORY_LIMIT} 步，太舊的丟掉`, () => {
    const history = Array.from({ length: FOCUS_HISTORY_LIMIT + 5 }, (_, step) => `class:cs:N${step}`).reduce((current, startId) => recordFocusSnapshot(current, snapshotOf(startId)), EMPTY_FOCUS_HISTORY);

    expect(history.entries).toHaveLength(FOCUS_HISTORY_LIMIT);
    expect([...(history.entries[0]?.starts.keys() ?? [])]).toEqual(['class:cs:N5']);
  });
});
