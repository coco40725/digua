import path from 'node:path';
import ts from 'typescript';
import { listInferredSourceFiles, type ProjectCandidate } from './project-discovery.ts';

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
    const program = ts.createProgram({ rootNames, options: { ...INFERRED_OPTIONS, ...ANALYSIS_OPTIONS } });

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
  const program = ts.createProgram({ rootNames: parsed.fileNames, options });
  const referencedConfigPaths = (parsed.projectReferences ?? []).map((reference) => ts.resolveProjectReferencePath(reference));

  return { configPath, program, referencedConfigPaths };
}
