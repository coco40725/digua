import type { NodeLayer } from './report-model.ts';

export type ThemeName = 'light' | 'dark';

export interface ThemeColors {
  canvas: string;
  text: string;
  mutedText: string;
  edge: string;
  requestEdge: string;
  writeEdge: string;
  changed: string;
  path: string;
  layers: Record<NodeLayer, string>;
}

const LIGHT: ThemeColors = {
  canvas: '#f7f7f5',
  text: '#1f2328',
  mutedText: '#6b7280',
  edge: '#a3a8b0',
  requestEdge: '#7c3aed',
  writeEdge: '#dc2626',
  changed: '#ea580c',
  path: '#0ea5e9',
  layers: { page: '#dbeafe', frontend: '#e0e7ff', request: '#ede9fe', 'backend-entry': '#dcfce7', backend: '#f1f5f9', table: '#fef3c7' },
};

const DARK: ThemeColors = {
  canvas: '#16181d',
  text: '#e6e8eb',
  mutedText: '#9aa3ad',
  edge: '#4b5260',
  requestEdge: '#a78bfa',
  writeEdge: '#f87171',
  changed: '#fb923c',
  path: '#38bdf8',
  layers: { page: '#1e3a5f', frontend: '#2a2f5a', request: '#3b2a5c', 'backend-entry': '#1f4630', backend: '#2a2f38', table: '#4a3a14' },
};

export function findInitialTheme(): ThemeName {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function readThemeColors(theme: ThemeName): ThemeColors {
  return theme === 'dark' ? DARK : LIGHT;
}

export function applyTheme(theme: ThemeName): void {
  document.documentElement.dataset.theme = theme;
}
