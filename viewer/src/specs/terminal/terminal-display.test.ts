import { describe, expect, it } from 'vitest';
import { describeDirectoryName, describeTerminalCommand, shortenTerminalCommand } from '../../terminal/terminal-display';

const PRESETS = [
  { id: 'agy', label: 'Antigravity (agy)', command: 'agy --effort low', installed: true },
  { id: 'claude', label: 'Claude Code', command: 'claude', installed: true },
  { id: 'shell', label: 'Shell', command: '/bin/bash', installed: true },
];

describe('功能：終端機面板', () => {
  describe('規則：指令顯示好讀的名字，藏起 digua 自己加的參數，使用者自己帶的留著', () => {
    it('`claude --model opus --plugin-dir …` 只寫 `claude --model opus`；自己加的 `--add-dir /work/other-repo` 照寫', () => {
      expect(shortenTerminalCommand('agy --mode auto --add-dir /cache/digua/serve/7/agy-workspace --add-dir /home/u/.cache/digua --add-dir /repo/target/release')).toBe('agy --mode auto');
      expect(shortenTerminalCommand('claude --model opus --plugin-dir /cache/digua/serve/7/claude-plugin')).toBe('claude --model opus');
      expect(shortenTerminalCommand('agy --add-dir /work/other-repo')).toBe('agy --add-dir /work/other-repo');
    });

    it('`agy` 寫成「Antigravity (agy)」，`/bin/bash` 寫成「Shell」，不認得的 `zsh -l` 照寫', () => {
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

    it('`/home/coco/digua/` 只寫 digua', () => {
      expect(describeDirectoryName('/home/coco/digua/')).toBe('digua');
      expect(describeDirectoryName('C:\\repo\\shop')).toBe('shop');
    });
  });
});
