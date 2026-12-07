import ts from 'typescript';
import { unwrapExpression } from './declared-symbol.ts';
import type { SourceContext } from './source-context.ts';
import { findObjectPropertyValue, findParameterMarker, renderValueText, resolveLiteral, WILDCARD_SEGMENT, type ValueScope } from './static-values.ts';
import { normalizeUrlPath } from './url-text.ts';

export interface HttpTemplate {
  method: string;
  urlText: string;
}

const AXIOS_NAME = 'axios';
const FETCH_NAME = 'fetch';
const DEFAULT_METHOD = 'GET';
const GLOBAL_OBJECT_NAMES = new Set(['window', 'globalThis', 'self']);
const HTTP_VERBS = new Set(['get', 'post', 'put', 'delete', 'patch', 'head', 'options']);
const ABSOLUTE_URL_PATTERN = /^[a-z][a-z0-9+.-]*:\/\//i;

export function findHttpTemplate(call: ts.CallExpression, scope: ValueScope): HttpTemplate | undefined {
  const callee = unwrapExpression(call.expression);

  if (isFetch(callee)) {
    return readFetchTemplate(call, scope);
  }

  const clientBaseUrl = findAxiosBaseUrl(callee, scope);

  if (clientBaseUrl !== undefined) {
    return readAxiosConfigTemplate(call.arguments, clientBaseUrl, scope);
  }

  if (!ts.isPropertyAccessExpression(callee)) {
    return undefined;
  }

  const receiverBaseUrl = findAxiosBaseUrl(callee.expression, scope);

  return receiverBaseUrl === undefined ? undefined : readAxiosMethodTemplate(callee.name.text, call.arguments, receiverBaseUrl, scope);
}

export function emitHttpRequest(fromId: string, call: ts.CallExpression, template: HttpTemplate, context: SourceContext): void {
  const evidence = context.createEvidence(call);
  const path = normalizeUrlPath(template.urlText);

  if (path === undefined) {
    context.buffer.addUnresolved({ from: fromId, reason: 'dynamic', detail: `${template.method} ${template.urlText}`, evidence });

    return;
  }

  context.buffer.addRequest({ from: fromId, protocol: 'http', method: template.method.toUpperCase(), path, evidence });
}

function isFetch(callee: ts.Expression): boolean {
  if (ts.isIdentifier(callee)) {
    return callee.text === FETCH_NAME;
  }

  return ts.isPropertyAccessExpression(callee) && callee.name.text === FETCH_NAME && ts.isIdentifier(callee.expression) && GLOBAL_OBJECT_NAMES.has(callee.expression.text);
}

function readFetchTemplate(call: ts.CallExpression, scope: ValueScope): HttpTemplate | undefined {
  const [urlArgument, optionsArgument] = call.arguments;

  if (urlArgument === undefined) {
    return undefined;
  }

  return { method: renderMethod(optionsArgument, scope), urlText: renderValueText(urlArgument, scope) };
}

function readAxiosMethodTemplate(verb: string, callArguments: ts.NodeArray<ts.Expression>, baseUrl: string, scope: ValueScope): HttpTemplate | undefined {
  if (verb === 'request') {
    return readAxiosConfigTemplate(callArguments, baseUrl, scope);
  }

  const urlArgument = callArguments[0];

  if (!HTTP_VERBS.has(verb) || urlArgument === undefined) {
    return undefined;
  }

  return { method: verb.toUpperCase(), urlText: joinBaseUrl(baseUrl, renderValueText(urlArgument, scope)) };
}

function readAxiosConfigTemplate(callArguments: ts.NodeArray<ts.Expression>, baseUrl: string, scope: ValueScope): HttpTemplate | undefined {
  const [firstArgument, secondArgument] = callArguments;

  if (firstArgument === undefined) {
    return undefined;
  }

  const isConfigOnly = resolveLiteral(firstArgument, scope, ts.isObjectLiteralExpression) !== undefined;
  const urlNode = isConfigOnly ? findObjectPropertyValue(firstArgument, 'url', scope) : firstArgument;
  const urlText = urlNode === undefined ? WILDCARD_SEGMENT : renderValueText(urlNode, scope);

  return { method: renderMethod(isConfigOnly ? firstArgument : secondArgument, scope), urlText: joinBaseUrl(baseUrl, urlText) };
}

function findAxiosBaseUrl(expression: ts.Expression, scope: ValueScope): string | undefined {
  if (ts.isIdentifier(expression) && expression.text === AXIOS_NAME) {
    return '';
  }

  const createCall = resolveLiteral(expression, scope, ts.isCallExpression);

  if (createCall === undefined || !ts.isPropertyAccessExpression(createCall.expression) || createCall.expression.name.text !== 'create') {
    return undefined;
  }

  if (findAxiosBaseUrl(createCall.expression.expression, scope) === undefined) {
    return undefined;
  }

  const baseUrlNode = findObjectPropertyValue(createCall.arguments[0], 'baseURL', scope);

  return baseUrlNode === undefined ? '' : renderValueText(baseUrlNode, scope);
}

function renderMethod(optionsNode: ts.Node | undefined, scope: ValueScope): string {
  const methodNode = findObjectPropertyValue(optionsNode, 'method', scope);

  if (methodNode !== undefined) {
    return renderValueText(methodNode, scope);
  }

  return findForwardedMethod(optionsNode, scope) ?? DEFAULT_METHOD;
}

function findForwardedMethod(optionsNode: ts.Node | undefined, scope: ValueScope): string | undefined {
  const optionsObject = optionsNode === undefined ? undefined : resolveLiteral(optionsNode, scope, ts.isObjectLiteralExpression);
  const spreadSource = optionsObject?.properties.find(ts.isSpreadAssignment)?.expression;

  return findParameterMarker(spreadSource ?? optionsNode, scope, 'method');
}

function joinBaseUrl(baseUrl: string, urlText: string): string {
  if (baseUrl.length === 0 || ABSOLUTE_URL_PATTERN.test(urlText)) {
    return urlText;
  }

  return `${baseUrl.replace(/\/+$/, '')}/${urlText.replace(/^\/+/, '')}`;
}
