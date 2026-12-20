import type { LegendMark } from '../filter/legend-entries';
import type { EdgeModel } from '../view-data/card-model';
import type { DependencyTone } from './dependency-canvas';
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

export interface EdgeVisual {
  color: string;
  width: number;
  dash?: string;
  animated: boolean;
}

export type EdgeDirection = 'up' | 'down';

const PLAIN_LINE: EdgeLine = { width: 1.5 };
const INDIRECT_LINE: EdgeLine = { dash: '5 4', width: 1.5 };
const WRITE_LINE: EdgeLine = { width: 2.5 };
const RUNS_LINE: EdgeLine = { dash: '2 3', width: 2 };
const FOCUSED_EXTRA_WIDTH = 1;
const DATABASE_KINDS = new Set(['foreign-key', 'structure']);
const DEPENDENCY_PREFIX = 'dependency-';

const EDGE_LINES: Record<string, EdgeLine> = {
  calls: PLAIN_LINE,
  requests: PLAIN_LINE,
  external: PLAIN_LINE,
  reads: PLAIN_LINE,
  renders: PLAIN_LINE,
  implements: INDIRECT_LINE,
  overrides: INDIRECT_LINE,
  references: INDIRECT_LINE,
  maps: INDIRECT_LINE,
  writes: WRITE_LINE,
  runs: RUNS_LINE,
  'foreign-key': { dash: '3 4', width: 1.25 },
  relation: { width: 1 },
  structure: { dash: '3 4', width: 1.25 },
};

const DEPENDENCY_LINES: Record<DependencyTone, Omit<EdgeVisual, 'animated'>> = {
  plain: { color: THEME_COLORS.line, width: 1.5 },
  external: { color: THEME_COLORS.line, width: 1.5, dash: '5 4' },
  violation: { color: THEME_COLORS.problem, width: 2.5 },
};

export function findEdgeLine(kind: string): EdgeLine {
  return EDGE_LINES[kind] ?? PLAIN_LINE;
}

function findTraceColor(direction: EdgeDirection): string {
  return direction === 'up' ? THEME_COLORS.upstream : THEME_COLORS.accent;
}

export function describeEdgeClass(edge: EdgeModel): string {
  return [`edge-${edge.kind}`, edge.focused ? 'is-focused' : '', edge.trace ? `trace-${edge.trace}` : '', edge.dimmed ? 'is-dimmed' : '', edge.affected ? 'is-affected' : ''].filter(Boolean).join(' ');
}

function findRestColor(kind: string): string {
  if (kind === 'writes') {
    return THEME_COLORS.write;
  }

  return DATABASE_KINDS.has(kind) ? THEME_COLORS['database-line'] : THEME_COLORS.line;
}

export function findEdgeColor(edge: EdgeModel): string {
  if (edge.kind === 'writes') {
    return THEME_COLORS.write;
  }

  if (edge.focused) {
    return findTraceColor(edge.trace === 'up' ? 'up' : 'down');
  }

  return findRestColor(edge.kind);
}

export function describeEdgeStyle(edge: EdgeModel): EdgeStyle {
  const line = findEdgeLine(edge.kind);
  const isEmphasized = edge.focused || edge.affected === true;
  const width = line.width + (isEmphasized ? FOCUSED_EXTRA_WIDTH : 0);

  return { stroke: findEdgeColor(edge), strokeWidth: String(width), ...(line.dash ? { strokeDasharray: line.dash } : {}) };
}

export function describeDependencyEdgeVisual(tone: DependencyTone, direction?: EdgeDirection): EdgeVisual {
  const base = DEPENDENCY_LINES[tone];

  if (direction === undefined) {
    return { ...base, animated: false };
  }

  const color = tone === 'violation' ? THEME_COLORS.problem : findTraceColor(direction);

  return { color, width: base.width + FOCUSED_EXTRA_WIDTH, dash: base.dash, animated: true };
}

export function findLegendLine(mark: LegendMark): EdgeVisual {
  if (mark === 'line-upstream') {
    return { color: findTraceColor('up'), width: PLAIN_LINE.width + FOCUSED_EXTRA_WIDTH, animated: true };
  }

  if (mark === 'line-downstream') {
    return { color: findTraceColor('down'), width: PLAIN_LINE.width + FOCUSED_EXTRA_WIDTH, animated: true };
  }

  if (mark.startsWith(DEPENDENCY_PREFIX)) {
    const base = DEPENDENCY_LINES[mark.slice(DEPENDENCY_PREFIX.length) as DependencyTone];

    return { ...base, animated: false };
  }

  const kind = mark.slice('line-'.length);

  return { ...findEdgeLine(kind), color: findRestColor(kind), animated: false };
}
