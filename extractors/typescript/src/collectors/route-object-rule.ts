import ts from 'typescript';
import { ELEMENT_ATTRIBUTE_NAMES, LAZY_ATTRIBUTE_NAME, type EntrypointRule, type RenderedNode, type RouteDefinition } from './route-definition.ts';
import { createValueScope, renderValueText, resolveLiteral, type ValueScope } from './static-values.ts';

const ROUTER_FACTORY_NAMES = new Set(['createBrowserRouter', 'createHashRouter', 'createMemoryRouter', 'useRoutes']);
const MAX_ROUTE_ARRAY_DEPTH = 4;

export const routeObjectRule: EntrypointRule = {
  findRoutes(node, context) {
    return isRouterFactoryCall(node) && node.arguments[0] !== undefined ? parseRouteArray(node.arguments[0], createValueScope(context.checker), 0) : undefined;
  },
};

function isRouterFactoryCall(node: ts.Node): node is ts.CallExpression {
  return ts.isCallExpression(node) && ts.isIdentifier(node.expression) && ROUTER_FACTORY_NAMES.has(node.expression.text);
}

function parseRouteArray(expression: ts.Expression, scope: ValueScope, depth: number): RouteDefinition[] {
  const array = depth < MAX_ROUTE_ARRAY_DEPTH ? resolveLiteral(expression, scope, ts.isArrayLiteralExpression) : undefined;

  if (array === undefined) {
    return [];
  }

  return array.elements.flatMap((element) => parseRouteElement(element, scope, depth));
}

function parseRouteElement(element: ts.Expression, scope: ValueScope, depth: number): RouteDefinition[] {
  if (ts.isSpreadElement(element)) {
    return parseRouteArray(element.expression, scope, depth + 1);
  }

  const routeObject = resolveLiteral(element, scope, ts.isObjectLiteralExpression);

  return routeObject === undefined ? [] : [parseRouteObject(routeObject, scope, depth)];
}

function parseRouteObject(routeObject: ts.ObjectLiteralExpression, scope: ValueScope, depth: number): RouteDefinition {
  const propertiesByName = new Map(routeObject.properties.filter(ts.isPropertyAssignment).map((property) => [property.name.getText(), property]));
  const pathProperty = propertiesByName.get('path');
  const childrenProperty = propertiesByName.get('children');
  const renderedProperties = ELEMENT_ATTRIBUTE_NAMES.map((name) => propertiesByName.get(name)).filter((property) => property !== undefined);
  const lazyProperty = propertiesByName.get(LAZY_ATTRIBUTE_NAME);
  const renderedNodes = renderedProperties.map((property): RenderedNode => ({ node: property.initializer, bindings: scope.bindings, isLazy: false }));

  if (lazyProperty !== undefined) {
    renderedNodes.push({ node: lazyProperty.initializer, bindings: scope.bindings, isLazy: true });
  }

  return {
    node: routeObject,
    hashNodes: [pathProperty, ...renderedProperties, lazyProperty].filter((property) => property !== undefined),
    pathText: pathProperty === undefined ? undefined : renderValueText(pathProperty.initializer, scope),
    isIndex: propertiesByName.get('index')?.initializer.kind === ts.SyntaxKind.TrueKeyword,
    renderedNodes,
    children: childrenProperty === undefined ? [] : parseRouteArray(childrenProperty.initializer, scope, depth + 1),
  };
}
