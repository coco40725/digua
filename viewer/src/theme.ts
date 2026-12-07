export type ThemeName = 'light' | 'dark';

export interface ThemeColors {
  canvas: string;
  text: string;
  mutedText: string;
  nodeBorder: string;
  edge: string;
  summaryEdge: string;
  requestEdge: string;
  writeEdge: string;
  changed: string;
  focus: string;
  labelBackground: string;
  layers: Record<string, string>;
}

const LIGHT: ThemeColors = {
  canvas: '#f8fafc',
  text: '#0f172a',
  mutedText: '#475569',
  nodeBorder: '#94a3b8',
  edge: '#94a3b8',
  summaryEdge: '#64748b',
  requestEdge: '#7c3aed',
  writeEdge: '#dc2626',
  changed: '#ea580c',
  focus: '#0284c7',
  labelBackground: '#f8fafc',
  layers: { page: '#dbeafe', frontend: '#e0e7ff', request: '#ede9fe', 'backend-entry': '#dcfce7', backend: '#f1f5f9', table: '#fef3c7', overflow: '#ffffff' },
};

const DARK: ThemeColors = {
  canvas: '#0f172a',
  text: '#f8fafc',
  mutedText: '#94a3b8',
  nodeBorder: '#475569',
  edge: '#64748b',
  summaryEdge: '#94a3b8',
  requestEdge: '#a78bfa',
  writeEdge: '#f87171',
  changed: '#fb923c',
  focus: '#38bdf8',
  labelBackground: '#0f172a',
  layers: { page: '#1e3a5f', frontend: '#272f52', request: '#3b2a5c', 'backend-entry': '#14532d', backend: '#1e293b', table: '#4a3a14', overflow: '#0f172a' },
};

export function findInitialTheme(): ThemeName {
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export function readThemeColors(theme: ThemeName): ThemeColors {
  return theme === 'dark' ? DARK : LIGHT;
}

export function applyTheme(theme: ThemeName): void {
  document.documentElement.dataset.theme = theme;
}
