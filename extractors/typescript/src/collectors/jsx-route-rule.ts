import ts from 'typescript';
import { ELEMENT_ATTRIBUTE_NAMES, LAZY_ATTRIBUTE_NAME, type EntrypointRule, type RenderedNode, type RouteDefinition } from './route-definition.ts';
import type { SourceContext } from './source-context.ts';
import { createValueScope, findPropertyValue, renderValueText, resolveLiteral } from './static-values.ts';

interface BindingSet {
  bindings: ReadonlyMap<string, ts.Node>;
  unbound: ReadonlySet<string>;
}

const ROUTE_TAG_NAME = 'Route';
const MAP_METHOD_NAMES = new Set(['map', 'flatMap']);
const MAX_BINDING_SETS = 500;
const EMPTY_BINDING_SET: BindingSet = { bindings: new Map(), unbound: new Set() };

export const jsxRouteRule: EntrypointRule = {
  findRoutes(node, context) {
    return isRouteElement(node) ? expandMapBindings(node, context).flatMap((bindingSet) => parseJsxRoute(node, bindingSet, context) ?? []) : undefined;
  },
};

function isRouteElement(node: ts.Node): node is ts.JsxElement | ts.JsxSelfClosingElement {
  const tagName = ts.isJsxElement(node) ? node.openingElement.tagName : ts.isJsxSelfClosingElement(node) ? node.tagName : undefined;

  return tagName !== undefined && ts.isIdentifier(tagName) && tagName.text === ROUTE_TAG_NAME;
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
