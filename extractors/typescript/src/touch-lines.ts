import ts from 'typescript';

const PASS_THROUGH_KINDS = new Set([ts.SyntaxKind.AwaitExpression, ts.SyntaxKind.ParenthesizedExpression, ts.SyntaxKind.AsExpression, ts.SyntaxKind.NonNullExpression, ts.SyntaxKind.SatisfiesExpression]);

function findLine(position: number, sourceFile: ts.SourceFile): number {
  return sourceFile.getLineAndCharacterOfPosition(position).line + 1;
}

function listSpanLines(node: ts.Node, sourceFile: ts.SourceFile): number[] {
  const first = findLine(node.getStart(sourceFile), sourceFile);
  const last = findLine(node.getEnd(), sourceFile);

  return Array.from({ length: last - first + 1 }, (_, offset) => first + offset);
}

function findAssignedDeclaration(node: ts.Node): ts.VariableDeclaration | undefined {
  let current = node;

  while (PASS_THROUGH_KINDS.has(current.parent.kind)) {
    current = current.parent;
  }

  return ts.isVariableDeclaration(current.parent) && current.parent.initializer === current ? current.parent : undefined;
}

function listBoundNames(name: ts.BindingName): ts.Identifier[] {
  if (ts.isIdentifier(name)) {
    return [name];
  }

  return name.elements.flatMap((element) => (ts.isOmittedExpression(element) ? [] : listBoundNames(element.name)));
}

function findScope(node: ts.Node): ts.Node {
  let current = node.parent;

  while (!ts.isFunctionLike(current) && !ts.isSourceFile(current)) {
    current = current.parent;
  }

  return current;
}

function collectUses(scope: ts.Node, symbols: ReadonlySet<ts.Symbol>, checker: ts.TypeChecker, uses: ts.Identifier[]): void {
  if (ts.isIdentifier(scope) && !ts.isBindingElement(scope.parent) && !ts.isVariableDeclaration(scope.parent)) {
    const symbol = checker.getSymbolAtLocation(scope);

    if (symbol !== undefined && symbols.has(symbol)) {
      uses.push(scope);
    }
  }

  ts.forEachChild(scope, (child) => collectUses(child, symbols, checker, uses));
}

function listVariableUses(declaration: ts.VariableDeclaration, checker: ts.TypeChecker): ts.Identifier[] {
  const symbols = new Set(listBoundNames(declaration.name).map((name) => checker.getSymbolAtLocation(name)).filter((symbol) => symbol !== undefined));
  const uses: ts.Identifier[] = [];

  if (symbols.size > 0) {
    collectUses(findScope(declaration), symbols, checker, uses);
  }

  return uses;
}

function findEnclosingDeclaration(use: ts.Node): ts.VariableDeclaration | undefined {
  let current: ts.Node = use;

  while (!ts.isVariableDeclaration(current) && !ts.isStatement(current) && !ts.isSourceFile(current) && !ts.isCallLikeExpression(current)) {
    current = current.parent;
  }

  return ts.isVariableDeclaration(current) ? current : undefined;
}

function listResultUseLines(node: ts.Node, checker: ts.TypeChecker, sourceFile: ts.SourceFile): number[] {
  const declaration = findAssignedDeclaration(node);
  const directUses = declaration === undefined ? [] : listVariableUses(declaration, checker);
  const derived = directUses.map(findEnclosingDeclaration).filter((candidate): candidate is ts.VariableDeclaration => candidate !== undefined && candidate !== declaration);
  const derivedUses = derived.flatMap((candidate) => listVariableUses(candidate, checker));

  return [...directUses, ...derivedUses].map((use) => findLine(use.getStart(sourceFile), sourceFile));
}

export function listTouchLines(node: ts.Node, checker: ts.TypeChecker): number[] {
  const sourceFile = node.getSourceFile();
  const lines = new Set([...listSpanLines(node, sourceFile), ...listResultUseLines(node, checker, sourceFile)]);

  return [...lines].sort((first, second) => first - second);
}
