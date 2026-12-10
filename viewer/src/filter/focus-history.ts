import type { AgentFocus } from '../view-data/agent-focus';
import type { TraceDirection } from './edge-trace';

export interface AgentRestriction {
  focus: AgentFocus;
  shown: ReadonlySet<string>;
  expanded: ReadonlySet<string>;
}

export interface FocusSnapshot {
  starts: ReadonlyMap<string, TraceDirection>;
  restriction?: AgentRestriction;
}

export interface FocusHistory {
  entries: readonly FocusSnapshot[];
  index: number;
}

export const FOCUS_HISTORY_LIMIT = 50;

export const EMPTY_FOCUS_HISTORY: FocusHistory = { entries: [], index: -1 };

function isSameStarts(left: ReadonlyMap<string, TraceDirection>, right: ReadonlyMap<string, TraceDirection>): boolean {
  return left.size === right.size && [...left].every(([startId, direction]) => right.get(startId) === direction);
}

export function isSameSnapshot(left: FocusSnapshot | undefined, right: FocusSnapshot): boolean {
  return left !== undefined && left.restriction === right.restriction && isSameStarts(left.starts, right.starts);
}

export function recordFocusSnapshot(history: FocusHistory, snapshot: FocusSnapshot): FocusHistory {
  if (isSameSnapshot(history.entries[history.index], snapshot)) {
    return history;
  }

  const entries = [...history.entries.slice(0, history.index + 1), snapshot].slice(-FOCUS_HISTORY_LIMIT);

  return { entries, index: entries.length - 1 };
}

export function advanceFocusHistory(history: FocusHistory, step: -1 | 1): FocusHistory {
  const index = history.index + step;

  return index < 0 || index >= history.entries.length ? history : { entries: history.entries, index };
}
