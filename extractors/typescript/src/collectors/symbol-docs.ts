import { Kind, print } from 'graphql';
import ts from 'typescript';
import { findFunctionNode, unwrapExpression, type DeclaredSymbol } from './declared-symbol.ts';
import { findGraphqlLiteral, parseGraphqlDocument, readGraphqlText } from './graphql-tags.ts';
import type { DocParam, SymbolDoc } from '../snapshot/snapshot-model.ts';

interface ParameterText {
  doc: DocParam;
  signature: string;
}

const UNKNOWN_TYPE = 'any';
const JSX_ELEMENT_TYPE = 'JSX.Element';
const HYPHEN_PREFIX = /^-\s*/;
const OPTIONAL_UNDEFINED_SUFFIX = / \| undefined$/;

export function describeSymbolDoc(declared: DeclaredSymbol, checker: ts.TypeChecker): SymbolDoc | undefined {
  const jsDocs = ts.getJSDocCommentsAndTags(declared.node).filter(ts.isJSDoc);
  const summary = readCommentText(jsDocs.at(-1)?.comment);
  const tags = jsDocs.flatMap((jsDoc) => [...(jsDoc.tags ?? [])]);
  const described = declared.kind === 'operation' ? describeOperation(declared.node) : describeFunction(declared, tags, checker);

  return dropEmptyFields({ summary, ...described });
}

function describeOperation(node: ts.Node): SymbolDoc {
  const value = ts.isVariableDeclaration(node) || ts.isPropertyAssignment(node) ? node.initializer : undefined;
  const literal = value === undefined ? undefined : findGraphqlLiteral(unwrapExpression(value));
  const document = literal === undefined ? undefined : parseGraphqlDocument(readGraphqlText(literal));
  const operation = document?.definitions.find((definition) => definition.kind === Kind.OPERATION_DEFINITION);

  if (operation === undefined) {
    return {};
  }

  const name = operation.name === undefined ? '' : ` ${operation.name.value}`;
  const variables = operation.variableDefinitions === undefined || operation.variableDefinitions.length === 0 ? '' : `(${operation.variableDefinitions.map((variable) => print(variable)).join(', ')})`;

  return { signature: `${operation.operation}${name}${variables}` };
}

function describeFunction(declared: DeclaredSymbol, tags: readonly ts.JSDocTag[], checker: ts.TypeChecker): SymbolDoc {
  const functionNode = findFunctionNode(declared.node);

  if (functionNode === undefined) {
    return {};
  }

  const parameters = functionNode.parameters.map((parameter) => describeParameter(parameter, tags, checker));
  const returnType = readReturnType(functionNode, declared, checker);
  const returnDescription = readCommentText(tags.find(ts.isJSDocReturnTag)?.comment);
  const returns = returnType === undefined && returnDescription === undefined ? undefined : { type: returnType ?? UNKNOWN_TYPE, description: returnDescription };
  const signature = `${renderSignatureHead(declared, functionNode)}(${parameters.map((parameter) => parameter.signature).join(', ')})${returnType === undefined ? '' : `: ${returnType}`}`;

  return { signature, params: parameters.map((parameter) => parameter.doc), returns };
}

function describeParameter(parameter: ts.ParameterDeclaration, tags: readonly ts.JSDocTag[], checker: ts.TypeChecker): ParameterText {
  const name = collapseWhitespace(parameter.name.getText());
  const isOptional = parameter.questionToken !== undefined || parameter.initializer !== undefined;
  const checkedType = checker.typeToString(checker.getTypeAtLocation(parameter), parameter);
  const declaredType = checkedType === UNKNOWN_TYPE && parameter.type !== undefined ? collapseWhitespace(parameter.type.getText()) : checkedType;
  const type = isOptional ? declaredType.replace(OPTIONAL_UNDEFINED_SUFFIX, '') : declaredType;
  const description = readCommentText(tags.filter(ts.isJSDocParameterTag).find((tag) => tag.name.getText() === name)?.comment);
  const signature = `${parameter.dotDotDotToken === undefined ? '' : '...'}${name}${isOptional ? '?' : ''}: ${type}`;

  return { doc: { name, type, description }, signature };
}

function readReturnType(functionNode: ts.SignatureDeclaration, declared: DeclaredSymbol, checker: ts.TypeChecker): string | undefined {
  if (ts.isConstructorDeclaration(functionNode)) {
    return undefined;
  }

  const signature = checker.getSignatureFromDeclaration(functionNode);
  const checkedType = signature === undefined ? UNKNOWN_TYPE : checker.typeToString(checker.getReturnTypeOfSignature(signature), functionNode);

  if (checkedType !== UNKNOWN_TYPE) {
    return checkedType;
  }

  if (functionNode.type !== undefined) {
    return collapseWhitespace(functionNode.type.getText());
  }

  return declared.kind === 'component' ? JSX_ELEMENT_TYPE : undefined;
}

function renderSignatureHead(declared: DeclaredSymbol, functionNode: ts.SignatureDeclaration): string {
  const asyncPrefix = hasModifier(functionNode, ts.SyntaxKind.AsyncKeyword) ? 'async ' : '';
  const node = declared.node;

  if (ts.isFunctionDeclaration(node)) {
    return `${renderExportPrefix(node)}${asyncPrefix}function ${node.name?.text ?? ''}`.trimEnd();
  }

  if (ts.isVariableDeclaration(node) && ts.isVariableDeclarationList(node.parent) && ts.isVariableStatement(node.parent.parent)) {
    return `${renderExportPrefix(node.parent.parent)}${renderDeclarationKeyword(node.parent)} ${node.name.getText()} = ${asyncPrefix}`;
  }

  if (ts.isExportAssignment(node)) {
    return `export default ${asyncPrefix}`;
  }

  return ts.isConstructorDeclaration(node) ? `new ${declared.name.replace(/\.constructor$/, '')}` : `${asyncPrefix}${declared.name}`;
}

function renderExportPrefix(node: ts.FunctionDeclaration | ts.VariableStatement): string {
  if (!hasModifier(node, ts.SyntaxKind.ExportKeyword)) {
    return '';
  }

  return hasModifier(node, ts.SyntaxKind.DefaultKeyword) ? 'export default ' : 'export ';
}

function renderDeclarationKeyword(declarationList: ts.VariableDeclarationList): string {
  if ((declarationList.flags & ts.NodeFlags.Const) !== 0) {
    return 'const';
  }

  return (declarationList.flags & ts.NodeFlags.Let) !== 0 ? 'let' : 'var';
}

function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  return ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some((modifier) => modifier.kind === kind);
}

function readCommentText(comment: string | ts.NodeArray<ts.JSDocComment> | undefined): string | undefined {
  const text = ts.getTextOfJSDocComment(comment)?.trim().replace(HYPHEN_PREFIX, '');

  return text === undefined || text.length === 0 ? undefined : text;
}

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ');
}

function dropEmptyFields(doc: SymbolDoc): SymbolDoc | undefined {
  const params = doc.params?.map((param) => (param.description === undefined ? { name: param.name, type: param.type } : param));
  const returns = doc.returns?.description === undefined && doc.returns !== undefined ? { type: doc.returns.type } : doc.returns;
  const entries = Object.entries({ ...doc, params: params?.length === 0 ? undefined : params, returns }).filter(([, value]) => value !== undefined);

  return entries.length === 0 ? undefined : (Object.fromEntries(entries) as SymbolDoc);
}
