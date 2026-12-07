import ts from 'typescript';
import { computeBodyHash } from './body-hasher.ts';
import { unwrapExpression } from './declared-symbol.ts';
import { collectRenderedComponents } from './reference-collector.ts';
import type { SourceContext } from './source-context.ts';
import { findConstantValue, renderUrlText } from './url-text.ts';

interface RouteDefinition {
  node: ts.Node;
  hashNodes: ts.Node[];
  pathText: string | undefined;
  isIndex: boolean;
  renderedNodes: ts.Node[];
  children: RouteDefinition[];
}

const ROUTE_TAG_NAME = 'Route';
const ROUTER_FACTORY_NAMES = new Set(['createBrowserRouter', 'createHashRouter', 'createMemoryRouter', 'useRoutes']);
const MAX_ROUTE_ARRAY_DEPTH = 4;

export function collectRoutes(sourceFile: ts.SourceFile, context: SourceContext): void {
  const definitions = findRouteDefinitions(sourceFile, context);

  emitRoutes(definitions, '', [], context);
}

function findRouteDefinitions(node: ts.Node, context: SourceContext): RouteDefinition[] {
  if (isRouteElement(node)) {
    return [parseJsxRoute(node, context)];
  }

  if (isRouterFactoryCall(node) && node.arguments[0] !== undefined) {
    return parseRouteArray(node.arguments[0], context, 0);
  }

  const definitions: RouteDefinition[] = [];

  ts.forEachChild(node, (child) => {
    definitions.push(...findRouteDefinitions(child, context));
  });

  return definitions;
}

function emitRoutes(definitions: RouteDefinition[], parentPath: string, ancestorRenderedNodes: ts.Node[], context: SourceContext): void {
  for (const definition of definitions) {
    const fullPath = resolveRoutePath(definition, parentPath);
    const renderedNodes = [...ancestorRenderedNodes, ...definition.renderedNodes];

    if (definition.children.length > 0) {
      emitRoutes(definition.children, fullPath, renderedNodes, context);
    } else if (renderedNodes.length > 0) {
      emitRouteSymbol(definition, fullPath, renderedNodes, context);
    }
  }
}

function emitRouteSymbol(definition: RouteDefinition, fullPath: string, renderedNodes: ts.Node[], context: SourceContext): void {
  const relativePath = context.toRelativePath(definition.node.getSourceFile());
  const id = createUniqueRouteId(`ts:${relativePath}:route:${fullPath}`, context);

  context.buffer.addSymbol({
    id,
    kind: 'component',
    name: `route ${fullPath}`,
    location: context.locate(definition.node),
    body_hash: computeBodyHash(definition.hashNodes),
    entrypoint: { kind: 'page', route: fullPath },
  });

  for (const renderedNode of renderedNodes) {
    collectRenderedComponents(id, renderedNode, context);
  }
}

function createUniqueRouteId(baseId: string, context: SourceContext): string {
  let id = baseId;

  for (let ordinal = 2; context.buffer.hasSymbol(id); ordinal++) {
    id = `${baseId}#${ordinal}`;
  }

  return id;
}

function resolveRoutePath(definition: RouteDefinition, parentPath: string): string {
  if (definition.isIndex || definition.pathText === undefined) {
    return parentPath.length === 0 ? '/' : parentPath;
  }

  if (definition.pathText.startsWith('/')) {
    return definition.pathText;
  }

  return `${parentPath.replace(/\/+$/, '')}/${definition.pathText}`;
}

function isRouteElement(node: ts.Node): node is ts.JsxElement | ts.JsxSelfClosingElement {
  const tagName = ts.isJsxElement(node) ? node.openingElement.tagName : ts.isJsxSelfClosingElement(node) ? node.tagName : undefined;

  return tagName !== undefined && ts.isIdentifier(tagName) && tagName.text === ROUTE_TAG_NAME;
}

function isRouterFactoryCall(node: ts.Node): node is ts.CallExpression {
  return ts.isCallExpression(node) && ts.isIdentifier(node.expression) && ROUTER_FACTORY_NAMES.has(node.expression.text);
}

function parseJsxRoute(element: ts.JsxElement | ts.JsxSelfClosingElement, context: SourceContext): RouteDefinition {
  const openingElement = ts.isJsxElement(element) ? element.openingElement : element;
  const attributes = openingElement.attributes.properties.filter(ts.isJsxAttribute);
  const childElements = ts.isJsxElement(element) ? element.children.filter(isRouteElement) : [];
  const pathExpression = findJsxAttributeValue(attributes, 'path');

  return {
    node: element,
    hashNodes: [openingElement.attributes],
    pathText: pathExpression === undefined ? undefined : renderUrlText(pathExpression, context.checker),
    isIndex: attributes.some((attribute) => readJsxAttributeName(attribute) === 'index'),
    renderedNodes: ['element', 'Component'].map((name) => findJsxAttributeValue(attributes, name)).filter((value): value is ts.Expression => value !== undefined),
    children: childElements.map((child) => parseJsxRoute(child, context)),
  };
}

function findJsxAttributeValue(attributes: ts.JsxAttribute[], name: string): ts.Expression | undefined {
  const initializer = attributes.find((attribute) => readJsxAttributeName(attribute) === name)?.initializer;

  if (initializer !== undefined && ts.isJsxExpression(initializer)) {
    return initializer.expression;
  }

  return initializer !== undefined && ts.isStringLiteral(initializer) ? initializer : undefined;
}

function readJsxAttributeName(attribute: ts.JsxAttribute): string {
  return ts.isIdentifier(attribute.name) ? attribute.name.text : attribute.name.name.text;
}

function parseRouteArray(expression: ts.Expression, context: SourceContext, depth: number): RouteDefinition[] {
  const array = depth < MAX_ROUTE_ARRAY_DEPTH ? resolveLiteral(expression, context, ts.isArrayLiteralExpression) : undefined;

  if (array === undefined) {
    return [];
  }

  return array.elements.flatMap((element) => parseRouteElement(element, context, depth));
}

function parseRouteElement(element: ts.Expression, context: SourceContext, depth: number): RouteDefinition[] {
  if (ts.isSpreadElement(element)) {
    return parseRouteArray(element.expression, context, depth + 1);
  }

  const routeObject = resolveLiteral(element, context, ts.isObjectLiteralExpression);

  return routeObject === undefined ? [] : [parseRouteObject(routeObject, context, depth)];
}

function parseRouteObject(routeObject: ts.ObjectLiteralExpression, context: SourceContext, depth: number): RouteDefinition {
  const propertiesByName = new Map(routeObject.properties.filter(ts.isPropertyAssignment).map((property) => [property.name.getText(), property]));
  const pathProperty = propertiesByName.get('path');
  const childrenProperty = propertiesByName.get('children');
  const renderedProperties = ['element', 'Component'].map((name) => propertiesByName.get(name)).filter((property) => property !== undefined);

  return {
    node: routeObject,
    hashNodes: [pathProperty, ...renderedProperties].filter((property) => property !== undefined),
    pathText: pathProperty === undefined ? undefined : renderUrlText(pathProperty.initializer, context.checker),
    isIndex: propertiesByName.get('index')?.initializer.kind === ts.SyntaxKind.TrueKeyword,
    renderedNodes: renderedProperties.map((property) => property.initializer),
    children: childrenProperty === undefined ? [] : parseRouteArray(childrenProperty.initializer, context, depth + 1),
  };
}

function resolveLiteral<Literal extends ts.Expression>(expression: ts.Expression, context: SourceContext, isLiteral: (node: ts.Node) => node is Literal): Literal | undefined {
  const unwrapped = unwrapExpression(expression);

  if (isLiteral(unwrapped)) {
    return unwrapped;
  }

  const constantValue = findConstantValue(unwrapped, context.checker);
  const unwrappedConstant = constantValue === undefined ? undefined : unwrapExpression(constantValue);

  return unwrappedConstant !== undefined && isLiteral(unwrappedConstant) ? unwrappedConstant : undefined;
}
