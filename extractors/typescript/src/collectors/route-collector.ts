import ts from 'typescript';
import { computeBodyHash } from './body-hasher.ts';
import { findEnclosingDeclaredSymbol } from './declared-symbol.ts';
import { jsxRouteRule } from './jsx-route-rule.ts';
import { collectLazyComponents } from './lazy-routes.ts';
import { collectRenderedComponents } from './reference-collector.ts';
import type { EntrypointRule, RenderedNode, RouteDefinition } from './route-definition.ts';
import { joinRoutePaths } from './route-mounts.ts';
import { routeObjectRule } from './route-object-rule.ts';
import type { SourceContext } from './source-context.ts';

const ENTRYPOINT_RULES: readonly EntrypointRule[] = [jsxRouteRule, routeObjectRule];

export function collectRoutes(sourceFile: ts.SourceFile, context: SourceContext): void {
  const relativePath = context.toRelativePath(sourceFile);

  for (const definition of findRouteDefinitions(sourceFile, context)) {
    const ownerId = findEnclosingDeclaredSymbol(definition.node, relativePath)?.id;

    emitRoutes([definition], '', [], ownerId, context);
  }
}

function findRouteDefinitions(node: ts.Node, context: SourceContext): RouteDefinition[] {
  for (const rule of ENTRYPOINT_RULES) {
    const definitions = rule.findRoutes(node, context);

    if (definitions !== undefined) {
      return definitions;
    }
  }

  const definitions: RouteDefinition[] = [];

  ts.forEachChild(node, (child) => {
    definitions.push(...findRouteDefinitions(child, context));
  });

  return definitions;
}

function emitRoutes(definitions: RouteDefinition[], parentPath: string, ancestorRenderedNodes: RenderedNode[], ownerId: string | undefined, context: SourceContext): void {
  for (const definition of definitions) {
    const fullPath = resolveRoutePath(definition, parentPath);
    const renderedNodes = [...ancestorRenderedNodes, ...definition.renderedNodes];

    if (definition.children.length > 0) {
      emitRoutes(definition.children, fullPath, renderedNodes, ownerId, context);
    } else if (renderedNodes.length > 0) {
      emitRouteSymbol(definition, fullPath, renderedNodes, ownerId, context);
    }
  }
}

function emitRouteSymbol(definition: RouteDefinition, localPath: string, renderedNodes: RenderedNode[], ownerId: string | undefined, context: SourceContext): void {
  const relativePath = context.toRelativePath(definition.node.getSourceFile());
  const id = createUniqueRouteId(`ts:${relativePath}:route:${localPath}`, context);

  context.builder.addSymbol({
    id,
    kind: 'component',
    name: `route ${localPath}`,
    location: context.locate(definition.node),
    body_hash: computeBodyHash(definition.hashNodes),
    entrypoint: { kind: 'page', route: localPath },
  });
  context.routeMounts.push({ id, ownerId, localPath });

  for (const renderedNode of renderedNodes) {
    if (renderedNode.isLazy) {
      collectLazyComponents(id, renderedNode.node, context);
    } else {
      collectRenderedComponents(id, renderedNode.node, context, renderedNode.bindings);
    }
  }
}

function createUniqueRouteId(baseId: string, context: SourceContext): string {
  let id = baseId;

  for (let ordinal = 2; context.builder.hasSymbol(id); ordinal++) {
    id = `${baseId}#${ordinal}`;
  }

  return id;
}

function resolveRoutePath(definition: RouteDefinition, parentPath: string): string {
  if (definition.isIndex || definition.pathText === undefined) {
    return parentPath.length === 0 ? '/' : parentPath;
  }

  return definition.pathText.startsWith('/') ? definition.pathText : joinRoutePaths(parentPath, definition.pathText);
}
