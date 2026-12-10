export const THEME_COLORS = {
  accent: '#6cb6ff',
  upstream: '#c297ff',
  write: '#ef8077',
  line: '#768390',
  'database-line': '#7a6230',
} as const;

export type ThemeColor = keyof typeof THEME_COLORS;
