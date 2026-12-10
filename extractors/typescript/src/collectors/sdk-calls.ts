import ts from 'typescript';
import { unwrapExpression } from './declared-symbol.ts';
import type { ExternalCallKind } from '../snapshot/snapshot-model.ts';
import type { SourceContext } from './source-context.ts';

interface KnownSdk {
  service: string;
  kind: ExternalCallKind;
  matches: (moduleName: string) => boolean;
}

const KNOWN_SDKS: readonly KnownSdk[] = [
  { service: 'Sentry', kind: 'http', matches: (moduleName) => moduleName.startsWith('@sentry/') },
  { service: 'Stripe.js', kind: 'http', matches: (moduleName) => moduleName === '@stripe/stripe-js' || moduleName.startsWith('@stripe/stripe-js/') },
  { service: 'Firebase Storage', kind: 'storage', matches: (moduleName) => moduleName === 'firebase/storage' || moduleName === '@firebase/storage' },
  { service: 'GCS', kind: 'storage', matches: (moduleName) => moduleName === '@google-cloud/storage' },
];

export function collectSdkCalls(fromId: string, body: ts.Node, context: SourceContext): void {
  if (ts.isCallExpression(body) || ts.isNewExpression(body)) {
    emitSdkCall(fromId, body, context);
  }

  ts.forEachChild(body, (child) => collectSdkCalls(fromId, child, context));
}

function emitSdkCall(fromId: string, call: ts.CallExpression | ts.NewExpression, context: SourceContext): void {
  const callee = unwrapExpression(call.expression);
  const root = findRootIdentifier(callee);
  const sdk = root === undefined ? undefined : findImportedSdk(root, context.checker);

  if (sdk !== undefined) {
    context.builder.addExternalCall({ from: fromId, service: sdk.service, kind: sdk.kind, target: readCalleeText(callee, call), heuristic: true, location: context.locate(call) });
  }
}

function findRootIdentifier(expression: ts.Expression): ts.Identifier | undefined {
  let current = expression;

  while (ts.isPropertyAccessExpression(current)) {
    current = unwrapExpression(current.expression);
  }

  return ts.isIdentifier(current) ? current : undefined;
}

function findImportedSdk(identifier: ts.Identifier, checker: ts.TypeChecker): KnownSdk | undefined {
  const declaration = checker.getSymbolAtLocation(identifier)?.declarations?.[0];
  const importDeclaration = declaration === undefined ? undefined : findImportDeclaration(declaration);

  if (importDeclaration === undefined || !ts.isStringLiteral(importDeclaration.moduleSpecifier)) {
    return undefined;
  }

  const moduleName = importDeclaration.moduleSpecifier.text;

  return KNOWN_SDKS.find((sdk) => sdk.matches(moduleName));
}

function findImportDeclaration(declaration: ts.Declaration): ts.ImportDeclaration | ts.JSDocImportTag | undefined {
  if (ts.isImportSpecifier(declaration)) {
    return declaration.parent.parent.parent;
  }

  if (ts.isNamespaceImport(declaration)) {
    return declaration.parent.parent;
  }

  return ts.isImportClause(declaration) ? declaration.parent : undefined;
}

function readCalleeText(callee: ts.Expression, call: ts.CallExpression | ts.NewExpression): string {
  const calleeText = callee.getText().replace(/\s+/g, '');

  return ts.isNewExpression(call) ? `new ${calleeText}` : calleeText;
}
