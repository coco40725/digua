import { describe, expect, it } from 'vitest';
import type { ServerControl } from './terminal-protocol';
import { advanceTerminalState, createTerminalState, type TerminalChange, type TerminalState } from './terminal-state';

const PRESETS = [{ id: 'codex', label: 'Codex CLI', command: 'codex', installed: true }];
const ATTACHED: ServerControl = { type: 'attached', command: 'claude', directory: '/repo', exit: null, presets: PRESETS };

const replay = (start: TerminalState, changes: TerminalChange[]) => changes.reduce(advanceTerminalState, start);
const control = (sent: ServerControl): TerminalChange => ({ kind: 'control', control: sent });

describe('不是規則：計算細節', () => {
  it('伺服器回的 error 不改狀態', () => {
    const connected = replay(createTerminalState(true), [{ kind: 'open' }, control(ATTACHED)]);

    expect(advanceTerminalState(connected, control({ type: 'error', message: 'bad' }))).toBe(connected);
  });
});
