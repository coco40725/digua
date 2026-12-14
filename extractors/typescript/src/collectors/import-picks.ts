import ts from 'typescript';
import { unwrapExpression } from './declared-symbol.ts';

export function findPickedExports(importCall: ts.CallExpression): string[] | undefined {
  const consumer = findConsumer(importCall);

  if (ts.isPropertyAccessExpression(consumer.parent) && consumer.parent.name.text === 'then') {
    const callback = findThenCallback(consumer.parent);

    return callback === undefined ? [] : listCallbackPicks(callback);
  }

  if (ts.isVariableDeclaration(consumer.parent) && ts.isObjectBindingPattern(consumer.parent.name)) {
    return listBindingPicks(consumer.parent.name);
  }

  return undefined;
}

function findConsumer(importCall: ts.CallExpression): ts.Node {
  let current: ts.Node = importCall;

  while (ts.isParenthesizedExpression(current.parent) || ts.isAwaitExpression(current.parent) || ts.isAsExpression(current.parent)) {
    current = current.parent;
  }

  return current;
}

function findThenCallback(thenAccess: ts.PropertyAccessExpression): ts.ArrowFunction | ts.FunctionExpression | undefined {
  const call = thenAccess.parent;
  const callback = ts.isCallExpression(call) && call.expression === thenAccess && call.arguments[0] !== undefined ? unwrapExpression(call.arguments[0]) : undefined;

  return callback !== undefined && (ts.isArrowFunction(callback) || ts.isFunctionExpression(callback)) ? callback : undefined;
}

function listCallbackPicks(callback: ts.ArrowFunction | ts.FunctionExpression): string[] {
  const parameter = callback.parameters[0];

  if (parameter === undefined) {
    return [];
  }

  if (ts.isObjectBindingPattern(parameter.name)) {
    return listBindingPicks(parameter.name);
  }

  return ts.isIdentifier(parameter.name) ? [...new Set(listMemberReads(callback.body, parameter.name.text))] : [];
}

function listMemberReads(node: ts.Node, ownerName: string): string[] {
  if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === ownerName) {
    return [node.name.text];
  }

  const names: string[] = [];

  ts.forEachChild(node, (child) => {
    names.push(...listMemberReads(child, ownerName));
  });

  return names;
}

function listBindingPicks(pattern: ts.ObjectBindingPattern): string[] {
  return pattern.elements.flatMap((element) => {
    const name = element.propertyName ?? element.name;

    return ts.isIdentifier(name) ? [name.text] : [];
  });
}
