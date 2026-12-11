import ts from 'typescript';
import { unwrapExpression } from './declared-symbol.ts';
import type { SourceContext } from './source-context.ts';
import { findObjectPropertyValue, findParameterMarker, renderValueText, renderValueTexts, resolveLiteral, WILDCARD_SEGMENT, type ValueScope } from './static-values.ts';
import { findExternalUrl, normalizeUrlPath } from './url-text.ts';
import { describeSender, type RequestOrigin } from './request-origin.ts';

export interface HttpTemplate {
  method: string;
  urlTexts: string[];
}

const AXIOS_NAME = 'axios';
const FETCH_NAME = 'fetch';
const DEFAULT_METHOD = 'GET';
const GLOBAL_OBJECT_NAMES = new Set(['window', 'globalThis', 'self']);
const HTTP_VERBS = new Set(['get', 'post', 'put', 'delete', 'patch', 'head', 'options']);
const CLIENT_NAME_PATTERN = /axios|http|client/i;
const AXIOS_METHOD_NAMES = new Set([...HTTP_VERBS, 'request']);
const ABSOLUTE_URL_PATTERN = /^[a-z][a-z0-9+.-]*:\/\//i;

export function findHttpTemplate(call: ts.CallExpression, scope: ValueScope): HttpTemplate | undefined {
  const callee = unwrapExpression(call.expression);

  if (isFetch(callee)) {
    return readFetchTemplate(call, scope);
  }

  const instanceBaseUrl = ts.isIdentifier(callee) && mayCallAxiosInstance(callee, call) ? findAxiosBaseUrl(callee, scope) : undefined;

  if (instanceBaseUrl !== undefined) {
    return readAxiosConfigTemplate(call.arguments, instanceBaseUrl, scope);
  }

  if (!ts.isPropertyAccessExpression(callee) || !AXIOS_METHOD_NAMES.has(callee.name.text)) {
    return undefined;
  }

  const receiverBaseUrl = findAxiosBaseUrl(callee.expression, scope);

  return receiverBaseUrl === undefined ? undefined : readAxiosMethodTemplate(callee.name.text, call.arguments, receiverBaseUrl, scope);
}

export function emitHttpRequest(origin: RequestOrigin, call: ts.CallExpression, template: HttpTemplate, context: SourceContext): void {
  const { fromId } = origin;
  const evidence = context.createEvidence(call);
  const externalUrls = template.urlTexts.map(findExternalUrl).filter((candidate) => candidate !== undefined);

  for (const externalUrl of externalUrls) {
    context.builder.addExternalCall({ from: fromId, service: externalUrl.host, kind: 'http', target: `${template.method.toUpperCase()} ${externalUrl.url}`, heuristic: false, location: context.locate(call) });
  }

  const paths = [...new Set(template.urlTexts.map(normalizeUrlPath).filter((path) => path !== undefined))];

  if (paths.length === 0) {
    context.builder.addUnresolved({ from: fromId, reason: 'dynamic', detail: `${template.method} ${template.urlTexts.join(' | ')}`, evidence });

    return;
  }

  const speculative = paths.length > 1 ? { speculative: true as const } : {};

  for (const path of paths) {
    context.builder.addRequest({ from: fromId, protocol: 'http', method: template.method.toUpperCase(), path, ...speculative, evidence, ...describeSender(origin) });
  }
}

function mayCallAxiosInstance(callee: ts.Identifier, call: ts.CallExpression): boolean {
  const firstArgument = call.arguments[0] === undefined ? undefined : unwrapExpression(call.arguments[0]);
  const hasUrlConfig = firstArgument !== undefined && ts.isObjectLiteralExpression(firstArgument) && firstArgument.properties.some((property) => property.name?.getText() === 'url');

  return hasUrlConfig || CLIENT_NAME_PATTERN.test(callee.text);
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

  return { method: renderMethod(optionsArgument, scope), urlTexts: renderValueTexts(urlArgument, scope) };
}

function readAxiosMethodTemplate(verb: string, callArguments: ts.NodeArray<ts.Expression>, baseUrl: string, scope: ValueScope): HttpTemplate | undefined {
  if (verb === 'request') {
    return readAxiosConfigTemplate(callArguments, baseUrl, scope);
  }

  const urlArgument = callArguments[0];

  if (!HTTP_VERBS.has(verb) || urlArgument === undefined) {
    return undefined;
  }

  return { method: verb.toUpperCase(), urlTexts: renderValueTexts(urlArgument, scope).map((urlText) => joinBaseUrl(baseUrl, urlText)) };
}

function readAxiosConfigTemplate(callArguments: ts.NodeArray<ts.Expression>, baseUrl: string, scope: ValueScope): HttpTemplate | undefined {
  const [firstArgument, secondArgument] = callArguments;

  if (firstArgument === undefined) {
    return undefined;
  }

  const isConfigOnly = resolveLiteral(firstArgument, scope, ts.isObjectLiteralExpression) !== undefined;
  const urlNode = isConfigOnly ? findObjectPropertyValue(firstArgument, 'url', scope) : firstArgument;
  const urlTexts = urlNode === undefined ? [WILDCARD_SEGMENT] : renderValueTexts(urlNode, scope);

  return { method: renderMethod(isConfigOnly ? firstArgument : secondArgument, scope), urlTexts: urlTexts.map((urlText) => joinBaseUrl(baseUrl, urlText)) };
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
