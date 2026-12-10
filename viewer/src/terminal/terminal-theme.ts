import type { ITheme } from '@xterm/xterm';

export type TokenReader = (name: string) => string;

const SELECTION_ALPHA = '4d';

const ANSI_TOKENS: Record<string, string> = {
  black: 'subtle',
  red: 'write',
  green: 'added',
  yellow: 'database-ink',
  blue: 'accent',
  magenta: 'upstream',
  cyan: 'backend-ink',
  white: 'text',
  brightBlack: 'faint',
  brightRed: 'write',
  brightGreen: 'added',
  brightYellow: 'change',
  brightBlue: 'accent',
  brightMagenta: 'frontend-ink',
  brightCyan: 'backend-ink',
  brightWhite: 'ink-strong',
};

function addAlpha(color: string): string {
  return /^#[0-9a-f]{6}$/i.test(color) ? `${color}${SELECTION_ALPHA}` : color;
}

export function buildTerminalTheme(readToken: TokenReader): ITheme {
  const ansi = Object.fromEntries(Object.entries(ANSI_TOKENS).map(([slot, token]) => [slot, readToken(token)]));

  return {
    ...ansi,
    background: readToken('bg'),
    foreground: readToken('ink'),
    cursor: readToken('accent'),
    cursorAccent: readToken('bg'),
    selectionBackground: addAlpha(readToken('accent')),
    scrollbarSliderBackground: readToken('border-strong'),
    scrollbarSliderHoverBackground: readToken('card-edge'),
    scrollbarSliderActiveBackground: readToken('faint'),
  };
}
