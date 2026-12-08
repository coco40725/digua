import type { EdgeModel } from './card-model';
import { THEME_COLORS, type ThemeColor } from './theme-tokens';

const EDGE_COLORS: Record<string, ThemeColor> = {
  writes: 'write',
  'foreign-key': 'database-line',
  structure: 'database-line',
};

export function describeEdgeClass(edge: EdgeModel): string {
  return [`edge-${edge.kind}`, edge.focused ? 'is-focused' : '', edge.trace ? `trace-${edge.trace}` : '', edge.dimmed ? 'is-dimmed' : '', edge.affected ? 'is-affected' : ''].filter(Boolean).join(' ');
}

export function findEdgeColor(edge: EdgeModel): string {
  if (edge.focused && edge.kind !== 'writes') {
    return edge.trace === 'up' ? THEME_COLORS.upstream : THEME_COLORS.accent;
  }

  return THEME_COLORS[EDGE_COLORS[edge.kind] ?? 'line'];
}
