export const THEME_COLORS = {
  accent: '#6cb6ff',
  upstream: '#c297ff',
  write: '#ef8077',
  problem: '#e275ad',
  line: '#768390',
  'database-line': '#7a6230',
  'external-line': '#4a5878',
} as const;

export type ThemeColor = keyof typeof THEME_COLORS;
