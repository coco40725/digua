import { describe, expect, it } from 'vitest';
import { describeTerminalStatus, needsReloadHint, readExitFailure } from './terminal-status';
import type { TerminalState } from './terminal-state';

const LAUNCH = { command: 'claude', directory: '/repo', presets: [] };
const exited = (code: number | null, signal: number | null, failure: string | null): TerminalState => ({ status: 'exited', ...LAUNCH, exit: { code, signal, failure } });

describe('終端機面板的狀態文字', () => {
  it('接上就是執行中，連線中和重連都算等待', () => {
    expect(describeTerminalStatus({ status: 'connected', ...LAUNCH })).toEqual({ tone: 'live', phrase: 'running', values: {} });
    expect(describeTerminalStatus({ status: 'choosing', presets: [] })).toEqual({ tone: 'waiting', phrase: 'choosing', values: {} });
    expect(describeTerminalStatus({ status: 'connecting', attempt: 0 }).tone).toBe('waiting');
    expect(describeTerminalStatus({ status: 'reconnecting', attempt: 1, delayMs: 500 }).phrase).toBe('reconnecting');
  });

  it('結束時先看啟動失敗，再看訊號，最後才是結束碼', () => {
    expect(describeTerminalStatus(exited(1, 9, 'not found')).phrase).toBe('failed');
    expect(describeTerminalStatus(exited(null, 9, null))).toEqual({ tone: 'ended', phrase: 'exitedSignal', values: { signal: 9 } });
    expect(describeTerminalStatus(exited(0, null, null))).toEqual({ tone: 'ended', phrase: 'exitedCode', values: { code: 0 } });
    expect(describeTerminalStatus(exited(null, null, null)).phrase).toBe('exited');
  });

  it('只有啟動失敗時才拿得到失敗原因', () => {
    expect(readExitFailure(exited(null, null, 'claude: not found'))).toBe('claude: not found');
    expect(readExitFailure(exited(0, null, null))).toBeNull();
    expect(readExitFailure({ status: 'connected', ...LAUNCH })).toBeNull();
  });

  it('連續重連三次以上才提示重新載入頁面，重試中的連線也算', () => {
    expect(needsReloadHint({ status: 'reconnecting', attempt: 2, delayMs: 1000 })).toBe(false);
    expect(needsReloadHint({ status: 'reconnecting', attempt: 3, delayMs: 2000 })).toBe(true);
    expect(needsReloadHint({ status: 'connecting', attempt: 4 })).toBe(true);
    expect(needsReloadHint({ status: 'connecting', attempt: 0 })).toBe(false);
    expect(needsReloadHint({ status: 'connected', ...LAUNCH })).toBe(false);
  });
});
