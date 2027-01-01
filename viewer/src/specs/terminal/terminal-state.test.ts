import { describe, expect, it } from 'vitest';
import type { ServerControl } from '../../terminal/terminal-protocol';
import { advanceTerminalState, computeRetryDelay, createTerminalState, type TerminalChange, type TerminalState } from '../../terminal/terminal-state';

const PRESETS = [{ id: 'codex', label: 'Codex CLI', command: 'codex', installed: true }];
const ATTACHED: ServerControl = { type: 'attached', command: 'claude', directory: '/repo', exit: null, presets: PRESETS };
const WAITING: ServerControl = { type: 'attached', command: '', directory: null, exit: null, presets: PRESETS };
const EXIT = { code: 3, signal: null, failure: null };

const replay = (start: TerminalState, changes: TerminalChange[]) => changes.reduce(advanceTerminalState, start);
const control = (sent: ServerControl): TerminalChange => ({ kind: 'control', control: sent });

describe('功能：終端機面板', () => {
  describe('規則：不是 `digua serve` 的主視窗就沒有終端機', () => {
    it('直接打開 `report.html`，不管怎麼操作都不會變成可用', () => {
      const start = createTerminalState(false);
      const changes: TerminalChange[] = [{ kind: 'open' }, control(ATTACHED), { kind: 'socket-closed' }, { kind: 'retry' }, { kind: 'close' }];

      expect(replay(start, changes)).toEqual({ status: 'unavailable' });
    });
  });

  describe('規則：狀態文字寫出終端機現在怎麼了：等待選擇、執行中、重新連線中、已結束', () => {
    it('伺服器說接上了才算連上，這時知道跑的是 claude、在 `/repo`', () => {
      const connecting = replay(createTerminalState(true), [{ kind: 'open' }]);

      expect(connecting).toEqual({ status: 'connecting', attempt: 0 });
      expect(advanceTerminalState(connecting, control(ATTACHED))).toEqual({ status: 'connected', command: 'claude', directory: '/repo', presets: PRESETS });
    });

    it('沒設定要跑什麼就先讓人選，選了 codex 才算連上', () => {
      const choosing = replay(createTerminalState(true), [{ kind: 'open' }, control(WAITING)]);
      const started = advanceTerminalState(choosing, control({ type: 'started', command: 'codex', directory: '/repo' }));

      expect(choosing).toEqual({ status: 'choosing', presets: PRESETS });
      expect(started).toEqual({ status: 'connected', command: 'codex', directory: '/repo', presets: PRESETS });
    });
  });

  describe('規則：程式結束時寫出原因，可以重新啟動', () => {
    it('接上時程式早就跑完了，直接顯示已結束和結束碼 3', () => {
      const attachedExited: ServerControl = { ...ATTACHED, exit: EXIT } as ServerControl;

      expect(replay(createTerminalState(true), [{ kind: 'open' }, control(attachedExited)])).toEqual({
        status: 'exited', command: 'claude', directory: '/repo', exit: EXIT, presets: PRESETS,
      });
    });

    it('程式結束後重新啟動，狀態回到連上，目錄換成新的', () => {
      const exited = replay(createTerminalState(true), [{ kind: 'open' }, control(ATTACHED), control({ type: 'exited', exit: EXIT })]);
      const started = advanceTerminalState(exited, control({ type: 'started', command: 'claude', directory: '/other' }));

      expect(exited).toMatchObject({ status: 'exited', exit: EXIT });
      expect(started).toEqual({ status: 'connected', command: 'claude', directory: '/other', presets: PRESETS });
    });
  });

  describe('規則：斷線會自動重連，等待時間逐次加倍，最多 10 秒', () => {
    it('依序等 0.5、1、2、4、8、10 秒', () => {
      const connected = replay(createTerminalState(true), [{ kind: 'open' }, control(ATTACHED)]);
      const firstRetry = advanceTerminalState(connected, { kind: 'socket-closed' });
      const secondRetry = replay(firstRetry, [{ kind: 'retry' }, { kind: 'socket-closed' }]);

      expect(firstRetry).toEqual({ status: 'reconnecting', attempt: 1, delayMs: 500 });
      expect(secondRetry).toEqual({ status: 'reconnecting', attempt: 2, delayMs: 1000 });
      expect([1, 2, 3, 4, 5, 6, 20].map(computeRetryDelay)).toEqual([500, 1000, 2000, 4000, 8000, 10_000, 10_000]);
    });

    it('連上之後又斷，重新從 0.5 秒開始等', () => {
      const reconnected = replay(createTerminalState(true), [
        { kind: 'open' }, { kind: 'socket-closed' }, { kind: 'retry' }, { kind: 'socket-closed' }, { kind: 'retry' }, control(ATTACHED),
      ]);

      expect(advanceTerminalState(reconnected, { kind: 'socket-closed' })).toEqual({ status: 'reconnecting', attempt: 1, delayMs: 500 });
    });

    it('自己關掉之後才收到斷線，不會重連', () => {
      const closed = replay(createTerminalState(true), [{ kind: 'open' }, control(ATTACHED), { kind: 'close' }]);

      expect(closed).toEqual({ status: 'idle' });
      expect(advanceTerminalState(closed, { kind: 'socket-closed' })).toEqual({ status: 'idle' });
    });
  });
});
