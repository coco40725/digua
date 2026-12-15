import path from 'node:path';
import ts from 'typescript';
import { listInferredSourceFiles, type ProjectCandidate } from './project-discovery.ts';
import { PLATFORM_TYPES_FILE_NAME, PLATFORM_TYPES_TEXT } from './platform-types.ts';
import { UTILITY_TYPES_FILE_NAME, UTILITY_TYPES_TEXT } from './utility-types.ts';

export interface ProjectProgram {
  configPath: string;
  program: ts.Program;
  referencedConfigPaths: string[];
}

const EMBEDDED_FILES: ReadonlyMap<string, string> = new Map([
  [UTILITY_TYPES_FILE_NAME, UTILITY_TYPES_TEXT],
  [PLATFORM_TYPES_FILE_NAME, PLATFORM_TYPES_TEXT],
]);

const ANALYSIS_OPTIONS: ts.CompilerOptions = { noLib: true, types: [], noEmit: true, skipLibCheck: true };

const INFERRED_OPTIONS: ts.CompilerOptions = {
  allowJs: true,
  jsx: ts.JsxEmit.Preserve,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  target: ts.ScriptTarget.ESNext,
};

export function createProjectProgram(candidate: ProjectCandidate): ProjectProgram {
  if (candidate.kind === 'inferred') {
    const rootNames = listInferredSourceFiles(candidate.path);
    const program = createAnalysisProgram(rootNames, { ...INFERRED_OPTIONS, ...ANALYSIS_OPTIONS });

    return { configPath: path.join(candidate.path, 'package.json'), program, referencedConfigPaths: [] };
  }

  return createConfiguredProgram(candidate.path);
}

function createConfiguredProgram(configPath: string): ProjectProgram {
  const configFile = ts.readConfigFile(configPath, (fileName) => ts.sys.readFile(fileName));

  if (configFile.error !== undefined) {
    throw new Error(ts.flattenDiagnosticMessageText(configFile.error.messageText, '\n'));
  }

  const parsed = ts.parseJsonConfigFileContent(configFile.config, ts.sys, path.dirname(configPath), undefined, configPath);
  const isJavaScriptConfig = path.basename(configPath) === 'jsconfig.json';
  const options = { ...parsed.options, ...(isJavaScriptConfig ? { allowJs: true } : {}), ...ANALYSIS_OPTIONS };
  const program = createAnalysisProgram(parsed.fileNames, options);
  const referencedConfigPaths = (parsed.projectReferences ?? []).map((reference) => ts.resolveProjectReferencePath(reference));

  return { configPath, program, referencedConfigPaths };
}

function createAnalysisProgram(rootNames: readonly string[], options: ts.CompilerOptions): ts.Program {
  const host = ts.createCompilerHost(options);
  const readSourceFile = host.getSourceFile.bind(host);
  const fileExists = host.fileExists.bind(host);
  const readFile = host.readFile.bind(host);

  host.getSourceFile = (fileName, languageVersion, onError, shouldCreate) => {
    const embedded = EMBEDDED_FILES.get(path.resolve(fileName));

    return embedded === undefined ? readSourceFile(fileName, languageVersion, onError, shouldCreate) : ts.createSourceFile(fileName, embedded, languageVersion);
  };
  host.fileExists = (fileName) => EMBEDDED_FILES.has(path.resolve(fileName)) || fileExists(fileName);
  host.readFile = (fileName) => EMBEDDED_FILES.get(path.resolve(fileName)) ?? readFile(fileName);

  return ts.createProgram({ rootNames: [...rootNames, ...EMBEDDED_FILES.keys()], options, host });
}
