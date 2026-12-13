import { describe, expect, it } from 'vitest';
import type { ServerControl } from './terminal-protocol';
import { advanceTerminalState, computeRetryDelay, createTerminalState, type TerminalChange, type TerminalState } from './terminal-state';

const PRESETS = [{ id: 'codex', label: 'Codex CLI', command: 'codex', installed: true }];
const ATTACHED: ServerControl = { type: 'attached', command: 'claude', directory: '/repo', exit: null, presets: PRESETS };
const WAITING: ServerControl = { type: 'attached', command: '', directory: null, exit: null, presets: PRESETS };
const EXIT = { code: 3, signal: null, failure: null };

const replay = (start: TerminalState, changes: TerminalChange[]) => changes.reduce(advanceTerminalState, start);
const control = (sent: ServerControl): TerminalChange => ({ kind: 'control', control: sent });

describe('終端機連線的狀態', () => {
  it('頁面裡沒有 token（直接打開 report.html）就一直是 unavailable，什麼都改不了它', () => {
    const start = createTerminalState(false);
    const changes: TerminalChange[] = [{ kind: 'open' }, control(ATTACHED), { kind: 'socket-closed' }, { kind: 'retry' }, { kind: 'close' }];

    expect(replay(start, changes)).toEqual({ status: 'unavailable' });
  });

  it('打開之後先是 connecting，收到 attached 才算 connected，帶著指令和目錄', () => {
    const connecting = replay(createTerminalState(true), [{ kind: 'open' }]);

    expect(connecting).toEqual({ status: 'connecting', attempt: 0 });
    expect(advanceTerminalState(connecting, control(ATTACHED))).toEqual({ status: 'connected', command: 'claude', directory: '/repo', presets: PRESETS });
  });

  it('沒有預設指令時會先進入 choosing，收到 started 才變成 connected 並保留 presets', () => {
    const choosing = replay(createTerminalState(true), [{ kind: 'open' }, control(WAITING)]);
    const started = advanceTerminalState(choosing, control({ type: 'started', command: 'codex', directory: '/repo' }));

    expect(choosing).toEqual({ status: 'choosing', presets: PRESETS });
    expect(started).toEqual({ status: 'connected', command: 'codex', directory: '/repo', presets: PRESETS });
  });

  it('接上時程式已經結束，直接是 exited，帶結束碼', () => {
    const attachedExited: ServerControl = { ...ATTACHED, exit: EXIT } as ServerControl;

    expect(replay(createTerminalState(true), [{ kind: 'open' }, control(attachedExited)])).toEqual({
      status: 'exited', command: 'claude', directory: '/repo', exit: EXIT, presets: PRESETS,
    });
  });

  it('程式結束是 exited，重新啟動之後回到 connected', () => {
    const exited = replay(createTerminalState(true), [{ kind: 'open' }, control(ATTACHED), control({ type: 'exited', exit: EXIT })]);
    const started = advanceTerminalState(exited, control({ type: 'started', command: 'claude', directory: '/other' }));

    expect(exited).toMatchObject({ status: 'exited', exit: EXIT });
    expect(started).toEqual({ status: 'connected', command: 'claude', directory: '/other', presets: PRESETS });
  });

  it('連線斷掉就排重連，每次失敗等兩倍久，最多 10 秒', () => {
    const connected = replay(createTerminalState(true), [{ kind: 'open' }, control(ATTACHED)]);
    const firstRetry = advanceTerminalState(connected, { kind: 'socket-closed' });
    const secondRetry = replay(firstRetry, [{ kind: 'retry' }, { kind: 'socket-closed' }]);

    expect(firstRetry).toEqual({ status: 'reconnecting', attempt: 1, delayMs: 500 });
    expect(secondRetry).toEqual({ status: 'reconnecting', attempt: 2, delayMs: 1000 });
    expect([1, 2, 3, 4, 5, 6, 20].map(computeRetryDelay)).toEqual([500, 1000, 2000, 4000, 8000, 10_000, 10_000]);
  });

  it('重連成功之後下一次斷線又從第一次重試算起', () => {
    const reconnected = replay(createTerminalState(true), [
      { kind: 'open' }, { kind: 'socket-closed' }, { kind: 'retry' }, { kind: 'socket-closed' }, { kind: 'retry' }, control(ATTACHED),
    ]);

    expect(advanceTerminalState(reconnected, { kind: 'socket-closed' })).toEqual({ status: 'reconnecting', attempt: 1, delayMs: 500 });
  });

  it('頁面自己關掉連線就回到 idle，之後的斷線不再排重連', () => {
    const closed = replay(createTerminalState(true), [{ kind: 'open' }, control(ATTACHED), { kind: 'close' }]);

    expect(closed).toEqual({ status: 'idle' });
    expect(advanceTerminalState(closed, { kind: 'socket-closed' })).toEqual({ status: 'idle' });
  });

  it('伺服器回的 error 不改狀態', () => {
    const connected = replay(createTerminalState(true), [{ kind: 'open' }, control(ATTACHED)]);

    expect(advanceTerminalState(connected, control({ type: 'error', message: 'bad' }))).toBe(connected);
  });
});
