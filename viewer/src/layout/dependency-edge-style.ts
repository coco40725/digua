import type { DependencyTone } from './dependency-canvas';
import { THEME_COLORS } from './theme-tokens';

export interface DependencyLine {
  color: string;
  width: number;
  dash?: string;
}

const DEPENDENCY_LINES: Record<DependencyTone, DependencyLine> = {
  plain: { color: THEME_COLORS.line, width: 1.5 },
  external: { color: THEME_COLORS.line, width: 1.5, dash: '5 4' },
  cycle: { color: THEME_COLORS.problem, width: 2, dash: '8 3 2 3' },
  violation: { color: THEME_COLORS.problem, width: 2.5 },
};

export function findDependencyLine(tone: DependencyTone): DependencyLine {
  return DEPENDENCY_LINES[tone];
}
