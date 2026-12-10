import type ts from 'typescript';
import type { SourceContext } from './source-context.ts';

export interface RenderedNode {
  node: ts.Node;
  bindings: ReadonlyMap<string, ts.Node>;
  isLazy: boolean;
}

export interface RouteDefinition {
  node: ts.Node;
  hashNodes: ts.Node[];
  pathText: string | undefined;
  isIndex: boolean;
  renderedNodes: RenderedNode[];
  children: RouteDefinition[];
}

export interface EntrypointRule {
  findRoutes(node: ts.Node, context: SourceContext): RouteDefinition[] | undefined;
}

export const ELEMENT_ATTRIBUTE_NAMES = ['element', 'Component'];
export const LAZY_ATTRIBUTE_NAME = 'lazy';
