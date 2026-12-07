import path from 'node:path';
import ts from 'typescript';
import type { GraphBuffer } from './graph-buffer.ts';
import type { Evidence, SourceLocation } from './snapshot-model.ts';

export class SourceContext {
  readonly checker: ts.TypeChecker;
  readonly repositoryRoot: string;
  readonly buffer: GraphBuffer;

  constructor(checker: ts.TypeChecker, repositoryRoot: string, buffer: GraphBuffer) {
    this.checker = checker;
    this.repositoryRoot = repositoryRoot;
    this.buffer = buffer;
  }

  isAnalyzedFile(sourceFile: ts.SourceFile): boolean {
    const relativePath = path.relative(this.repositoryRoot, sourceFile.fileName);
    const segments = relativePath.split(path.sep);

    return !sourceFile.isDeclarationFile && !relativePath.startsWith('..') && !path.isAbsolute(relativePath) && !segments.includes('node_modules');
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
