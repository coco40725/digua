import ts from 'typescript';
import { computeBodyHash } from './body-hasher.ts';
import { findEnclosingDeclaredSymbol } from './declared-symbol.ts';
import { collectLazyComponents } from './lazy-routes.ts';
import { collectRenderedComponents } from './reference-collector.ts';
import { joinRoutePaths } from './route-mounts.ts';
import type { SourceContext } from './source-context.ts';
import { createValueScope, findPropertyValue, renderValueText, resolveLiteral, type ValueScope } from './static-values.ts';

interface BindingSet {
  bindings: ReadonlyMap<string, ts.Node>;
  unbound: ReadonlySet<string>;
}

interface RenderedNode {
  node: ts.Node;
  bindings: ReadonlyMap<string, ts.Node>;
  isLazy: boolean;
}

interface RouteDefinition {
  node: ts.Node;
  hashNodes: ts.Node[];
  pathText: string | undefined;
  isIndex: boolean;
  renderedNodes: RenderedNode[];
  children: RouteDefinition[];
}

const ROUTE_TAG_NAME = 'Route';
const ELEMENT_ATTRIBUTE_NAMES = ['element', 'Component'];
const LAZY_ATTRIBUTE_NAME = 'lazy';
const ROUTER_FACTORY_NAMES = new Set(['createBrowserRouter', 'createHashRouter', 'createMemoryRouter', 'useRoutes']);
const MAP_METHOD_NAMES = new Set(['map', 'flatMap']);
const MAX_ROUTE_ARRAY_DEPTH = 4;
const MAX_BINDING_SETS = 500;
const EMPTY_BINDING_SET: BindingSet = { bindings: new Map(), unbound: new Set() };

export function collectRoutes(sourceFile: ts.SourceFile, context: SourceContext): void {
  const relativePath = context.toRelativePath(sourceFile);

  for (const definition of findRouteDefinitions(sourceFile, context)) {
    const ownerId = findEnclosingDeclaredSymbol(definition.node, relativePath)?.id;

    emitRoutes([definition], '', [], ownerId, context);
  }
}

function findRouteDefinitions(node: ts.Node, context: SourceContext): RouteDefinition[] {
  if (isRouteElement(node)) {
    return expandMapBindings(node, context).flatMap((bindingSet) => parseJsxRoute(node, bindingSet, context) ?? []);
  }

  if (isRouterFactoryCall(node) && node.arguments[0] !== undefined) {
    return parseRouteArray(node.arguments[0], createValueScope(context.checker), 0);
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

function isRouteElement(node: ts.Node): node is ts.JsxElement | ts.JsxSelfClosingElement {
  const tagName = ts.isJsxElement(node) ? node.openingElement.tagName : ts.isJsxSelfClosingElement(node) ? node.tagName : undefined;

  return tagName !== undefined && ts.isIdentifier(tagName) && tagName.text === ROUTE_TAG_NAME;
}

function isRouterFactoryCall(node: ts.Node): node is ts.CallExpression {
  return ts.isCallExpression(node) && ts.isIdentifier(node.expression) && ROUTER_FACTORY_NAMES.has(node.expression.text);
}

function parseJsxRoute(element: ts.JsxElement | ts.JsxSelfClosingElement, bindingSet: BindingSet, context: SourceContext): RouteDefinition | undefined {
  const openingElement = ts.isJsxElement(element) ? element.openingElement : element;
  const attributes = openingElement.attributes.properties.filter(ts.isJsxAttribute);
  const renderedValues = ELEMENT_ATTRIBUTE_NAMES.map((name) => findJsxAttributeValue(attributes, name)).filter((value) => value !== undefined);
  const lazyValue = findJsxAttributeValue(attributes, LAZY_ATTRIBUTE_NAME);
  const renderedNodes = renderedValues.map((node): RenderedNode => ({ node, bindings: bindingSet.bindings, isLazy: false }));

  if (lazyValue !== undefined) {
    renderedNodes.push({ node: lazyValue, bindings: bindingSet.bindings, isLazy: true });
  }

  if (renderedNodes.some((renderedNode) => referencesUnbound(renderedNode.node, bindingSet.unbound))) {
    return undefined;
  }

  const pathExpression = findJsxAttributeValue(attributes, 'path');
  const childElements = ts.isJsxElement(element) ? element.children.filter(isRouteElement) : [];

  return {
    node: element,
    hashNodes: [openingElement.attributes],
    pathText: pathExpression === undefined ? undefined : renderValueText(pathExpression, createValueScope(context.checker, bindingSet.bindings)),
    isIndex: attributes.some((attribute) => readJsxAttributeName(attribute) === 'index'),
    renderedNodes,
    children: childElements.flatMap((child) => parseJsxRoute(child, bindingSet, context) ?? []),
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

function referencesUnbound(node: ts.Node, unbound: ReadonlySet<string>): boolean {
  if (unbound.size === 0) {
    return false;
  }

  if (ts.isIdentifier(node) && unbound.has(node.text)) {
    return true;
  }

  return ts.forEachChild(node, (child) => (referencesUnbound(child, unbound) ? true : undefined)) ?? false;
}

function expandMapBindings(element: ts.Node, context: SourceContext): BindingSet[] {
  let bindingSets: BindingSet[] = [EMPTY_BINDING_SET];

  for (const callback of listEnclosingMapCallbacks(element)) {
    bindingSets = bindingSets.flatMap((bindingSet) => bindCallback(callback, bindingSet, context)).slice(0, MAX_BINDING_SETS);
  }

  return bindingSets;
}

function listEnclosingMapCallbacks(element: ts.Node): (ts.ArrowFunction | ts.FunctionExpression)[] {
  const callbacks: (ts.ArrowFunction | ts.FunctionExpression)[] = [];

  for (let current = element.parent; !ts.isSourceFile(current); current = current.parent) {
    if (!ts.isFunctionLike(current)) {
      continue;
    }

    if (!isMapCallback(current)) {
      break;
    }

    callbacks.push(current);
  }

  return callbacks.reverse();
}

function isMapCallback(node: ts.Node): node is ts.ArrowFunction | ts.FunctionExpression {
  const call = node.parent;
  const isFunctionValue = ts.isArrowFunction(node) || ts.isFunctionExpression(node);

  return isFunctionValue && ts.isCallExpression(call) && call.arguments[0] === node && ts.isPropertyAccessExpression(call.expression) && MAP_METHOD_NAMES.has(call.expression.name.text);
}

function bindCallback(callback: ts.ArrowFunction | ts.FunctionExpression, bindingSet: BindingSet, context: SourceContext): BindingSet[] {
  const call = callback.parent as ts.CallExpression;
  const arrayExpression = (call.expression as ts.PropertyAccessExpression).expression;
  const scope = createValueScope(context.checker, bindingSet.bindings);
  const array = resolveLiteral(arrayExpression, scope, ts.isArrayLiteralExpression);
  const parameter = callback.parameters[0];

  if (array === undefined || parameter === undefined) {
    return [{ bindings: bindingSet.bindings, unbound: new Set([...bindingSet.unbound, ...listBindingNames(parameter)]) }];
  }

  return array.elements.flatMap((element) => {
    const objectLiteral = resolveLiteral(element, scope, ts.isObjectLiteralExpression);

    return objectLiteral === undefined ? [] : [bindObject(parameter, objectLiteral, bindingSet)];
  });
}

function bindObject(parameter: ts.ParameterDeclaration, objectLiteral: ts.ObjectLiteralExpression, bindingSet: BindingSet): BindingSet {
  const bindings = new Map(bindingSet.bindings);
  const unbound = new Set(bindingSet.unbound);

  if (ts.isIdentifier(parameter.name)) {
    bindings.set(parameter.name.text, objectLiteral);

    return { bindings, unbound };
  }

  for (const element of ts.isObjectBindingPattern(parameter.name) ? parameter.name.elements : []) {
    const localName = ts.isIdentifier(element.name) ? element.name.text : undefined;
    const propertyName = element.propertyName !== undefined && ts.isIdentifier(element.propertyName) ? element.propertyName.text : localName;
    const value = propertyName === undefined ? undefined : findPropertyValue(objectLiteral, propertyName) ?? element.initializer;

    if (localName !== undefined && value !== undefined) {
      bindings.set(localName, value);
    } else if (localName !== undefined) {
      unbound.add(localName);
    }
  }

  return { bindings, unbound };
}

function listBindingNames(parameter: ts.ParameterDeclaration | undefined): string[] {
  if (parameter === undefined) {
    return [];
  }

  if (ts.isIdentifier(parameter.name)) {
    return [parameter.name.text];
  }

  return ts.isObjectBindingPattern(parameter.name) ? parameter.name.elements.flatMap((element) => (ts.isIdentifier(element.name) ? [element.name.text] : [])) : [];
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
