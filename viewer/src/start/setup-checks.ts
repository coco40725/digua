import type { ExtractorPaths, RuntimePaths } from './start-page';

export interface SetupCheck {
  id: string;
  name: string;
  available: boolean;
  found: string | null;
  purpose: string;
  hint: string | null;
}

export interface FoundDetail {
  version?: string;
  path?: string;
}

export interface SetupSection {
  kind: 'core' | 'languages';
  checks: SetupCheck[];
}

export interface EnvironmentRow {
  id: 'git' | 'csharp' | 'typescript';
  label: string;
  ready: boolean;
  value?: string;
  missingKey?: 'notFound' | 'noExtractor' | 'runtimeMissing';
  runtimeName?: string;
}

const LANGUAGE_IDS: ReadonlySet<string> = new Set(['dotnet', 'csharp-extractor', 'node', 'typescript-extractor']);
const VERSION_WITH_PATH = /^([^()]+?)\s*\((.+)\)$/;
const VERSION_NUMBER = /\b(\d+\.\d+(?:\.\d+)?)\b/;

const asText = (value: unknown) => (typeof value === 'string' ? value : null);

function parseCheck(value: unknown): SetupCheck | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }

  const fields = value as Record<string, unknown>;
  const id = asText(fields.id);

  return id === null ? undefined : { id, name: asText(fields.name) ?? id, available: fields.available === true, found: asText(fields.found), purpose: asText(fields.purpose) ?? '', hint: asText(fields.hint) };
}

export function parseSetupChecks(text: string): SetupCheck[] {
  const fields = JSON.parse(text) as { checks?: unknown };
  const checks = Array.isArray(fields.checks) ? fields.checks : [];

  return checks.map(parseCheck).filter((check): check is SetupCheck => check !== undefined);
}

export function extractShortVersion(found: string | null): string | undefined {
  if (found === null) return undefined;

  return VERSION_NUMBER.exec(found)?.[1];
}

export function splitFoundDetail(found: string | null): FoundDetail {
  if (found === null) return {};

  const matched = VERSION_WITH_PATH.exec(found.trim());

  if (matched !== null) {
    return { version: matched[1]?.trim(), path: matched[2]?.trim() };
  }

  const version = extractShortVersion(found);

  return version === undefined ? { path: found } : { version };
}

export function countMissingChecks(checks: readonly SetupCheck[]): number {
  return checks.filter((check) => !check.available).length;
}

export function groupSetupChecks(checks: readonly SetupCheck[]): SetupSection[] {
  const core = checks.filter((check) => !LANGUAGE_IDS.has(check.id));
  const languages = checks.filter((check) => LANGUAGE_IDS.has(check.id));

  return [
    ...(core.length > 0 ? [{ kind: 'core' as const, checks: core }] : []),
    ...(languages.length > 0 ? [{ kind: 'languages' as const, checks: languages }] : []),
  ];
}

function buildLanguageRow(
  config: { id: 'csharp' | 'typescript'; label: string; runtimeName: string; prefix: string },
  state: { hasExtractor: boolean; hasRuntime: boolean; version?: string },
): EnvironmentRow {
  if (!state.hasExtractor) {
    return { id: config.id, label: config.label, ready: false, missingKey: 'noExtractor' };
  }

  if (!state.hasRuntime) {
    return { id: config.id, label: config.label, ready: false, missingKey: 'runtimeMissing', runtimeName: config.runtimeName };
  }

  return { id: config.id, label: config.label, ready: true, value: state.version ? `${config.prefix} ${state.version}` : config.runtimeName };
}

export function buildEnvironmentRows(
  checks: readonly SetupCheck[],
  extractors: ExtractorPaths | undefined,
  runtimes: RuntimePaths | undefined,
): EnvironmentRow[] {
  const byId = new Map(checks.map((check) => [check.id, check]));
  const gitCheck = byId.get('git');
  const dotnetCheck = byId.get('dotnet');
  const nodeCheck = byId.get('node');
  const csharpCheck = byId.get('csharp-extractor');
  const typescriptCheck = byId.get('typescript-extractor');
  const gitRow: EnvironmentRow[] = gitCheck === undefined
    ? []
    : [{ id: 'git', label: 'git', ready: gitCheck.available, value: extractShortVersion(gitCheck.found), missingKey: gitCheck.available ? undefined : 'notFound' }];

  return [
    ...gitRow,
    buildLanguageRow(
      { id: 'csharp', label: 'C#', runtimeName: 'dotnet', prefix: '.NET' },
      { hasExtractor: csharpCheck ? csharpCheck.available : Boolean(extractors?.csharp), hasRuntime: dotnetCheck ? dotnetCheck.available : Boolean(runtimes?.dotnet), version: extractShortVersion(dotnetCheck?.found ?? null) },
    ),
    buildLanguageRow(
      { id: 'typescript', label: 'TypeScript', runtimeName: 'node', prefix: 'Node' },
      { hasExtractor: typescriptCheck ? typescriptCheck.available : Boolean(extractors?.typescript), hasRuntime: nodeCheck ? nodeCheck.available : Boolean(runtimes?.node), version: extractShortVersion(nodeCheck?.found ?? null) },
    ),
  ];
}
