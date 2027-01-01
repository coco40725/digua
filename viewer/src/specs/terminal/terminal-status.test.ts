import { describe, expect, it } from 'vitest';
import { describeTerminalStatus, needsReloadHint, readExitFailure } from '../../terminal/terminal-status';
import type { TerminalState } from '../../terminal/terminal-state';

const LAUNCH = { command: 'claude', directory: '/repo', presets: [] };
const exited = (code: number | null, signal: number | null, failure: string | null): TerminalState => ({ status: 'exited', ...LAUNCH, exit: { code, signal, failure } });

describe('功能：終端機面板', () => {
  describe('規則：狀態文字寫出終端機現在怎麼了：等待選擇、執行中、重新連線中、已結束', () => {
    it('接上寫執行中，還沒選指令寫等待選擇，斷線寫重新連線中', () => {
      expect(describeTerminalStatus({ status: 'connected', ...LAUNCH })).toEqual({ tone: 'live', phrase: 'running', values: {} });
      expect(describeTerminalStatus({ status: 'choosing', presets: [] })).toEqual({ tone: 'waiting', phrase: 'choosing', values: {} });
      expect(describeTerminalStatus({ status: 'connecting', attempt: 0 }).tone).toBe('waiting');
      expect(describeTerminalStatus({ status: 'reconnecting', attempt: 1, delayMs: 500 }).phrase).toBe('reconnecting');
    });
  });

  describe('規則：程式結束時寫出原因，可以重新啟動', () => {
    it('啟動失敗就寫失敗，被訊號 9 停掉就寫訊號，正常結束就寫結束碼 0', () => {
      expect(describeTerminalStatus(exited(1, 9, 'not found')).phrase).toBe('failed');
      expect(describeTerminalStatus(exited(null, 9, null))).toEqual({ tone: 'ended', phrase: 'exitedSignal', values: { signal: 9 } });
      expect(describeTerminalStatus(exited(0, null, null))).toEqual({ tone: 'ended', phrase: 'exitedCode', values: { code: 0 } });
      expect(describeTerminalStatus(exited(null, null, null)).phrase).toBe('exited');
    });

    it('找不到 claude 時拿得到原因，正常結束時沒有', () => {
      expect(readExitFailure(exited(null, null, 'claude: not found'))).toBe('claude: not found');
      expect(readExitFailure(exited(0, null, null))).toBeNull();
      expect(readExitFailure({ status: 'connected', ...LAUNCH })).toBeNull();
    });
  });

  describe('規則：連續重連 3 次還連不上，就提示重新載入頁面', () => {
    it('第 2 次還不提示，第 3 次才提示', () => {
      expect(needsReloadHint({ status: 'reconnecting', attempt: 2, delayMs: 1000 })).toBe(false);
      expect(needsReloadHint({ status: 'reconnecting', attempt: 3, delayMs: 2000 })).toBe(true);
      expect(needsReloadHint({ status: 'connecting', attempt: 4 })).toBe(true);
      expect(needsReloadHint({ status: 'connecting', attempt: 0 })).toBe(false);
      expect(needsReloadHint({ status: 'connected', ...LAUNCH })).toBe(false);
    });
  });
});
