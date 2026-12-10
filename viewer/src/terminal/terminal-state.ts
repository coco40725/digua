import type { ServerControl, TerminalExit, TerminalLaunch } from './terminal-protocol';

const FIRST_RETRY_MS = 500;
const LONGEST_RETRY_MS = 10_000;

export type TerminalState =
  | { status: 'unavailable' }
  | { status: 'idle' }
  | { status: 'connecting'; attempt: number }
  | ({ status: 'connected' } & TerminalLaunch)
  | { status: 'reconnecting'; attempt: number; delayMs: number }
  | ({ status: 'exited'; exit: TerminalExit } & TerminalLaunch);

export type TerminalChange =
  | { kind: 'open' }
  | { kind: 'close' }
  | { kind: 'control'; control: ServerControl }
  | { kind: 'socket-closed' }
  | { kind: 'retry' };

export function computeRetryDelay(attempt: number): number {
  return Math.min(LONGEST_RETRY_MS, FIRST_RETRY_MS * 2 ** Math.max(0, attempt - 1));
}

export function createTerminalState(hasToken: boolean): TerminalState {
  return hasToken ? { status: 'idle' } : { status: 'unavailable' };
}

function applyControl(state: TerminalState, control: ServerControl): TerminalState {
  switch (control.type) {
    case 'attached':
      return control.exit === null
        ? { status: 'connected', command: control.command, directory: control.directory }
        : { status: 'exited', command: control.command, directory: control.directory, exit: control.exit };
    case 'started':
      return { status: 'connected', command: control.command, directory: control.directory };
    case 'exited':
      return state.status === 'connected' ? { ...state, status: 'exited', exit: control.exit } : state;
    case 'error':
      return state;
  }
}

function scheduleRetry(state: TerminalState): TerminalState {
  const attempt = state.status === 'connecting' ? state.attempt + 1 : 1;

  return { status: 'reconnecting', attempt, delayMs: computeRetryDelay(attempt) };
}

function isLive(state: TerminalState): boolean {
  return state.status === 'connecting' || state.status === 'connected' || state.status === 'exited';
}

export function advanceTerminalState(state: TerminalState, change: TerminalChange): TerminalState {
  if (state.status === 'unavailable') {
    return state;
  }

  switch (change.kind) {
    case 'open':
      return state.status === 'idle' ? { status: 'connecting', attempt: 0 } : state;
    case 'close':
      return { status: 'idle' };
    case 'control':
      return isLive(state) ? applyControl(state, change.control) : state;
    case 'socket-closed':
      return isLive(state) ? scheduleRetry(state) : state;
    case 'retry':
      return state.status === 'reconnecting' ? { status: 'connecting', attempt: state.attempt } : state;
  }
}

export function needsReset(control: ServerControl): boolean {
  return control.type === 'attached' || control.type === 'started';
}
