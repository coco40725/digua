import { describe, expect, it } from 'vitest';
import { describeDirectoryName, describeTerminalCommand, shortenTerminalCommand } from './terminal-display';

const PRESETS = [
  { id: 'agy', label: 'Antigravity (agy)', command: 'agy --effort low', installed: true },
  { id: 'claude', label: 'Claude Code', command: 'claude', installed: true },
  { id: 'shell', label: 'Shell', command: '/bin/bash', installed: true },
];

describe('終端機指令顯示名稱', () => {
  it('會隱藏 serve 自動掛載的內部 skill 路徑參數，保留使用者自己帶的參數', () => {
    expect(shortenTerminalCommand('agy --mode auto --add-dir /cache/digua/serve/7/agy-workspace --add-dir /home/u/.cache/digua --add-dir /repo/target/release')).toBe('agy --mode auto');
    expect(shortenTerminalCommand('claude --model opus --plugin-dir /cache/digua/serve/7/claude-plugin')).toBe('claude --model opus');
    expect(shortenTerminalCommand('agy --add-dir /work/other-repo')).toBe('agy --add-dir /work/other-repo');
  });

  it('依 preset 對出好讀的名稱與是否為 agent', () => {
    expect(describeTerminalCommand('agy --add-dir /cache/agy-workspace', PRESETS)).toEqual({
      label: 'Antigravity (agy)',
      command: 'agy',
      isAgent: true,
    });
    expect(describeTerminalCommand('/bin/bash', PRESETS)).toEqual({
      label: 'Shell',
      command: '/bin/bash',
      isAgent: false,
    });
    expect(describeTerminalCommand('zsh -l', PRESETS)).toEqual({
      label: 'zsh -l',
      command: 'zsh -l',
      isAgent: false,
    });
  });

  it('只擷取工作目錄的最後一層資料夾名', () => {
    expect(describeDirectoryName('/home/coco/digua/')).toBe('digua');
    expect(describeDirectoryName('C:\\repo\\shop')).toBe('shop');
  });
});
