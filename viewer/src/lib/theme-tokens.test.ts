import { describe, expect, it } from 'vitest';
import { sourceFiles } from '../test/sourceFiles';
import { THEME_COLORS } from './theme-tokens';

describe('THEME_COLORS', () => {
  it('跟 theme.css 的同名變數一樣', () => {
    const themeCss = sourceFiles().find((file) => file.path === 'src/styles/theme.css')?.text ?? '';
    const declared = Object.keys(THEME_COLORS).map((name) => themeCss.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6});`))?.[1]);

    expect(declared).toEqual(Object.values(THEME_COLORS));
  });
});
