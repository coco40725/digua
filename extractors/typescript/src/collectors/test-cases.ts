import ts from 'typescript';
import type { TestCaseEntry } from '../snapshot/snapshot-model.ts';
import type { SourceContext } from './source-context.ts';
import { findTestLevel } from './test-level.ts';

const GROUP_NAMES = new Set(['describe', 'context', 'suite']);
const CASE_NAMES = new Set(['it', 'test', 'specify']);
const SKIP_NAMES = new Set(['skip', 'todo', 'fixme', 'xit', 'xtest', 'xdescribe']);
const PREFIXED_NAMES = new Map([['xit', 'it'], ['xtest', 'test'], ['xdescribe', 'describe'], ['fit', 'it'], ['fdescribe', 'describe']]);

interface TestCall {
  kind: 'group' | 'case';
  title: string;
  isSkipped: boolean;
}

interface FoundCase {
  groups: string[];
  title: string;
  isSkipped: boolean;
  node: ts.Node;
}

export function collectTestCases(sourceFile: ts.SourceFile, context: SourceContext): void {
  const foundCases: FoundCase[] = [];

  visitTests(sourceFile, { groups: [], isSkipped: false }, foundCases);

  if (foundCases.length === 0) {
    return;
  }

  const verdict = findTestLevel(sourceFile, context);
  const countsById = new Map<string, number>();

  for (const found of foundCases) {
    const baseId = `ts:${context.toRelativePath(sourceFile)}:(test)${[...found.groups, found.title].join(' > ')}`;
    const ordinal = (countsById.get(baseId) ?? 0) + 1;

    countsById.set(baseId, ordinal);
    context.builder.addTestCase(createEntry(ordinal === 1 ? baseId : `${baseId}#${ordinal}`, found, verdict, context));
  }
}

function createEntry(id: string, found: FoundCase, verdict: Pick<TestCaseEntry, 'level' | 'proof'>, context: SourceContext): TestCaseEntry {
  return { id, groups: found.groups, name: found.title, tags: [], ...verdict, ...(found.isSkipped ? { skipped: '' } : {}), location: context.locate(found.node) };
}

function visitTests(node: ts.Node, scope: { groups: string[]; isSkipped: boolean }, foundCases: FoundCase[]): void {
  const testCall = ts.isCallExpression(node) ? readTestCall(node) : undefined;

  if (testCall === undefined) {
    ts.forEachChild(node, (child) => visitTests(child, scope, foundCases));

    return;
  }

  const isSkipped = scope.isSkipped || testCall.isSkipped;

  if (testCall.kind === 'case') {
    foundCases.push({ groups: scope.groups, title: testCall.title, isSkipped, node });

    return;
  }

  ts.forEachChild(node, (child) => visitTests(child, { groups: [...scope.groups, testCall.title], isSkipped }, foundCases));
}

function readTestCall(call: ts.CallExpression): TestCall | undefined {
  const names = listCalleeNames(call.expression);
  const title = call.arguments[0] === undefined ? undefined : readTitle(call.arguments[0]);
  const rootName = PREFIXED_NAMES.get(names[0] ?? '') ?? names[0] ?? '';
  const isGroup = GROUP_NAMES.has(rootName) || (CASE_NAMES.has(rootName) && names.includes('describe'));
  const hasBody = call.arguments.length > 1 || names.includes('todo');

  if (title === undefined || !hasBody || (!isGroup && !CASE_NAMES.has(rootName)) || names.includes('step')) {
    return undefined;
  }

  return { kind: isGroup ? 'group' : 'case', title, isSkipped: names.some((name) => SKIP_NAMES.has(name)) };
}

function listCalleeNames(callee: ts.Expression): string[] {
  if (ts.isIdentifier(callee)) {
    return [callee.text];
  }

  if (ts.isPropertyAccessExpression(callee)) {
    return [...listCalleeNames(callee.expression), callee.name.text];
  }

  if (ts.isCallExpression(callee)) {
    return listCalleeNames(callee.expression);
  }

  return ts.isTaggedTemplateExpression(callee) ? listCalleeNames(callee.tag) : [];
}

function readTitle(node: ts.Expression): string | undefined {
  if (ts.isStringLiteralLike(node)) {
    return node.text;
  }

  if (ts.isTemplateExpression(node)) {
    return node.head.text + node.templateSpans.map((span) => `\${${span.expression.getText()}}${span.literal.text}`).join('');
  }

  return ts.isIdentifier(node) || ts.isPropertyAccessExpression(node) ? node.getText() : undefined;
}
