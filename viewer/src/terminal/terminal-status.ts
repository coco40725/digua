import type { TerminalExit } from './terminal-protocol';
import type { TerminalState } from './terminal-state';

const RELOAD_HINT_ATTEMPT = 3;

type TerminalTone = 'live' | 'waiting' | 'ended';

type TerminalPhrase = 'idle' | 'connecting' | 'choosing' | 'running' | 'reconnecting' | 'exited' | 'exitedCode' | 'exitedSignal' | 'failed';

export interface TerminalStatusView {
  tone: TerminalTone;
  phrase: TerminalPhrase;
  values: Record<string, number>;
}

function describeExit(exit: TerminalExit): TerminalStatusView {
  if (exit.failure !== null) {
    return { tone: 'ended', phrase: 'failed', values: {} };
  }

  if (exit.signal !== null) {
    return { tone: 'ended', phrase: 'exitedSignal', values: { signal: exit.signal } };
  }

  return exit.code === null
    ? { tone: 'ended', phrase: 'exited', values: {} }
    : { tone: 'ended', phrase: 'exitedCode', values: { code: exit.code } };
}

export function describeTerminalStatus(state: TerminalState): TerminalStatusView {
  switch (state.status) {
    case 'connected':
      return { tone: 'live', phrase: 'running', values: {} };
    case 'connecting':
      return { tone: 'waiting', phrase: 'connecting', values: {} };
    case 'choosing':
      return { tone: 'waiting', phrase: 'choosing', values: {} };
    case 'reconnecting':
      return { tone: 'waiting', phrase: 'reconnecting', values: {} };
    case 'exited':
      return describeExit(state.exit);
    case 'idle':
    case 'unavailable':
      return { tone: 'waiting', phrase: 'idle', values: {} };
  }
}

export function needsReloadHint(state: TerminalState): boolean {
  return (state.status === 'reconnecting' || state.status === 'connecting') && state.attempt >= RELOAD_HINT_ATTEMPT;
}

export function readExitFailure(state: TerminalState): string | null {
  return state.status === 'exited' ? state.exit.failure : null;
}
