import { describe, expect, it } from 'vitest';
import { buildTerminalTheme } from './terminal-theme';

const TOKENS: Record<string, string> = { bg: '#1c2128', ink: '#c5d1de', accent: '#6cb6ff', write: '#ef8077', 'ink-strong': '#e6edf3' };
const readToken = (name: string) => TOKENS[name] ?? '#000000';

describe('不是規則：結構防線', () => {
  it('底色、文字、游標都取自畫面的色票', () => {
    const theme = buildTerminalTheme(readToken);

    expect(theme.background).toBe('#1c2128');
    expect(theme.foreground).toBe('#c5d1de');
    expect(theme.cursor).toBe('#6cb6ff');
    expect(theme.red).toBe('#ef8077');
    expect(theme.brightWhite).toBe('#e6edf3');
  });
});

describe('不是規則：計算細節', () => {
  it('選取用半透明的亮藍，讀到的不是六位色碼就原樣用', () => {
    expect(buildTerminalTheme(readToken).selectionBackground).toBe('#6cb6ff4d');
    expect(buildTerminalTheme(() => 'rgb(1 2 3)').selectionBackground).toBe('rgb(1 2 3)');
  });
});
