import path from 'node:path';
import ts from 'typescript';
import { listInferredSourceFiles, type ProjectCandidate } from './project-discovery.ts';
import { UTILITY_TYPES_FILE_NAME, UTILITY_TYPES_TEXT } from './utility-types.ts';

export interface ProjectProgram {
  configPath: string;
  program: ts.Program;
  referencedConfigPaths: string[];
}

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

  host.getSourceFile = (fileName, languageVersion, onError, shouldCreate) =>
    path.resolve(fileName) === UTILITY_TYPES_FILE_NAME
      ? ts.createSourceFile(fileName, UTILITY_TYPES_TEXT, languageVersion)
      : readSourceFile(fileName, languageVersion, onError, shouldCreate);
  host.fileExists = (fileName) => path.resolve(fileName) === UTILITY_TYPES_FILE_NAME || fileExists(fileName);
  host.readFile = (fileName) => (path.resolve(fileName) === UTILITY_TYPES_FILE_NAME ? UTILITY_TYPES_TEXT : readFile(fileName));

  return ts.createProgram({ rootNames: [...rootNames, UTILITY_TYPES_FILE_NAME], options, host });
}
