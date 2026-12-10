import type { EdgeModel } from '../view-data/card-model';
import { THEME_COLORS } from './theme-tokens';

export interface EdgeLine {
  dash?: string;
  width: number;
}

export interface EdgeStyle {
  stroke: string;
  strokeWidth: string;
  strokeDasharray?: string;
}

const PLAIN_LINE: EdgeLine = { width: 1.5 };
const FOCUSED_EXTRA_WIDTH = 1;
const DATABASE_KINDS = new Set(['foreign-key', 'structure']);

const EDGE_LINES: Record<string, EdgeLine> = {
  calls: PLAIN_LINE,
  external: PLAIN_LINE,
  references: { dash: '7 2 1 2', width: 1.5 },
  requests: { width: 2.25 },
  renders: { dash: '9 3', width: 1.5 },
  implements: { dash: '2 3', width: 1.5 },
  overrides: { dash: '2 3', width: 1.5 },
  reads: { dash: '5 4', width: 1.5 },
  writes: { width: 3 },
  maps: { dash: '1 4', width: 1.75 },
  'foreign-key': { dash: '3 4', width: 1.25 },
  structure: { dash: '3 4', width: 1.25 },
};

export function findEdgeLine(kind: string): EdgeLine {
  return EDGE_LINES[kind] ?? PLAIN_LINE;
}

export function describeEdgeClass(edge: EdgeModel): string {
  return [`edge-${edge.kind}`, edge.focused ? 'is-focused' : '', edge.trace ? `trace-${edge.trace}` : '', edge.dimmed ? 'is-dimmed' : '', edge.affected ? 'is-affected' : ''].filter(Boolean).join(' ');
}

export function findEdgeColor(edge: EdgeModel): string {
  if (edge.focused) {
    return edge.trace === 'up' ? THEME_COLORS.upstream : THEME_COLORS.accent;
  }

  return DATABASE_KINDS.has(edge.kind) ? THEME_COLORS['database-line'] : THEME_COLORS.line;
}

export function describeEdgeStyle(edge: EdgeModel): EdgeStyle {
  const line = findEdgeLine(edge.kind);
  const isEmphasized = edge.focused || edge.affected === true;
  const width = line.width + (isEmphasized ? FOCUSED_EXTRA_WIDTH : 0);

  return { stroke: findEdgeColor(edge), strokeWidth: String(width), ...(line.dash ? { strokeDasharray: line.dash } : {}) };
}
