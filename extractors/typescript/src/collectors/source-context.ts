import path from 'node:path';
import ts from 'typescript';
import type { BoundaryConfigRead } from './boundary-config.ts';
import type { ForwardedTouch } from './channel-forwarders.ts';
import type { SnapshotBuilder } from '../snapshot/snapshot-builder.ts';
import type { HttpTemplate } from './http-requests.ts';
import type { RouteMount } from './route-mounts.ts';
import type { EdgeEntry, Evidence, SourceLocation } from '../snapshot/snapshot-model.ts';
import { listTouchLines } from './touch-lines.ts';

const TEST_FILE_PATTERN = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
const TEST_DIRECTORY_NAMES = new Set(['__tests__', '__mocks__', 'test', 'tests', 'spec', 'specs', 'e2e', 'testing']);

export interface SharedState {
  builder: SnapshotBuilder;
  analyzedFiles: Set<string>;
  boundaryConfigs: Map<string, BoundaryConfigRead>;
  httpForwarders: Map<string, HttpTemplate>;
  graphqlForwarders: Map<string, string[]>;
  routeMounts: RouteMount[];
  forwarderNames: Set<string>;
  interfaceCalls: EdgeEntry[];
  channelForwarders: Map<string, ForwardedTouch[]>;
}

export class SourceContext {
  readonly checker: ts.TypeChecker;
  readonly repositoryRoot: string;
  readonly builder: SnapshotBuilder;
  readonly httpForwarders: Map<string, HttpTemplate>;
  readonly graphqlForwarders: Map<string, string[]>;
  readonly routeMounts: RouteMount[];
  readonly forwarderNames: Set<string>;
  readonly interfaceCalls: EdgeEntry[];
  readonly channelForwarders: Map<string, ForwardedTouch[]>;
  readonly boundaryConfigs: Map<string, BoundaryConfigRead>;
  readonly importsByFile = new WeakMap<ts.SourceFile, { specifier: string; sourceFile: ts.SourceFile | undefined }[]>();
  readonly calleeIdsByCall = new WeakMap<ts.Node, string | undefined>();
  readonly #relativePathsByFile = new WeakMap<ts.SourceFile, string>();
  readonly #analyzedByFile = new WeakMap<ts.SourceFile, boolean>();

  constructor(checker: ts.TypeChecker, repositoryRoot: string, shared: SharedState) {
    this.checker = checker;
    this.repositoryRoot = repositoryRoot;
    this.builder = shared.builder;
    this.httpForwarders = shared.httpForwarders;
    this.graphqlForwarders = shared.graphqlForwarders;
    this.routeMounts = shared.routeMounts;
    this.forwarderNames = shared.forwarderNames;
    this.interfaceCalls = shared.interfaceCalls;
    this.channelForwarders = shared.channelForwarders;
    this.boundaryConfigs = shared.boundaryConfigs;
  }

  isAnalyzedFile(sourceFile: ts.SourceFile): boolean {
    const cached = this.#analyzedByFile.get(sourceFile);

    if (cached !== undefined) {
      return cached;
    }

    const isAnalyzed = this.#computeAnalyzed(sourceFile);

    this.#analyzedByFile.set(sourceFile, isAnalyzed);

    return isAnalyzed;
  }

  #computeAnalyzed(sourceFile: ts.SourceFile): boolean {
    const relativePath = path.relative(this.repositoryRoot, sourceFile.fileName);
    const segments = relativePath.split(path.sep);

    const isInsideRepository = !relativePath.startsWith('..') && !path.isAbsolute(relativePath);

    return !sourceFile.isDeclarationFile && isInsideRepository && !segments.includes('node_modules');
  }

  isTestFile(sourceFile: ts.SourceFile): boolean {
    const relativePath = path.relative(this.repositoryRoot, sourceFile.fileName);
    const folders = relativePath.split(path.sep).slice(0, -1);

    return TEST_FILE_PATTERN.test(path.basename(relativePath)) || folders.some((folder) => TEST_DIRECTORY_NAMES.has(folder.toLowerCase()));
  }

  toRelativePath(sourceFile: ts.SourceFile): string {
    const cached = this.#relativePathsByFile.get(sourceFile);

    if (cached !== undefined) {
      return cached;
    }

    const relativePath = path.relative(this.repositoryRoot, sourceFile.fileName).split(path.sep).join('/');

    this.#relativePathsByFile.set(sourceFile, relativePath);

    return relativePath;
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

  createEdgeEvidence(node: ts.Node): Evidence {
    return { ...this.createEvidence(node), touch_lines: listTouchLines(node, this.checker) };
  }

  #findLine(position: number, sourceFile: ts.SourceFile): number {
    return sourceFile.getLineAndCharacterOfPosition(position).line + 1;
  }
}
