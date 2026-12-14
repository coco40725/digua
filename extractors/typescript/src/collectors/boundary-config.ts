import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

export interface BoundaryMatcher {
  paths: string[] | undefined;
  pathNots: string[];
}

export interface BoundaryRule {
  name: string;
  comment: string | undefined;
  from: BoundaryMatcher;
  to: BoundaryMatcher;
}

export type BoundaryConfigRead =
  | { status: 'read'; configPath: string; rules: BoundaryRule[]; skippedRules: string[] }
  | { status: 'unreadable'; configPath: string; reason: string };

const CONFIG_NAMES = ['.dependency-cruiser.cjs', '.dependency-cruiser.js', '.dependency-cruiser.json'];
const EVALUATION_TIMEOUT_MS = 1000;
const MATCHER_KEYS = new Set(['path', 'pathNot']);
const OFF_SEVERITY = 'off';
const GROUP_REFERENCE = /\$\d/g;

interface RawRule {
  name?: unknown;
  comment?: unknown;
  severity?: unknown;
  from?: unknown;
  to?: unknown;
}

export function findBoundaryConfigPath(projectFolder: string, repositoryRoot: string): string | undefined {
  for (let folder = projectFolder; isInside(folder, repositoryRoot); folder = path.dirname(folder)) {
    const found = CONFIG_NAMES.map((name) => path.join(folder, name)).find((candidate) => fs.existsSync(candidate));

    if (found !== undefined || folder === repositoryRoot) {
      return found;
    }
  }

  return undefined;
}

export function readBoundaryConfig(configPath: string): BoundaryConfigRead {
  try {
    const forbidden = readForbiddenRules(configPath);
    const rules = forbidden.map(toBoundaryRule);

    return { status: 'read', configPath, rules: rules.filter((rule) => rule !== undefined), skippedRules: listSkippedNames(forbidden, rules) };
  } catch (error) {
    return { status: 'unreadable', configPath, reason: error instanceof Error ? error.message : String(error) };
  }
}

function isInside(folder: string, repositoryRoot: string): boolean {
  const relativePath = path.relative(repositoryRoot, folder);

  return !relativePath.startsWith('..') && !path.isAbsolute(relativePath);
}

function readForbiddenRules(configPath: string): RawRule[] {
  const text = fs.readFileSync(configPath, 'utf8');
  const exported: unknown = configPath.endsWith('.json') ? JSON.parse(text) : evaluateModule(text, configPath);
  const forbidden = (exported as { forbidden?: unknown } | undefined)?.forbidden;

  return Array.isArray(forbidden) ? (JSON.parse(JSON.stringify(forbidden)) as RawRule[]) : [];
}

function evaluateModule(text: string, configPath: string): unknown {
  const module = { exports: {} as unknown };
  const sandbox = { module, exports: module.exports };

  vm.runInNewContext(text, sandbox, { filename: configPath, timeout: EVALUATION_TIMEOUT_MS });

  return sandbox.module.exports;
}

function listSkippedNames(forbidden: readonly RawRule[], rules: readonly (BoundaryRule | undefined)[]): string[] {
  return forbidden.flatMap((rule, index) => (rules[index] === undefined ? [describeName(rule, index)] : []));
}

function describeName(rule: RawRule, index: number): string {
  return typeof rule.name === 'string' ? rule.name : `#${index + 1}`;
}

function toBoundaryRule(rule: RawRule, index: number): BoundaryRule | undefined {
  const from = toMatcher(rule.from);
  const to = toMatcher(rule.to);

  if (rule.severity === OFF_SEVERITY || from === undefined || to === undefined || (to.paths === undefined && to.pathNots.length === 0) || !hasValidPatterns([from, to])) {
    return undefined;
  }

  return { name: describeName(rule, index), comment: typeof rule.comment === 'string' ? rule.comment : undefined, from, to };
}

function hasValidPatterns(matchers: readonly BoundaryMatcher[]): boolean {
  const patterns = matchers.flatMap((matcher) => [...(matcher.paths ?? []), ...matcher.pathNots]);

  try {
    patterns.forEach((pattern) => new RegExp(pattern.replace(GROUP_REFERENCE, '')));

    return true;
  } catch {
    return false;
  }
}

function toMatcher(condition: unknown): BoundaryMatcher | undefined {
  const fields = (condition ?? {}) as Record<string, unknown>;

  if (typeof fields !== 'object' || Object.keys(fields).some((key) => !MATCHER_KEYS.has(key))) {
    return undefined;
  }

  return { paths: fields.path === undefined ? undefined : toTextList(fields.path), pathNots: toTextList(fields.pathNot) };
}

function toTextList(value: unknown): string[] {
  if (typeof value === 'string') {
    return [value];
  }

  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}
