import path from 'node:path';
import ts from 'typescript';
import type { GraphBuffer } from './graph-buffer.ts';
import type { HttpTemplate } from './http-requests.ts';
import type { RouteMount } from './route-mounts.ts';
import type { Evidence, SourceLocation } from './snapshot-model.ts';

const TEST_FILE_PATTERN = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
const TEST_DIRECTORY_NAMES = new Set(['__tests__', '__mocks__']);

export class SourceContext {
  readonly checker: ts.TypeChecker;
  readonly repositoryRoot: string;
  readonly buffer: GraphBuffer;
  readonly httpForwarders: Map<string, HttpTemplate>;
  readonly routeMounts: RouteMount[];

  constructor(checker: ts.TypeChecker, repositoryRoot: string, buffer: GraphBuffer, httpForwarders: Map<string, HttpTemplate>, routeMounts: RouteMount[]) {
    this.checker = checker;
    this.repositoryRoot = repositoryRoot;
    this.buffer = buffer;
    this.httpForwarders = httpForwarders;
    this.routeMounts = routeMounts;
  }

  isAnalyzedFile(sourceFile: ts.SourceFile): boolean {
    const relativePath = path.relative(this.repositoryRoot, sourceFile.fileName);
    const segments = relativePath.split(path.sep);

    const isInsideRepository = !relativePath.startsWith('..') && !path.isAbsolute(relativePath);
    const isTestFile = TEST_FILE_PATTERN.test(path.basename(relativePath)) || segments.some((segment) => TEST_DIRECTORY_NAMES.has(segment));

    return !sourceFile.isDeclarationFile && isInsideRepository && !segments.includes('node_modules') && !isTestFile;
  }

  toRelativePath(sourceFile: ts.SourceFile): string {
    return path.relative(this.repositoryRoot, sourceFile.fileName).split(path.sep).join('/');
  }

  locate(node: ts.Node): SourceLocation {
    const sourceFile = node.getSourceFile();

    return {
      path: this.toRelativePath(sourceFile),
      start_line: this.#findLine(node.getStart(sourceFile), sourceFile),
      end_line: this.#findLine(node.getEnd(), sourceFile),
    };
  }

  createEvidence(node: ts.Node): Evidence {
    const sourceFile = node.getSourceFile();

    return { path: this.toRelativePath(sourceFile), line: this.#findLine(node.getStart(sourceFile), sourceFile) };
  }

  #findLine(position: number, sourceFile: ts.SourceFile): number {
    return sourceFile.getLineAndCharacterOfPosition(position).line + 1;
  }
}
